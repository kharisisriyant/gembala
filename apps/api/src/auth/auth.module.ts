import { Module } from "@nestjs/common"
import { NotificationsModule } from "../notifications/notifications.module"
import { GoogleModule } from "../google/google.module"
import { AuthController } from "./auth.controller"
import { AuthService } from "./auth.service"
import { AuthScheduler } from "./auth.scheduler"
import { AuthRepository } from "./auth.repository"

@Module({
  imports: [NotificationsModule, GoogleModule],
  controllers: [AuthController],
  providers: [AuthService, AuthRepository, AuthScheduler],
  exports: [AuthService],
})
export class AuthModule {}
