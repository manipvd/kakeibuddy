// One-off backfill: encrypts plaintext membership email/displayName and invitation email.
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

const encIfNeeded = (value) => (value && !pii.isEncrypted(value) ? pii.encrypt(value) : value);

const memberships = await prisma.membership.findMany({
  select: { id: true, email: true, displayName: true },
});
let updatedMembers = 0;
for (const m of memberships) {
  const email = encIfNeeded(m.email?.toLowerCase());
  const displayName = encIfNeeded(m.displayName);
  if (email !== m.email || displayName !== m.displayName) {
    await prisma.membership.update({ where: { id: m.id }, data: { email, displayName } });
    updatedMembers++;
  }
}

const invitations = await prisma.invitation.findMany({ select: { id: true, email: true } });
let updatedInvites = 0;
for (const i of invitations) {
  const email = encIfNeeded(i.email?.toLowerCase());
  if (email !== i.email) {
    await prisma.invitation.update({ where: { id: i.id }, data: { email } });
    updatedInvites++;
  }
}
console.log(
  `Encrypted ${updatedMembers}/${memberships.length} memberships, ${updatedInvites}/${invitations.length} invitations`,
);
await prisma.$disconnect();
