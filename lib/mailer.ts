/**
 * lib/mailer.ts — sends SocialHub's own emails (sign-in codes) with EMAIL_USER / EMAIL_PASS.
 * Without SMTP settings, in development the code is printed in the server console instead.
 */
import nodemailer from "nodemailer"

export async function sendSystemEmail(to: string, subject: string, text: string) {
  const user = process.env.EMAIL_USER
  const pass = process.env.EMAIL_PASS
  if (!user || !pass) {
    if (process.env.NODE_ENV === "production") throw new Error("Email is not configured. Set EMAIL_USER and EMAIL_PASS.")
    console.log(`\n[SocialHub dev email] to ${to}\n${subject}\n${text}\n`)
    return
  }
  const port = Number(process.env.EMAIL_PORT || 587)
  await nodemailer
    .createTransport({ host: process.env.EMAIL_HOST || "smtp.gmail.com", port, secure: port === 465, auth: { user, pass } })
    .sendMail({ from: `"${process.env.EMAIL_FROM_NAME || "SocialHub"}" <${user}>`, to, subject, text })
}
