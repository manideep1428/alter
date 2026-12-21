import { env } from "./_generated/server";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildWaitlistOtpEmail(params: { name: string; code: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = escapeHtml(params.name);
  const safeCode = escapeHtml(params.code);

  const subject = `${params.code} is your My Alter waitlist code`;

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="color-scheme" content="dark" />
    <style>
      @font-face {
        font-family: 'OpenDyslexic';
        font-style: normal;
        font-weight: 400;
        src: url('https://cdn.jsdelivr.net/npm/@fontsource/opendyslexic@5.3.0/files/opendyslexic-latin-400-normal.woff2') format('woff2');
      }
      @font-face {
        font-family: 'OpenDyslexic';
        font-style: normal;
        font-weight: 700;
        src: url('https://cdn.jsdelivr.net/npm/@fontsource/opendyslexic@5.3.0/files/opendyslexic-latin-700-normal.woff2') format('woff2');
      }
    </style>
  </head>
  <body style="margin:0;padding:32px 16px;background-color:#171615;color:#f1ece4;font-family:'OpenDyslexic',sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:460px;margin:0 auto;background-color:#22201e;border:1.5px solid #36332f;border-radius:6px;">
      <tr>
        <td style="padding:28px 26px 24px;">
          <a href="https://myalter.dev" style="display:inline-flex;align-items:center;gap:7px;margin-bottom:18px;font-size:11px;color:#9e958b;letter-spacing:-0.04em;text-decoration:none;">
            <img src="https://myalter.dev/icon.png" width="18" height="18" alt="" style="display:block;border-radius:4px;" />
            <span>my alter</span>
          </a>
          <h1 style="margin:0 0 12px;font-size:17px;line-height:1.35;font-weight:700;letter-spacing:-0.04em;color:#f1ece4;">
            Confirm your email
          </h1>
          <p style="margin:0 0 14px;font-size:12.5px;line-height:1.55;letter-spacing:-0.03em;color:#d6cec4;">
            Hi ${safeName},
          </p>
          <p style="margin:0 0 14px;font-size:12.5px;line-height:1.55;letter-spacing:-0.03em;color:#d6cec4;">
            Enter this 6-digit code on myalter.dev to join the waitlist:
          </p>
          <div style="margin:20px 0;padding:16px;background-color:#171615;border:1.5px solid #36332f;border-radius:4px;text-align:center;font-family:'OpenDyslexic',sans-serif;font-size:26px;font-weight:700;letter-spacing:8px;padding-left:24px;color:#f1ece4;">
            ${safeCode}
          </div>
          <p style="margin:0 0 18px;font-size:11px;line-height:1.55;letter-spacing:-0.02em;color:#9e958b;">
            This code expires in 10 minutes. If you didn’t request this, you can ignore this email.
          </p>
          <hr style="border:0;height:1px;background-color:#36332f;margin:18px 0 14px;" />
          <p style="margin:0;font-size:10.5px;line-height:1.6;letter-spacing:-0.02em;color:#9e958b;">
            My Alter · <a href="https://myalter.dev" style="color:#f1ece4;text-decoration:underline;">myalter.dev</a> · <a href="mailto:support@myalter.dev" style="color:#f1ece4;text-decoration:underline;">support@myalter.dev</a>
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hi ${params.name},`,
    "",
    `Your My Alter waitlist verification code is: ${params.code}`,
    "",
    "Enter this code on myalter.dev to confirm your email and join the waitlist. It expires in 10 minutes.",
    "",
    "If you didn't request this, you can safely ignore this email.",
    "",
    "My Alter · https://myalter.dev · support@myalter.dev",
  ].join("\n");

  return { subject, html, text };
}

export async function sendWaitlistOtpEmail(params: {
  to: string;
  name: string;
  code: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      error: "Email verification is not configured yet (missing RESEND_API_KEY).",
    };
  }

  const from = env.RESEND_FROM_EMAIL?.trim() || "My Alter <onboarding@resend.dev>";
  const { subject, html, text } = buildWaitlistOtpEmail({
    name: params.name,
    code: params.code,
  });

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      subject,
      html,
      text,
      reply_to: "support@myalter.dev",
    }),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    console.error("Resend API error", response.status, bodyText);
    let detail = "";
    try {
      const parsed = JSON.parse(bodyText) as { message?: unknown };
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        detail = parsed.message.trim();
      }
    } catch {
      // ignore JSON parse failure
    }
    return {
      ok: false,
      error: detail
        ? `Email send failed: ${detail}`
        : `Email send failed (HTTP ${response.status}).`,
    };
  }

  return { ok: true };
}
