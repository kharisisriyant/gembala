import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common"
import { createZodDto } from "nestjs-zod"
import { bookingCreateSchema, bookingListQuerySchema, bookingUpdateSchema, type BookingResponse } from "@gembala/shared"
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger"
import { BookingResponseDto } from "../swagger/response-dtos"
import { CurrentAuth, RequirePermission } from "../authz/decorators"
import type { AuthContext } from "../authz/auth-context"
import { BookingsService } from "./bookings.service"

class BookingCreateDto extends createZodDto(bookingCreateSchema) {}
class BookingUpdateDto extends createZodDto(bookingUpdateSchema) {}
class BookingListQueryDto extends createZodDto(bookingListQuerySchema) {}

@ApiTags("Bookings")
@Controller("bookings")
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @ApiOperation({ summary: "List bookings of rooms and assets" })
  @ApiOkResponse({ type: [BookingResponseDto] })
  @RequirePermission("bookings", "read")
  @Get()
  list(@CurrentAuth() auth: AuthContext, @Query() query: BookingListQueryDto): Promise<BookingResponse[]> {
    return this.bookings.list(auth.orgId, query)
  }

  @ApiOperation({ summary: "Get a booking" })
  @ApiOkResponse({ type: BookingResponseDto })
  @ApiNotFoundResponse({ description: "Booking not found" })
  @RequirePermission("bookings", "read")
  @Get(":id")
  detail(@CurrentAuth() auth: AuthContext, @Param("id", ParseUUIDPipe) id: string): Promise<BookingResponse> {
    return this.bookings.detail(auth.orgId, id)
  }

  @ApiOperation({ summary: "Book a room or an asset without an event" })
  @ApiCreatedResponse({ type: BookingResponseDto })
  @ApiNotFoundResponse({ description: "Room, asset or member not found" })
  @ApiConflictResponse({ description: "Resource is inactive or already booked at that time" })
  @RequirePermission("bookings", "create")
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: BookingCreateDto): Promise<BookingResponse> {
    return this.bookings.create(auth.orgId, auth.userId, dto)
  }

  @ApiOperation({ summary: "Update or cancel a booking" })
  @ApiOkResponse({ type: BookingResponseDto })
  @ApiNotFoundResponse({ description: "Booking or member not found" })
  @ApiConflictResponse({ description: "Already booked at that time, or the booking follows its event" })
  @RequirePermission("bookings", "update")
  @Patch(":id")
  update(
    @CurrentAuth() auth: AuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: BookingUpdateDto,
  ): Promise<BookingResponse> {
    return this.bookings.update(auth.orgId, id, dto)
  }

  @ApiOperation({ summary: "Delete a booking" })
  @ApiNoContentResponse({ description: "Deleted" })
  @ApiNotFoundResponse({ description: "Booking not found" })
  @RequirePermission("bookings", "delete")
  @HttpCode(204)
  @Delete(":id")
  async remove(@CurrentAuth() auth: AuthContext, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    await this.bookings.remove(auth.orgId, id)
  }
}
