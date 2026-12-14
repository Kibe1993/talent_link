import type { PaymentProvider } from "./types";

const paypalBase = process.env.PAYPAL_API_BASE ?? "https://api-m.sandbox.paypal.com";
const mpesaBase = process.env.MPESA_API_BASE ?? "https://sandbox.safaricom.co.ke";

type LiveCheckout = { ok: true; checkoutUrl: string; providerRef: string } | { ok: false; detail: string };

export interface LiveCheckoutInput {
  provider: PaymentProvider;
  amount: number;
  phone: string | null;
  paymentId: string;
  origin: string;
  paypalReturnUrl?: string;
  paypalCancelUrl?: string;
  description?: string;
}

export async function createLiveCheckout(input: LiveCheckoutInput): Promise<LiveCheckout> {
  if (input.provider === "paypal") {
    return createPayPalOrder(
      input.amount,
      input.origin,
      input.paypalReturnUrl ?? `${input.origin}/checkout/paypal/return`,
      input.paypalCancelUrl ?? `${input.origin}/pricing?error=cancelled`,
      input.description ?? "Talent Link employer package",
    );
  }
  if (!input.phone) {
    return { ok: false, detail: "M-Pesa needs a Safaricom number." };
  }
  return createMpesaStk(input.phone, input.amount, input.paymentId, input.origin, input.description ?? "Talent Link package");
}

async function createPayPalOrder(
  amountKes: number,
  origin: string,
  returnUrl: string,
  cancelUrl: string,
  description: string,
): Promise<LiveCheckout> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) {
    return { ok: false, detail: "PayPal is not configured." };
  }
  const tokenResponse = await fetch(`${paypalBase}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!tokenResponse.ok) {
    return { ok: false, detail: "PayPal did not issue an access token." };
  }
  const tokenBody = (await tokenResponse.json()) as { access_token?: string };
  if (!tokenBody.access_token) {
    return { ok: false, detail: "PayPal did not issue an access token." };
  }
  const usd = Math.max(1, Math.round((amountKes / 129) * 100) / 100).toFixed(2);
  const orderResponse = await fetch(`${paypalBase}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenBody.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{ amount: { currency_code: "USD", value: usd }, description }],
      application_context: {
        return_url: returnUrl,
        cancel_url: cancelUrl,
        user_action: "PAY_NOW",
      },
    }),
  });
  if (!orderResponse.ok) {
    return { ok: false, detail: "PayPal did not create the order." };
  }
  const order = (await orderResponse.json()) as { id?: string; links?: { rel: string; href: string }[] };
  const approve = order.links?.find((link) => link.rel === "approve")?.href;
  if (!order.id || !approve) {
    return { ok: false, detail: "PayPal did not return an approval link." };
  }
  return { ok: true, checkoutUrl: approve, providerRef: order.id };
}

export async function capturePayPalOrder(orderId: string): Promise<"approved" | "declined"> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) {
    return "declined";
  }
  const tokenResponse = await fetch(`${paypalBase}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!tokenResponse.ok) {
    return "declined";
  }
  const tokenBody = (await tokenResponse.json()) as { access_token?: string };
  if (!tokenBody.access_token) {
    return "declined";
  }
  const capture = await fetch(`${paypalBase}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenBody.access_token}`,
      "Content-Type": "application/json",
    },
  });
  if (!capture.ok) {
    return "declined";
  }
  const body = (await capture.json()) as { status?: string };
  return body.status === "COMPLETED" ? "approved" : "declined";
}

async function createMpesaStk(phone: string, amount: number, paymentId: string, origin: string, description: string): Promise<LiveCheckout> {
  const key = process.env.MPESA_CONSUMER_KEY;
  const secret = process.env.MPESA_CONSUMER_SECRET;
  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  const callback = process.env.MPESA_CALLBACK_URL ?? `${origin}/api/payments/mpesa`;
  if (!key || !secret || !shortcode || !passkey) {
    return { ok: false, detail: "M-Pesa is not configured." };
  }
  const tokenResponse = await fetch(`${mpesaBase}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
  });
  if (!tokenResponse.ok) {
    return { ok: false, detail: "M-Pesa did not issue an access token." };
  }
  const tokenBody = (await tokenResponse.json()) as { access_token?: string };
  if (!tokenBody.access_token) {
    return { ok: false, detail: "M-Pesa did not issue an access token." };
  }
  const timestamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");
  const stk = await fetch(`${mpesaBase}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenBody.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: amount,
      PartyA: phone,
      PartyB: shortcode,
      PhoneNumber: phone,
      CallBackURL: callback,
      AccountReference: paymentId.slice(0, 12),
      TransactionDesc: description,
    }),
  });
  if (!stk.ok) {
    return { ok: false, detail: "M-Pesa did not send the STK push." };
  }
  const body = (await stk.json()) as { CheckoutRequestID?: string; ResponseCode?: string };
  if (body.ResponseCode !== "0" || !body.CheckoutRequestID) {
    return { ok: false, detail: "M-Pesa did not accept the STK push." };
  }
  return { ok: true, checkoutUrl: `${origin}/checkout/${paymentId}`, providerRef: body.CheckoutRequestID };
}
