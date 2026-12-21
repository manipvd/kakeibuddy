// One-off backfill: encrypts plaintext user email/displayName in place.
// Reuses the shared PiiService so the ciphertext format can never drift.
// Usage: node scripts/backfill-pii.mjs  (reads DATABASE_URL + PII_ENCRYPTION_KEY from .env)
import { PrismaPg } from '@prisma/adapter-pg';
import { PiiService } from '@kbuddy/service-kit';
import { PrismaClient } from '../dist/generated/prisma/client.js';

const url = process.env.DATABASE_URL;
const key = process.env.PII_ENCRYPTION_KEY;
if (!url || !key) {
  console.error('DATABASE_URL and PII_ENCRYPTION_KEY must be set');
  process.exit(1);
}

const pii = new PiiService(key, process.env.NODE_ENV ?? 'development');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const users = await prisma.user.findMany({
  select: { id: true, email: true, displayName: true },
});
let updated = 0;
for (const u of users) {
  const email = u.email && !pii.isEncrypted(u.email) ? pii.encrypt(u.email.toLowerCase()) : u.email;
  const displayName =
    u.displayName && !pii.isEncrypted(u.displayName) ? pii.encrypt(u.displayName) : u.displayName;
  if (email !== u.email || displayName !== u.displayName) {
    await prisma.user.update({ where: { id: u.id }, data: { email, displayName } });
    updated++;
  }
}
console.log(`Encrypted ${updated} of ${users.length} users`);
await prisma.$disconnect();
