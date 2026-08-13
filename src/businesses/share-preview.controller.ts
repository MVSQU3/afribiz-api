import { Controller, Get, Header, Param } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BusinessesService } from './businesses.service';
import {
  buildBusinessPreview,
  renderDefaultPreview,
} from './share-preview.template';

/**
 * Aperçus de partage servis aux robots sociaux.
 *
 * nginx aiguille ici les requêtes des crawlers (WhatsApp, Facebook, Telegram…)
 * sur `/businesses/:id` ; les humains continuent de recevoir la SPA. Voir
 * `afriqueexit-web/nginx.conf.template`.
 *
 * Aucune authentification : ces robots ne portent évidemment pas de jeton, et
 * l'endpoint n'expose que ce qui est déjà public sur une annonce publiée.
 */
@Controller('og')
export class SharePreviewController {
  constructor(
    private readonly businesses: BusinessesService,
    private readonly config: ConfigService,
  ) {}

  @Get('businesses/:id')
  @Header('Content-Type', 'text/html; charset=utf-8')
  // Les plateformes remettent l'aperçu en cache régulièrement ; 5 minutes
  // suffisent à absorber les rafales sans figer un prix modifié.
  @Header('Cache-Control', 'public, max-age=300')
  async businessPreview(@Param('id') id: string): Promise<string> {
    const frontendUrl =
      this.config.get<string>('frontendUrl') ?? 'http://localhost:5173';

    // `id` n'est volontairement pas validé en UUID : un lien tronqué ou expiré
    // doit produire un aperçu générique, pas une erreur de validation — sur
    // WhatsApp, un 400 n'affiche rien du tout.
    try {
      const business = await this.businesses.findPublished(id);
      return buildBusinessPreview(business, frontendUrl);
    } catch {
      return renderDefaultPreview(frontendUrl.replace(/\/+$/, ''));
    }
  }
}
