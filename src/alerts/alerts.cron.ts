import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { SavedSearch } from './saved-search.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { NotificationChannel } from '../notifications/channels/notification-channel.interface';
import { UserLanguage } from '../users/user.entity';
import { fr } from '../notifications/templates/fr';
import { en } from '../notifications/templates/en';

/** Une alerte n'envoie pas plus d'un email par 24 h, quoi qu'il se publie. */
const MIN_INTERVAL_HOURS = 24;

/** Nombre d'annonces détaillées dans l'email. Au-delà, on renvoie au site. */
const MAX_LISTINGS_PER_EMAIL = 5;

@Injectable()
export class AlertsCron {
  private readonly logger = new Logger(AlertsCron.name);

  constructor(
    @InjectRepository(SavedSearch)
    private readonly repo: Repository<SavedSearch>,
    private readonly businesses: BusinessesService,
    private readonly config: ConfigService,
    @Inject('EMAIL_PROVIDER')
    private readonly email: NotificationChannel,
  ) {}

  /**
   * Passage horaire plutôt que quotidien à heure fixe : le rythme réel est
   * porté par `lastNotifiedAt`, ce qui rend le mécanisme insensible aux
   * redémarrages et évite d'envoyer tous les emails dans la même minute.
   */
  @Cron(CronExpression.EVERY_HOUR, {
    disabled: process.env.NODE_ENV === 'test',
  })
  async sendAlerts(): Promise<void> {
    const cutoff = new Date(Date.now() - MIN_INTERVAL_HOURS * 3_600_000);

    const due = await this.repo.find({
      where: { isActive: true, lastNotifiedAt: LessThan(cutoff) },
      relations: { user: true },
    });
    if (due.length === 0) return;

    this.logger.log(`${due.length} alerte(s) à examiner`);

    for (const search of due) {
      try {
        await this.processOne(search);
      } catch (error) {
        // Une alerte en échec ne doit pas interrompre les suivantes.
        this.logger.error(
          `Alerte ${search.id} en échec`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }

  private async processOne(search: SavedSearch): Promise<void> {
    const since = search.lastNotifiedAt;

    const matches = await this.businesses.findNewMatches(
      search.criteria ?? {},
      since,
      MAX_LISTINGS_PER_EMAIL,
    );
    if (matches.length === 0) return;

    // Anti-course, même principe que le cron de messages non lus : on pose la
    // date AVANT d'envoyer, et seulement si elle n'a pas bougé entre-temps. Si
    // aucune ligne n'est touchée, une autre instance s'en occupe déjà.
    //
    // Compromis assumé : si l'envoi échoue ensuite, ce lot d'annonces ne sera
    // pas rejoué (l'acheteur les verra dans le lot suivant s'il y en a un).
    // L'inverse — envoyer d'abord — risquerait des doublons à chaque incident,
    // ce qui abîme davantage la confiance qu'un digest manqué.
    const claimed = await this.repo
      .createQueryBuilder()
      .update(SavedSearch)
      .set({ lastNotifiedAt: new Date() })
      .where('id = :id', { id: search.id })
      .andWhere('"lastNotifiedAt" = :since', { since })
      .execute();

    if (claimed.affected === 0) {
      this.logger.warn(`Alerte ${search.id} déjà traitée par un autre passage`);
      return;
    }

    const user = search.user;
    if (!user?.email || user.isSuspended) return;

    const template = user.language === UserLanguage.EN ? en : fr;
    const frontendUrl = (
      this.config.get<string>('frontendUrl') ?? 'http://localhost:5173'
    ).replace(/\/+$/, '');

    const lines = matches.map((b) => ({
      title: b.title,
      city: b.city,
      country: b.country,
      price: this.formatPrice(b.askingPrice, b.country),
      url: `${frontendUrl}/businesses/${b.id}`,
    }));

    await this.email.send(
      user.email,
      template.newListingsSubject(matches.length, search.label),
      template.newListingsBody({
        label: search.label,
        listings: lines,
        searchUrl: `${frontendUrl}/search`,
        unsubscribeUrl: `${frontendUrl}/alerts/unsubscribe?token=${search.unsubscribeToken}`,
      }),
    );

    this.logger.log(
      `Alerte « ${search.label} » : ${matches.length} annonce(s) envoyée(s) à ${user.email}`,
    );
  }

  private formatPrice(value: string | number, country: string): string {
    const currencies: Record<string, string> = {
      CI: 'XOF',
      SN: 'XOF',
      BJ: 'XOF',
      TG: 'XOF',
      NG: 'NGN',
      GH: 'GHS',
    };
    const num = typeof value === 'string' ? parseFloat(value) : value;
    if (!Number.isFinite(num)) return '—';
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: currencies[country] ?? 'XOF',
      maximumFractionDigits: 0,
    }).format(num);
  }
}
