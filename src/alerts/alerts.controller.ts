import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AlertsService } from './alerts.service';
import { CreateSavedSearchDto } from './dto/create-saved-search.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../users/user.entity';

@Controller('saved-searches')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  /**
   * Désinscription depuis un email — **avant** les routes protégées et sans
   * garde : le lecteur d'un email n'a pas de jeton d'authentification, et
   * exiger une connexion pour se désinscrire est une pratique déloyale.
   * Le jeton aléatoire de l'alerte fait office d'autorisation.
   */
  @Post('unsubscribe')
  @HttpCode(200)
  async unsubscribe(@Query('token') token?: string) {
    const done = token ? await this.alerts.unsubscribeByToken(token) : false;
    // Réponse identique dans tous les cas : un jeton déjà consommé ou inconnu
    // ne doit pas produire d'erreur côté acheteur.
    return { ok: true, alreadyDone: !done };
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  list(@CurrentUser() user: User) {
    return this.alerts.list(user.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: User, @Body() dto: CreateSavedSearchDto) {
    return this.alerts.create(user.id, dto);
  }

  @Post(':id/pause')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  pause(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.alerts.setActive(user.id, id, false);
  }

  @Post(':id/resume')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  resume(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.alerts.setActive(user.id, id, true);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.alerts.remove(user.id, id);
  }
}
