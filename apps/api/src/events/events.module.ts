import { Module } from "@nestjs/common"
import { BookingsModule } from "../bookings/bookings.module"
import { GoogleModule } from "../google/google.module"
import { EventsController } from "./events.controller"
import { EventsService } from "./events.service"
import { EventsRepository } from "./events.repository"

@Module({
  imports: [GoogleModule, BookingsModule],
  controllers: [EventsController],
  providers: [EventsService, EventsRepository],
  exports: [EventsService],
})
export class EventsModule {}
