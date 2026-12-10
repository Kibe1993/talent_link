import { Resend } from "resend";
import { log } from "../logger";

export interface EmailPayload {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendResult {
  ok: boolean;
  error?: string;
  id?: string;
}

let client: Resend | null = null;

function getClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!client) {
    client = new Resend(apiKey);
  }
  return client;
}

export const emailProvider = {
  async send(payload: EmailPayload): Promise<SendResult> {
    const resend = getClient();
    if (!resend) {
      log.warn("email.provider_no_api_key", { to: payload.to });
      return { ok: false, error: "RESEND_API_KEY not configured" };
    }

    try {
      const { data, error } = await resend.emails.send({
        from: payload.from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      });

      if (error) {
        return { ok: false, error: error.message };
      }

      return { ok: true, id: data?.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message };
    }
  },

  reset(): void {
    client = null;
  },
};