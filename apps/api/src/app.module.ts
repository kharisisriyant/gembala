import { Module } from "@nestjs/common"
import { APP_GUARD, APP_PIPE } from "@nestjs/core"
import { ConfigModule, ConfigService } from "@nestjs/config"
import { JwtModule } from "@nestjs/jwt"
import { ZodValidationPipe } from "nestjs-zod"
import { validateEnv } from "./config/env"
import { DrizzleModule } from "./db/drizzle.module"
import { AuthzModule } from "./authz/authz.module"
import { JwtAuthGuard } from "./authz/jwt-auth.guard"
import { PermissionsGuard } from "./authz/permissions.guard"
import { MailModule } from "./mail/mail.module"
import { AuthModule } from "./auth/auth.module"
import { TagsModule } from "./tags/tags.module"
import { MembersModule } from "./members/members.module"
import { GroupsModule } from "./groups/groups.module"
import { HouseholdsModule } from "./households/households.module"
import { RoomsModule } from "./rooms/rooms.module"
import { EventsModule } from "./events/events.module"
import { AssetsModule } from "./assets/assets.module"
import { BookingsModule } from "./bookings/bookings.module"
import { SchedulingModule } from "./scheduling/scheduling.module"
import { DashboardModule } from "./dashboard/dashboard.module"
import { InvitesModule } from "./invites/invites.module"
import { RolesModule } from "./roles/roles.module"
import { TelegramModule } from "./telegram/telegram.module"
import { CareRequestsModule } from "./care-requests/care-requests.module"
import { PastoralNotesModule } from "./pastoral-notes/pastoral-notes.module"
import { JourneyModule } from "./journey/journey.module"
import { DigestModule } from "./digest/digest.module"
import { RemindersModule } from "./reminders/reminders.module"
import { NotificationsModule } from "./notifications/notifications.module"
import { GoogleModule } from "./google/google.module"
import { HealthModule } from "./health/health.module"
import { LlmModule } from "./llm/llm.module"
import { ScheduleModule } from "@nestjs/schedule"

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const activeKid = config.getOrThrow<string>("JWT_ACTIVE_KID")
        const active = config.getOrThrow<string>("JWT_SIGNING_KEYS").split(",")
          .map((entry) => entry.split(":", 2)).find(([kid]) => kid === activeKid)?.[1]
        if (!active) throw new Error("JWT_ACTIVE_KID is not present in JWT_SIGNING_KEYS")
        return { secret: active }
      },
    }),
    DrizzleModule,
    AuthzModule,
    MailModule,
    AuthModule,
    TagsModule,
    MembersModule,
    GroupsModule,
    HouseholdsModule,
    RoomsModule,
    EventsModule,
    AssetsModule,
    BookingsModule,
    SchedulingModule,
    DashboardModule,
    InvitesModule,
    RolesModule,
    TelegramModule,
    CareRequestsModule,
    PastoralNotesModule,
    JourneyModule,
    ScheduleModule.forRoot(),
    DigestModule,
    NotificationsModule,
    RemindersModule,
    GoogleModule,
    LlmModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
