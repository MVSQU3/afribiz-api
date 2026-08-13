import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Directory } from "./entities/directory.entity";
import { DirectoryController } from "./directory.controller";
import { DirectoryService } from "./directory.service";
import { AuthModule } from "../auth/auth.module";
import { UsersModule } from "../users/users.module";

@Module({
  // AuthModule et UsersModule fournissent les dépendances de JwtAuthGuard
  // (JwtService, ConfigService, UsersService) utilisé par les routes /admin.
  imports: [TypeOrmModule.forFeature([Directory]), AuthModule, UsersModule],
  controllers: [DirectoryController],
  providers: [DirectoryService],
  exports: [DirectoryService],
})

export class DirectoryModule { }