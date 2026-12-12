import { Module } from "@nestjs/common"
import { BookingsModule } from "../bookings/bookings.module"
import { AssetsController } from "./assets.controller"
import { AssetsRepository } from "./assets.repository"
import { AssetsService } from "./assets.service"

@Module({
  imports: [BookingsModule],
  controllers: [AssetsController],
  providers: [AssetsService, AssetsRepository],
  exports: [AssetsService],
})
export class AssetsModule {}
