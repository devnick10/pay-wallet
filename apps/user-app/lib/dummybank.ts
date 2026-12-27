import crypto from "node:crypto";

export async function simulateBank(
  token: string,
  userId: number,
  paise: number,
) {
  if (process.env.DUMMY_BANK !== "true") return;

  const body = JSON.stringify({
    token,
    user_identifier: String(userId),
    amount: String(paise), // your Zod schema expects strings
  });

  const signature = crypto
    .createHmac("sha256", process.env.WEBHOOK_SECRET!)
    .update(body)
    .digest("hex");

  const res = await fetch(`${process.env.BANK_WEBHOOK_URL}/hdfcWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-signature": signature },
    body,
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) throw new Error(`Webhook failed: ${res.status}`);
}
