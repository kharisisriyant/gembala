import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common"
import { createZodDto } from "nestjs-zod"
import { bookingCreateSchema, bookingListQuerySchema, bookingUpdateSchema, type BookingResponse } from "@gembala/shared"
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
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

  @ApiOperation({
    summary: "Book a room or an asset, or request it when approval is needed",
    description: "Confirmed at once for callers with `bookings:update`; otherwise created as `pending`.",
  })
  @ApiCreatedResponse({ type: BookingResponseDto })
  @ApiNotFoundResponse({ description: "Room, asset or member not found" })
  @ApiConflictResponse({ description: "Resource is inactive or already booked at that time" })
  @RequirePermission("bookings", "create")
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: BookingCreateDto): Promise<BookingResponse> {
    return this.bookings.create(auth, dto)
  }

  @ApiOperation({
    summary: "Update, cancel, approve or reject a booking",
    description:
      "Callers with `bookings:update` may change any booking and approve or reject requests. " +
      "Others may change only bookings they entered; changing the purpose or times of a confirmed one sends it back to `pending`.",
  })
  @ApiOkResponse({ type: BookingResponseDto })
  @ApiNotFoundResponse({ description: "Booking or member not found" })
  @ApiForbiddenResponse({ description: "Not your booking, or approving without `bookings:update`" })
  @ApiConflictResponse({
    description: "Already booked at that time, resource inactive, status change not allowed, or the booking follows its event",
  })
  @RequirePermission("bookings", "read")
  @Patch(":id")
  update(
    @CurrentAuth() auth: AuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: BookingUpdateDto,
  ): Promise<BookingResponse> {
    return this.bookings.update(auth, id, dto)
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
