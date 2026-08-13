import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { DirectoryService } from './directory.service';
import {
  CreateDirectoryDto,
  SearchDirectoryDto,
  UpdateDirectoryDto,
} from './dto/create-directory.dto';
import { DirectoryStatus } from './entities/directory.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../users/user.entity';
import { THROTTLE_DIRECTORY_SUBMIT } from '../config/throttle';

/** Motif de rejet, transmis à la personne qui a proposé l'entrée. */
class RejectDirectoryDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  moderationNote?: string;
}

/** Filtre de la file de modération. */
class ListDirectoryDto {
  @IsOptional()
  @IsEnum(DirectoryStatus)
  status?: DirectoryStatus;
}

@Controller('directory')
export class DirectoryController {
  constructor(private readonly directory: DirectoryService) {}

  // ---------- Public ----------

  @Get()
  search(@Query() query: SearchDirectoryDto) {
    return this.directory.search(query);
  }

  /** Routes littérales : déclarées avant `@Get(':slug')`, qui capterait tout. */
  @Get('categories')
  categories() {
    return this.directory.listCategories();
  }

  @Get('countries')
  countries() {
    return this.directory.listCountries();
  }

  /**
   * Proposition depuis le formulaire public.
   *
   * Sans authentification — exiger un compte pour signaler un logiciel qu'on
   * n'édite même pas ferait fuir l'essentiel des contributions. Le garde-fou
   * est ailleurs : quota resserré, et rien ne paraît sans relecture.
   */
  @Post('submissions')
  @Throttle(THROTTLE_DIRECTORY_SUBMIT)
  @HttpCode(202)
  submit(@Body() dto: CreateDirectoryDto) {
    return this.directory.submit(dto);
  }

  // ---------- Modération (littérales aussi : avant `:slug`) ----------

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  findAll(@Query() query: ListDirectoryDto) {
    return this.directory.findAll(query.status);
  }

  @Post('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreateDirectoryDto) {
    return this.directory.create(dto);
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.directory.findOne(id);
  }

  @Patch('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDirectoryDto,
  ) {
    return this.directory.update(id, dto);
  }

  @Post('admin/:id/publish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(200)
  publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.directory.publish(id);
  }

  @Post('admin/:id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(200)
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDirectoryDto,
  ) {
    return this.directory.reject(id, dto.moderationNote);
  }

  @Delete('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.directory.remove(id);
  }

  // ---------- Public : fiche (APRÈS toutes les routes littérales) ----------

  @Get(':slug')
  findPublished(@Param('slug') slug: string) {
    return this.directory.findPublished(slug);
  }
}
