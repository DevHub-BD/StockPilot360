import nodemailer from "nodemailer";

export interface PasswordResetEmail {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildPasswordResetEmail(
  to: string,
  url: string,
  from: string,
): PasswordResetEmail {
  const safeUrl = escapeHtml(url);
  return {
    from,
    to,
    subject: "Reset your StockPilot 360 password",
    text: `Use this link to reset your StockPilot 360 password. This link expires in 60 minutes:\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Use the link below to reset your StockPilot 360 password. It expires in 60 minutes.</p><p><a href="${safeUrl}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  };
}

export async function sendPasswordResetEmail(to: string, url: string) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_SECURE, EMAIL_FROM } =
    process.env;
  const port = Number(SMTP_PORT);
  if (
    !SMTP_HOST ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65_535 ||
    !EMAIL_FROM ||
    Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)
  ) {
    throw new Error("SMTP_HOST, SMTP_PORT and EMAIL_FROM must be configured; SMTP_USER and SMTP_PASSWORD must be set together.");
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: SMTP_SECURE === "true",
    ...(SMTP_USER && SMTP_PASSWORD
      ? { auth: { user: SMTP_USER, pass: SMTP_PASSWORD } }
      : {}),
  });
  await transporter.sendMail(
    buildPasswordResetEmail(to, url, EMAIL_FROM),
  );
}
