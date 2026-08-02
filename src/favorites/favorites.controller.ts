import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { FavoritesService } from './favorites.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../users/user.entity';

@Controller('favorites')
@UseGuards(JwtAuthGuard)
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.favorites.list(user.id);
  }

  /** Identifiants seuls — appelé au chargement des listes. */
  @Get('ids')
  listIds(@CurrentUser() user: User) {
    return this.favorites.listIds(user.id);
  }

  @Post(':businessId')
  @HttpCode(200)
  add(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.favorites.add(user.id, businessId);
  }

  @Delete(':businessId')
  @HttpCode(200)
  remove(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.favorites.remove(user.id, businessId);
  }
}
