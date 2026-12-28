import { Injectable, Logger } from "@nestjs/common"
import { MailService, type MailLocale, type NotificationMail } from "./mail.service"

// Dev mailer: logs the links instead of sending email. Swap the provider in
// mail.module.ts for a real implementation (Resend, SMTP, ...) later.
@Injectable()
export class ConsoleMailService extends MailService {
  private readonly logger = new Logger("Mail")

  async sendPasswordReset(to: string, link: string, locale: MailLocale): Promise<void> {
    this.logger.log(`\n┌─ Password reset for ${to} (${locale})\n└─ ${link}`)
  }

  async sendInvite(to: string, orgName: string, link: string, locale: MailLocale): Promise<void> {
    this.logger.log(`\n┌─ Invite for ${to} to join "${orgName}" (${locale})\n└─ ${link}`)
  }

  async sendNotification(to: string, message: NotificationMail): Promise<{ id?: string }> {
    this.logger.log(`\n┌─ Notification for ${to}: ${message.subject}\n${message.text}`)
    return {}
  }
}
