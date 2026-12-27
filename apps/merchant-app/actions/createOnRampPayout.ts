'use server';

import { getServerSession } from 'next-auth';
import { after } from 'next/server';
import { authOptions } from '@/app/lib/authOptions';
import prisma from '@repo/db/client';
import { randomUUID } from 'crypto';
import { simulateBank } from '@/lib/dummybank';

export async function createOnRampPayout(amount: number, provider: string) {
  const token = randomUUID();
  const session = await getServerSession(authOptions);
  const merchantId = session?.user.id;
  if (!merchantId) {
    return {
      success: false,
      message: 'User not logged in',
    };
  }
  const paise = Math.round(amount * 100);
  if (!Number.isSafeInteger(paise) || paise <= 0 || paise > 10_000_000) {
    return {
      success: false,
      message: 'Enter a valid amount',
    };
  }

  const id = Number(merchantId);

  try {
    const [payout, balance] = await prisma.$transaction(async (tx) => {
      // lock the row so two payouts can't spend the same money
      await tx.$executeRaw`SELECT 1 FROM "Balance" WHERE "merchantId" = ${id} FOR UPDATE`;

      const current = await tx.balance.findUnique({
        where: { merchantId: id },
      });
      if (!current || current.amount - current.locked < paise) {
        throw new Error('Insufficient funds');
      }

      const payout = await tx.payout.create({
        data: {
          merchantId: id,
          amount: paise,
          status: 'Processing',
          startTime: new Date(),
          provider,
          token,
        },
      });
      const balance = await tx.balance.update({
        where: { merchantId: id },
        data: { locked: { increment: paise } },
      });
      return [payout, balance] as const;
    });

    after(() => simulateBank(token, id, paise, 'payout').catch(console.error));

    if (payout && balance) {
      return {
        success: true,
        message: 'On ramp payout added',
        payout,
        balance,
      };
    }
    return {
      success: false,
      message: 'Internal server error',
    };
  } catch (error) {
    console.error(error);
    return {
      success: false,
      message:
        error instanceof Error && error.message === 'Insufficient funds'
          ? error.message
          : 'Internal server error',
    };
  }
}
