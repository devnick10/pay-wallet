'use server';

import { getServerSession } from 'next-auth';
import { after } from 'next/server';
import { authOptions } from '@/app/lib/authOptions';
import prisma from '@repo/db/client';
import { randomUUID } from 'crypto';
import { simulateBank } from '@/lib/dummybank';

export async function createOnRampTransaction(
  amount: number,
  provider: string,
) {
  const session = await getServerSession(authOptions);
  const userId = Number(session?.user.id);
  if (!userId) {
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

  const token = randomUUID();

  try {
    await prisma.$transaction([
      prisma.onRampTransaction.create({
        data: {
          userId,
          amount: paise,
          status: 'Processing',
          startTime: new Date(),
          provider,
          token,
        },
      }),
      prisma.balance.update({
        where: { userId },
        data: { locked: { increment: paise } },
      }),
    ]);

    after(() => simulateBank(token, userId, paise).catch(console.error));

    // read again, because the webhook may have changed these rows
    const [txn, balance] = await Promise.all([
      prisma.onRampTransaction.findUniqueOrThrow({ where: { token } }),
      prisma.balance.findUniqueOrThrow({ where: { userId } }),
    ]);
    const { token: _token, ...safeTxn } = txn;

    return {
      success: true,
      message: 'OnRampTransaction added.',
      onRampTxns: {
        ...safeTxn,
        time: txn.startTime,
        id: String(txn.id),
      },
      balance,
    };
  } catch (error) {
    console.error(error);
    return {
      success: false,
      message: 'Internal server error',
    };
  }
}
