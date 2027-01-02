import { hashPassword } from 'better-auth/crypto';
import { disconnectPrisma, getPrismaClient } from '../db/prisma';
import { getServerEnv } from '../env';

async function main(): Promise<void> {
  const env = getServerEnv();

  if (!env.isDatabaseConfigured) {
    throw new Error('DATABASE_URL must be set in .env before resetting the owner password.');
  }

  if (!env.ownerEmail) {
    throw new Error('OWNER_EMAIL must be set in .env before running owner:reset-password.');
  }

  if (!env.ownerBootstrapPassword || env.ownerBootstrapPassword.length < 8) {
    throw new Error(
      'OWNER_BOOTSTRAP_PASSWORD must be at least 8 characters in .env before running owner:reset-password.'
    );
  }

  const prisma = getPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: env.ownerEmail },
    select: { id: true, email: true },
  });

  if (!user) {
    throw new Error(`Owner user ${env.ownerEmail} not found. Run npm run owner:seed first.`);
  }

  const passwordHash = await hashPassword(env.ownerBootstrapPassword);

  await prisma.$transaction(async (tx) => {
    const updated = await tx.account.updateMany({
      where: {
        userId: user.id,
        providerId: 'credential',
      },
      data: {
        password: passwordHash,
      },
    });

    if (updated.count === 0) {
      throw new Error('Credential account record missing for owner. Run npm run owner:seed.');
    }

    // Revoke existing sessions so older devices must re-authenticate after rotation.
    await tx.session.deleteMany({
      where: { userId: user.id },
    });
  });

  console.info(`[ASCEND] Password updated and active sessions revoked for ${user.email}.`);
}

main()
  .catch((error: unknown) => {
    console.error(
      '[ASCEND] owner:reset-password failed:',
      error instanceof Error ? error.message : error
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
