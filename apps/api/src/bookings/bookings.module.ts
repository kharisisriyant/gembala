import { Module } from "@nestjs/common"
import { GoogleModule } from "../google/google.module"
import { BookingsController } from "./bookings.controller"
import { BookingsRepository } from "./bookings.repository"
import { BookingsService } from "./bookings.service"

@Module({
  imports: [GoogleModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingsRepository],
  exports: [BookingsService, BookingsRepository],
})
export class BookingsModule {}
