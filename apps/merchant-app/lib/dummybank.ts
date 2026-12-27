import crypto from 'node:crypto';

const PATHS = {
  onramp: '/hdfcWebhook',
  payout: '/payout/hdfcWebhook',
} as const;

const RETRY_DELAYS = [0, 2_000, 10_000, 30_000];

export async function simulateBank(
  token: string,
  ownerId: number, // user ID for onramp, merchant ID for payout
  paise: number,
  type: keyof typeof PATHS = 'onramp',
) {
  if (process.env.DUMMY_BANK !== 'true') return;

  const secret = process.env.WEBHOOK_SECRET;
  const baseUrl = process.env.BANK_WEBHOOK_URL;
  if (!secret || !baseUrl) throw new Error('Bank simulator is not configured');

  const body = JSON.stringify({
    token,
    user_identifier: String(ownerId),
    amount: String(paise),
  });

  const signature = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');

  let lastError = '';

  for (const delay of RETRY_DELAYS) {
    await new Promise((resolve) => setTimeout(resolve, delay));

    let res: Response;
    try {
      res = await fetch(`${baseUrl}${PATHS[type]}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-signature': signature,
        },
        body,
        signal: AbortSignal.timeout(5000),
      });
    } catch (error) {
      lastError = String(error); // server down or timed out
      continue;
    }

    if (res.ok) return;

    lastError = `status ${res.status}`;
    if (res.status < 500 && res.status !== 429) break; // don't retry bad requests
  }

  throw new Error(`Webhook failed for ${type} ${token}: ${lastError}`);
}
