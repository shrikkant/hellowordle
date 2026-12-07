import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AuthController } from './auth.controller';
import { ChaukdiController } from './chaukdi.controller';
import { DeletionController } from './deletion.controller';
import { GamesController } from './games.controller';
import { HealthController } from './health.controller';

@Module({
  controllers: [AdminController, AuthController, ChaukdiController, DeletionController, GamesController, HealthController],
})
export class AppModule {}
