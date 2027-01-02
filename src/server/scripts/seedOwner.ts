import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { formatInTimeZone } from 'date-fns-tz';
import { disconnectPrisma, getPrismaClient } from '../db/prisma';
import { getServerEnv } from '../env';

async function main(): Promise<void> {
  const env = getServerEnv();

  if (!env.isDatabaseConfigured) {
    throw new Error('DATABASE_URL must be set in .env before seeding the private owner account.');
  }

  if (!env.ownerEmail) {
    throw new Error('OWNER_EMAIL must be set in .env before running owner:seed.');
  }

  if (!env.ownerBootstrapPassword || env.ownerBootstrapPassword.length < 8) {
    throw new Error(
      'OWNER_BOOTSTRAP_PASSWORD must be at least 8 characters in .env before running owner:seed.'
    );
  }

  const prisma = getPrismaClient();
  const displayName = env.ownerDisplayName || 'Hunter';

  const existingUsers = await prisma.user.findMany({
    select: { id: true, email: true },
  });

  const matchingUser = existingUsers.find(
    (user) => user.email.trim().toLowerCase() === env.ownerEmail
  );

  if (existingUsers.length > 0 && !matchingUser) {
    throw new Error(
      `Refusing to create a second owner account. Database already belongs to ${existingUsers[0].email}.`
    );
  }

  const passwordHash = await hashPassword(env.ownerBootstrapPassword);
  const nowIso = new Date().toISOString();
  const defaultTimezone = 'Asia/Kolkata';
  const todayKey = formatInTimeZone(new Date(), defaultTimezone, 'yyyy-MM-dd');

  const userId = matchingUser?.id ?? randomUUID();

  await prisma.$transaction(async (tx) => {
    if (!matchingUser) {
      await tx.user.create({
        data: {
          id: userId,
          email: env.ownerEmail,
          name: displayName,
          emailVerified: true,
        },
      });
    } else {
      await tx.user.update({
        where: { id: userId },
        data: {
          name: displayName,
          emailVerified: true,
        },
      });
    }

    const existingCredential = await tx.account.findFirst({
      where: {
        userId,
        providerId: 'credential',
      },
    });

    if (existingCredential) {
      await tx.account.update({
        where: { id: existingCredential.id },
        data: {
          password: passwordHash,
        },
      });
    } else {
      await tx.account.create({
        data: {
          id: randomUUID(),
          userId,
          accountId: userId,
          providerId: 'credential',
          password: passwordHash,
        },
      });
    }

    await tx.profile.upsert({
      where: { userId },
      update: {},
      create: {
        id: `${userId}:profile`,
        userId,
        displayName,
        avatarAccent: '#38bdf8',
        journeyStartAt: nowIso,
        journeyStartDate: todayKey,
        timezone: defaultTimezone,
        createdWithAppVersion: '2.0.0',
        onboardingCompleted: false,
      },
    });

    await tx.settings.upsert({
      where: { userId },
      update: {},
      create: {
        id: `${userId}:settings`,
        userId,
        timezone: defaultTimezone,
        dayBoundaryTime: '04:00',
        qualifyingDayRule: 'at_least_one_completion',
        qualifyingMinXp: 20,
        theme: 'dark',
        soundEnabled: false,
      },
    });
  });

  console.info(
    `[ASCEND] Owner account ${matchingUser ? 'updated' : 'seeded'} for ${env.ownerEmail}.`
  );
}

main()
  .catch((error: unknown) => {
    console.error('[ASCEND] owner:seed failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
