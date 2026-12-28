import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Resend } from "resend"
import { emailButton, emailLinkFallback, emailParagraph, escapeHtml, renderEmailLayout } from "./email-layout"
import { MailSendError, MailService, type MailLocale, type NotificationMail } from "./mail.service"

// intro(org) receives already-escaped HTML in the html part and raw text in the text part.
const COPY = {
  en: {
    fallback: "If the button doesn't work, copy and paste this link into your browser:",
    reset: {
      subject: "Reset your Gembala password",
      preheader: "Use this link to reset your password. It expires in 1 hour.",
      heading: "Reset your password",
      intro: "We received a request to reset the password for your Gembala account. Select the button below to choose a new one.",
      button: "Reset password",
      expires: "This link expires in 1 hour.",
      ignore: "If you did not request a password reset, you can safely ignore this email. Your password will not change.",
    },
    invite: {
      subject: (org: string) => `You're invited to join ${org} on Gembala`,
      preheader: (org: string) => `Join ${org} on Gembala. This invitation expires in 7 days.`,
      heading: "You're invited",
      intro: (org: string) => `You've been invited to join ${org} on Gembala.`,
      button: "Accept invitation",
      expires: "This link expires in 7 days.",
      ignore: "If you weren't expecting this invitation, you can ignore this email.",
    },
  },
  id: {
    fallback: "Jika tombol tidak berfungsi, salin dan tempel tautan ini ke browser Anda:",
    reset: {
      subject: "Atur ulang kata sandi Gembala Anda",
      preheader: "Gunakan tautan ini untuk mengatur ulang kata sandi. Berlaku 1 jam.",
      heading: "Atur ulang kata sandi",
      intro: "Kami menerima permintaan untuk mengatur ulang kata sandi akun Gembala Anda. Pilih tombol di bawah untuk membuat kata sandi baru.",
      button: "Atur ulang kata sandi",
      expires: "Tautan ini berlaku selama 1 jam.",
      ignore: "Jika Anda tidak meminta pengaturan ulang kata sandi, abaikan email ini. Kata sandi Anda tidak akan berubah.",
    },
    invite: {
      subject: (org: string) => `Anda diundang bergabung dengan ${org} di Gembala`,
      preheader: (org: string) => `Bergabung dengan ${org} di Gembala. Undangan ini berlaku 7 hari.`,
      heading: "Anda diundang",
      intro: (org: string) => `Anda diundang untuk bergabung dengan ${org} di Gembala.`,
      button: "Terima undangan",
      expires: "Tautan ini berlaku selama 7 hari.",
      ignore: "Jika Anda tidak mengharapkan undangan ini, abaikan email ini.",
    },
  },
} as const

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

  async sendPasswordReset(to: string, link: string, locale: MailLocale): Promise<void> {
    const c = COPY[locale].reset
    await this.send({
      to,
      subject: c.subject,
      text: `${c.intro}\n\n${link}\n\n${c.expires} ${c.ignore}`,
      html: renderEmailLayout({
        lang: locale,
        preheader: c.preheader,
        heading: c.heading,
        content:
          emailParagraph(c.intro) +
          emailButton(c.button, link) +
          emailParagraph(c.expires) +
          emailLinkFallback(COPY[locale].fallback, link),
        footer: c.ignore,
      }),
    })
  }

  async sendInvite(to: string, orgName: string, link: string, locale: MailLocale): Promise<void> {
    const c = COPY[locale].invite
    await this.send({
      to,
      subject: c.subject(orgName),
      text: `${c.intro(orgName)}\n\n${link}\n\n${c.expires}`,
      html: renderEmailLayout({
        lang: locale,
        preheader: c.preheader(orgName),
        heading: c.heading,
        content:
          emailParagraph(c.intro(`<strong>${escapeHtml(orgName)}</strong>`)) +
          emailButton(c.button, link) +
          emailParagraph(c.expires) +
          emailLinkFallback(COPY[locale].fallback, link),
        footer: c.ignore,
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
