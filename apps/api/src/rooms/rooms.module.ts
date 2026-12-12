import { Module } from "@nestjs/common"
import { BookingsModule } from "../bookings/bookings.module"
import { GoogleModule } from "../google/google.module"
import { RoomsController } from "./rooms.controller"
import { RoomsService } from "./rooms.service"
import { RoomsRepository } from "./rooms.repository"

@Module({
  imports: [GoogleModule, BookingsModule],
  controllers: [RoomsController],
  providers: [RoomsService, RoomsRepository],
  exports: [RoomsService],
})
export class RoomsModule {}
