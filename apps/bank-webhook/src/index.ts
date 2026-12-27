import 'dotenv/config';
import config from './config';
import crypto from 'node:crypto';
import express, { Request } from 'express';
import db from '@repo/db/client';

const app = express();

app.use(
  express.json({
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.get('/', (_req, res) => {
  res.json({ message: 'bank-webhook is running' });
});

// 1. Was this sent by someone who knows the secret?
function isFromBank(req: Request) {
  const secret = config.WEBHOOK_SECRET;
  const raw = (req as any).rawBody;
  if (!secret || !raw) return false;

  const expected = Buffer.from(
    crypto.createHmac('sha256', secret).update(raw).digest('hex'),
  );
  const received = Buffer.from(String(req.headers['x-signature'] ?? ''));

  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
}

app.post('/hdfcWebhook', async (req, res) => {
  if (!isFromBank(req)) {
    res.status(401).json({
      message: 'Invalid signature',
    });
    return;
  }

  const token = req.body?.token;
  if (typeof token !== 'string') {
    res.status(400).json({ message: 'Token required' });
    return;
  }

  try {
    await db.$transaction(async (tx) => {
      // 2. Amount and user come from our database
      const txn = await tx.onRampTransaction.findUnique({ where: { token } });
      if (!txn) throw new Error('Unknown token');

      // 3. Only one request can move it out of Processing
      const { count } = await tx.onRampTransaction.updateMany({
        where: { token, status: 'Processing' },
        data: { status: 'Success' },
      });
      if (count === 0) return;

      await tx.balance.update({
        where: { userId: txn.userId },
        data: {
          amount: { increment: txn.amount },
          locked: { decrement: txn.amount },
        },
      });
    });
    res.json({ message: 'Captured' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Error while processing webhook' });
  }
});

app.post('/payout/hdfcWebhook', async (req, res) => {
  if (!isFromBank(req)) {
    res.status(401).json({ message: 'Invalid signature' });
    return;
  }

  const token = req.body?.token;
  if (typeof token !== 'string') {
    res.status(400).json({ message: 'Token required' });
    return;
  }

  try {
    await db.$transaction(async (tx) => {
      const payout = await tx.payout.findUnique({ where: { token } });
      if (!payout?.merchantId) throw new Error('Unknown payout');

      const { count } = await tx.payout.updateMany({
        where: { token, status: 'Processing' },
        data: { status: 'Success' },
      });
      if (count === 0) return;

      await tx.balance.update({
        where: { merchantId: payout.merchantId },
        data: {
          amount: { decrement: payout.amount },
          locked: { decrement: payout.amount },
        },
      });
    });
    res.json({ message: 'Captured' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Error while processing webhook' });
  }
});

if (!process.env.VERCEL) {
  app.listen(3003, () => console.log('Server is running at port 3003'));
}

export default app;
