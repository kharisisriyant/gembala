import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Resend } from "resend"
import { emailButton, emailLinkFallback, emailParagraph, escapeHtml, renderEmailLayout } from "./email-layout"
import { MailSendError, MailService, type NotificationMail } from "./mail.service"

@Injectable()
export class ResendMailService extends MailService {
  private readonly logger = new Logger(ResendMailService.name)
  private readonly resend: Resend
  private readonly from: string

  constructor(config: ConfigService) {
    super()
    this.resend = new Resend(config.getOrThrow<string>("RESEND_API_KEY"))
    const fromName = config.getOrThrow<string>("RESEND_FROM_NAME")
    const fromEmail = config.getOrThrow<string>("RESEND_FROM_EMAIL")
    this.from = `${fromName} <${fromEmail}>`
  }

  async sendPasswordReset(to: string, link: string): Promise<void> {
    await this.send({
      to,
      subject: "Reset your Gembala password",
      text: `Reset your Gembala password by opening this link: ${link}\n\nThis link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.`,
      html: renderEmailLayout({
        lang: "en",
        preheader: "Use this link to reset your password. It expires in 1 hour.",
        heading: "Reset your password",
        content:
          emailParagraph("We received a request to reset the password for your Gembala account. Select the button below to choose a new one.") +
          emailButton("Reset password", link) +
          emailParagraph("This link expires in 1 hour.") +
          emailLinkFallback("If the button doesn't work, copy and paste this link into your browser:", link),
        footer: "If you did not request a password reset, you can safely ignore this email. Your password will not change.",
      }),
    })
  }

  async sendInvite(to: string, orgName: string, link: string): Promise<void> {
    const escapedOrgName = escapeHtml(orgName)
    await this.send({
      to,
      subject: `You're invited to join ${orgName} on Gembala`,
      text: `You've been invited to join ${orgName} on Gembala. Accept your invitation here: ${link}\n\nThis link expires in 7 days.`,
      html: renderEmailLayout({
        lang: "en",
        preheader: `Join ${orgName} on Gembala. This invitation expires in 7 days.`,
        heading: "You're invited",
        content:
          emailParagraph(`You've been invited to join <strong>${escapedOrgName}</strong> on Gembala.`) +
          emailButton("Accept invitation", link) +
          emailParagraph("This link expires in 7 days.") +
          emailLinkFallback("If the button doesn't work, copy and paste this link into your browser:", link),
        footer: "If you weren't expecting this invitation, you can ignore this email.",
      }),
    })
  }

  async sendNotification(to: string, message: NotificationMail): Promise<{ id?: string }> {
    let result: Awaited<ReturnType<Resend["emails"]["send"]>>
    try {
      result = await this.resend.emails.send({ from: this.from, to, ...message })
    } catch (err) {
      throw new MailSendError((err as Error).message, true, "network") // timeouts, DNS, resets
    }
    const { data, error } = result
    if (!error) return { id: data?.id }
    const status = (error as { statusCode?: number | null }).statusCode ?? null
    const retryable = status === null || status === 429 || status >= 500
    throw new MailSendError(error.message, retryable, String(status ?? error.name))
  }

  private async send(message: { to: string; subject: string; text: string; html: string }): Promise<void> {
    const { error } = await this.resend.emails.send({ from: this.from, ...message })
    if (!error) return

    this.logger.error(`Resend failed to send email to ${message.to}: ${error.message}`)
    throw new ServiceUnavailableException("email could not be sent")
  }
}
