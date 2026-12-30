import nodemailer from "nodemailer";

export interface EmailAttachment {
  filename: string;
  content: string | Buffer;
  contentType: string;
}

export interface SendReportEmailInput {
  to: string;
  subject: string;
  html: string;
  attachments: EmailAttachment[];
}

export type EmailDeliveryResult =
  | { status: "sent"; provider: "smtp" | "resend" }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string };

export function getEmailProviderStatus(): {
  configured: boolean;
  provider: "smtp" | "resend" | null;
} {
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    return { configured: true, provider: "smtp" };
  }
  if (process.env.RESEND_API_KEY) {
    return { configured: true, provider: "resend" };
  }
  return { configured: false, provider: null };
}

export async function sendStoreReportEmail(
  input: SendReportEmailInput
): Promise<EmailDeliveryResult> {
  if (!input.to || !input.to.includes("@")) {
    return { status: "skipped", reason: "No valid recipient email configured in Store Settings." };
  }

  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (smtpUser && smtpPass) {
    try {
      const host = process.env.SMTP_HOST || "smtp.gmail.com";
      const port = Number(process.env.SMTP_PORT || "465");
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: process.env.EMAIL_FROM || smtpUser,
        to: input.to,
        subject: input.subject,
        html: input.html,
        attachments: input.attachments.map((att) => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
        })),
      });

      return { status: "sent", provider: "smtp" };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown SMTP error";
      return { status: "failed", error: message };
    }
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "Fresh Harvest POS <onboarding@resend.dev>",
          to: [input.to],
          subject: input.subject,
          html: input.html,
          attachments: input.attachments.map((att) => ({
            filename: att.filename,
            content: Buffer.isBuffer(att.content)
              ? att.content.toString("base64")
              : Buffer.from(att.content, "utf-8").toString("base64"),
          })),
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        return { status: "failed", error: `Resend HTTP ${res.status}: ${body}` };
      }
      return { status: "sent", provider: "resend" };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Resend error";
      return { status: "failed", error: message };
    }
  }

  return {
    status: "skipped",
    reason: "Email credentials (SMTP_USER/SMTP_PASS or RESEND_API_KEY) are not configured.",
  };
}
