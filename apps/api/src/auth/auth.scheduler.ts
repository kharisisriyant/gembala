import { Injectable, Logger } from "@nestjs/common"
import { Cron } from "@nestjs/schedule"
import { APP_TIME_ZONE } from "@gembala/shared"
import { AuthService } from "./auth.service"

// Nightly cleanup of auth rows nothing reads any more.
@Injectable()
export class AuthScheduler {
  private readonly log = new Logger("AuthPurge")

  constructor(private readonly auth: AuthService) {}

  @Cron("45 3 * * *", { timeZone: APP_TIME_ZONE })
  async purge(): Promise<void> {
    this.log.log(JSON.stringify(await this.auth.purgeExpired()))
  }
}
