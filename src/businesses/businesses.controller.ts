import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { BusinessesService } from './businesses.service';
import {
  CreateBusinessDto,
  SearchBusinessesDto,
  UpdateBusinessDto,
} from './dto/create-business.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User, UserRole } from '../users/user.entity';

@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  // ---------- Public ----------

  @Get()
  search(@Query() query: SearchBusinessesDto) {
    return this.businesses.search(query);
  }

  /** Villes disponibles — route littérale, donc déclarée avant `@Get(':id')`. */
  @Get('cities')
  cities(@Query('country') country?: string) {
    return this.businesses.listCities(country);
  }

  // ---------- Vendeur (routes spécifiques AVANT :id) ----------

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: User) {
    return this.businesses.findMine(user.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: User, @Body() dto: CreateBusinessDto) {
    return this.businesses.create(user.id, dto);
  }

  @Get('mine/:id')
  @UseGuards(JwtAuthGuard)
  findOwned(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.businesses.findOwned(user.id, id, user.role === UserRole.ADMIN);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessDto,
  ) {
    return this.businesses.update(user.id, id, dto, user.role === UserRole.ADMIN);
  }

  @Post(':id/submit')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  submit(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.businesses.submit(user.id, id);
  }

  @Post(':id/archive')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.businesses.archive(user.id, id);
  }

  // ---------- Public : fiche (APRÈS les routes spécifiques) ----------

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const business = await this.businesses.findPublished(id);
    void this.businesses.incrementViews(id); // fire-and-forget
    // Ne pas exposer les données sensibles du vendeur
    const { seller, ...rest } = business;
    return {
      ...rest,
      seller: seller
        ? { id: seller.id, firstName: seller.firstName, country: seller.country, isVerified: seller.isVerified }
        : undefined,
    };
  }
}
