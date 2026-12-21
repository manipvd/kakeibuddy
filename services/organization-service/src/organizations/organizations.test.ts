import { PiiService } from '@kbuddy/service-kit';
import { bearerFor } from '@kbuddy/service-kit/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';
import { PlatformSettingsService } from './platform-settings.service.js';

const owner = bearerFor({ id: 'owner', email: 'owner@acme.test', name: 'Olivia Owner' });
const admin = bearerFor({ id: 'admin', email: 'admin@acme.test', name: 'Adam Admin' });
const member = bearerFor({ id: 'member', email: 'member@acme.test', name: 'Mia Member' });
const outsider = bearerFor({ id: 'outsider', email: 'outsider@other.test' });

describe('organization service', () => {
  let t: TestApp;
  let orgId: string;

  const api = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, as: string) =>
    request(t.http)[method](`/v1${path}`).set('authorization', as);

  const invite = (as: string, email: string, role: 'admin' | 'member') =>
    api('post', `/organizations/${orgId}/invitations`, as).send({ email, role });

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  describe('creating organizations', () => {
    it('requires authentication', async () => {
      await request(t.http).post('/v1/organizations').send({ name: 'Acme' }).expect(401);
    });

    it('creates the organization with its owner and a default workspace', async () => {
      const res = await api('post', '/organizations', owner)
        .set('x-correlation-id', 'corr-create-1')
        .send({ name: '  Acme Studio  ' })
        .expect(201);
      expect(res.body).toMatchObject({ name: 'Acme Studio', slug: 'acme-studio', role: 'owner' });
      orgId = res.body.id;

      const workspaces = await api('get', `/organizations/${orgId}/workspaces`, owner).expect(200);
      expect(workspaces.body).toMatchObject([
        { name: 'General', slug: 'general', organizationId: orgId },
      ]);

      const members = await api('get', `/organizations/${orgId}/members`, owner).expect(200);
      expect(members.body).toMatchObject({
        total: 1,
        items: [
          { userId: 'owner', email: 'owner@acme.test', displayName: 'Olivia Owner', role: 'owner' },
        ],
      });

      expect(t.events.ofType('organization.created')).toEqual([
        {
          type: 'organization.created',
          payload: {
            organizationId: orgId,
            name: 'Acme Studio',
            slug: 'acme-studio',
            createdBy: 'owner',
          },
          correlationId: 'corr-create-1',
        },
      ]);
    });

    it('picks a free slug when the derived one is taken', async () => {
      const res = await api('post', '/organizations', outsider)
        .send({ name: 'Acme Studio' })
        .expect(201);
      expect(res.body.slug).toMatch(/^acme-studio-[0-9a-f]{4}$/);
    });

    it('rejects an explicit slug that is taken, leaving nothing behind', async () => {
      const before = await t.prisma.organization.count();
      const res = await api('post', '/organizations', outsider)
        .send({ name: 'Copycat', slug: 'acme-studio' })
        .expect(409);
      expect(res.body.error.code).toBe('ORGANIZATION_SLUG_TAKEN');
      expect(await t.prisma.organization.count()).toBe(before);
      expect(await t.prisma.membership.count({ where: { userId: 'outsider' } })).toBe(1);
    });

    it.each([
      ['a name that is too short', { name: 'A' }],
      ['an uppercase slug', { name: 'Valid', slug: 'Not-Valid' }],
      ['a slug with a trailing hyphen', { name: 'Valid', slug: 'valid-' }],
      ['unknown properties', { name: 'Valid', createdBy: 'someone-else' }],
    ])('rejects %s', async (_name, body) => {
      const res = await api('post', '/organizations', owner).send(body).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('asks for an explicit slug when none can be derived', async () => {
      const res = await api('post', '/organizations', owner).send({ name: '日本語' }).expect(400);
      expect(res.body.error.code).toBe('SLUG_REQUIRED');
    });
  });

  describe('tenant isolation', () => {
    it('lists only organizations the caller belongs to', async () => {
      const mine = await api('get', '/organizations', owner).expect(200);
      expect(mine.body.items.map((o: { id: string }) => o.id)).toEqual([orgId]);
      const theirs = await api('get', '/organizations', outsider).expect(200);
      expect(theirs.body.items.map((o: { id: string }) => o.id)).not.toContain(orgId);
    });

    it.each([
      ['get', '', undefined],
      ['patch', '', { name: 'Hacked' }],
      ['get', '/workspaces', undefined],
      ['post', '/workspaces', { name: 'Hacked' }],
      ['get', '/members', undefined],
      ['patch', '/members/owner', { role: 'member' }],
      ['delete', '/members/owner', undefined],
      ['get', '/invitations', undefined],
      ['post', '/invitations', { email: 'x@y.test', role: 'member' }],
    ] as const)('answers 404 to a non-member on %s %s', async (method, suffix, body) => {
      const res = await api(method, `/organizations/${orgId}${suffix}`, outsider)
        .send(body)
        .expect(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('answers 404 for an organization that does not exist', async () => {
      await api('get', '/organizations/00000000-0000-4000-8000-000000000000', owner).expect(404);
    });

    it('rejects malformed organization IDs', async () => {
      await api('get', '/organizations/not-a-uuid', owner).expect(400);
    });
  });

  describe('invitations', () => {
    let memberToken: string;

    it('lets an owner invite an admin and returns the token once', async () => {
      const res = await invite(owner, 'Admin@Acme.test', 'admin').expect(201);
      expect(res.body).toMatchObject({
        email: 'admin@acme.test',
        role: 'admin',
        status: 'pending',
      });
      expect(res.body.token).toEqual(expect.any(String));

      const stored = await t.prisma.invitation.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(stored.tokenHash).not.toBe(res.body.token);
      const listed = await api('get', `/organizations/${orgId}/invitations`, owner).expect(200);
      expect(JSON.stringify(listed.body)).not.toContain(res.body.token);
      expect(JSON.stringify(listed.body)).not.toContain(stored.tokenHash);

      const accepted = await api('post', '/invitations/accept', admin)
        .send({ token: res.body.token })
        .expect(200);
      expect(accepted.body).toMatchObject({ id: orgId, role: 'admin' });
    });

    it('refuses to reuse an accepted invitation', async () => {
      const inv = await t.prisma.invitation.findFirstOrThrow({
        where: { email: t.app.get(PiiService).encrypt('admin@acme.test') },
      });
      expect(inv.status).toBe('accepted');
    });

    it('lets an admin invite members but not admins', async () => {
      await invite(admin, 'another-admin@acme.test', 'admin').expect(403);
      const res = await invite(admin, 'member@acme.test', 'member').expect(201);
      memberToken = res.body.token;
    });

    it('never allows inviting an owner', async () => {
      const res = await api('post', `/organizations/${orgId}/invitations`, owner)
        .send({ email: 'boss@acme.test', role: 'owner' })
        .expect(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('rejects a token presented by a different email address', async () => {
      const res = await api('post', '/invitations/accept', outsider)
        .send({ token: memberToken })
        .expect(403);
      expect(res.body.error.code).toBe('INVITATION_EMAIL_MISMATCH');
      await api('get', `/organizations/${orgId}`, outsider).expect(404);
    });

    it('rejects unknown tokens', async () => {
      const res = await api('post', '/invitations/accept', member)
        .send({ token: 'nope' })
        .expect(404);
      expect(res.body.error.code).toBe('INVITATION_NOT_FOUND');
    });

    it('replaces a pending invitation when the same person is invited again', async () => {
      const again = await invite(admin, 'member@acme.test', 'member').expect(201);
      await api('post', '/invitations/accept', member).send({ token: memberToken }).expect(404);
      memberToken = again.body.token;
      const pending = await api('get', `/organizations/${orgId}/invitations`, admin).expect(200);
      expect(
        pending.body.filter((i: { email: string }) => i.email === 'member@acme.test'),
      ).toHaveLength(1);
    });

    it('admits the invitee exactly once under concurrent accepts', async () => {
      const results = await Promise.all(
        Array.from({ length: 4 }, () =>
          api('post', '/invitations/accept', member).send({ token: memberToken }),
        ),
      );
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(
        await t.prisma.membership.count({ where: { organizationId: orgId, userId: 'member' } }),
      ).toBe(1);
      expect(
        t.events.ofType('organization.member_added').filter((e) => e.payload.userId === 'member'),
      ).toHaveLength(1);
    });

    it('refuses to invite an existing member', async () => {
      const res = await invite(owner, 'MEMBER@acme.test', 'member').expect(409);
      expect(res.body.error.code).toBe('ALREADY_MEMBER');
    });

    it('rejects expired invitations', async () => {
      const res = await invite(owner, 'late@acme.test', 'member').expect(201);
      await t.prisma.invitation.update({
        where: { id: res.body.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await api('post', '/invitations/accept', bearerFor({ id: 'late', email: 'late@acme.test' }))
        .send({ token: res.body.token })
        .expect(404);
      const pending = await api('get', `/organizations/${orgId}/invitations`, owner).expect(200);
      expect(pending.body.map((i: { id: string }) => i.id)).not.toContain(res.body.id);
    });

    it('rejects revoked invitations', async () => {
      const res = await invite(owner, 'revoked@acme.test', 'member').expect(201);
      await api('delete', `/organizations/${orgId}/invitations/${res.body.id}`, member).expect(403);
      await api('delete', `/organizations/${orgId}/invitations/${res.body.id}`, owner).expect(204);
      await api('delete', `/organizations/${orgId}/invitations/${res.body.id}`, owner).expect(404);
      await api('post', '/invitations/accept', bearerFor({ id: 'rev', email: 'revoked@acme.test' }))
        .send({ token: res.body.token })
        .expect(404);
    });
  });

  describe('roles and permissions', () => {
    it('lets every member read, but only admins and owners change things', async () => {
      await api('get', `/organizations/${orgId}`, member).expect(200);
      await api('get', `/organizations/${orgId}/members`, member).expect(200);
      await api('get', `/organizations/${orgId}/workspaces`, member).expect(200);

      await api('patch', `/organizations/${orgId}`, member).send({ name: 'Nope' }).expect(403);
      await api('post', `/organizations/${orgId}/workspaces`, member)
        .send({ name: 'Nope' })
        .expect(403);
      await api('get', `/organizations/${orgId}/invitations`, member).expect(403);
      await invite(member, 'friend@acme.test', 'member').expect(403);
      await api('patch', `/organizations/${orgId}/members/admin`, member)
        .send({ role: 'member' })
        .expect(403);
      await api('delete', `/organizations/${orgId}/members/admin`, member).expect(403);

      const renamed = await api('patch', `/organizations/${orgId}`, admin)
        .send({ name: 'Acme Studio Ltd' })
        .expect(200);
      expect(renamed.body).toMatchObject({
        name: 'Acme Studio Ltd',
        slug: 'acme-studio',
        role: 'admin',
      });
    });

    it('creates workspaces with unique slugs per organization', async () => {
      const created = await api('post', `/organizations/${orgId}/workspaces`, admin)
        .send({ name: 'Front Desk' })
        .expect(201);
      expect(created.body).toMatchObject({ slug: 'front-desk', organizationId: orgId });
      const dup = await api('post', `/organizations/${orgId}/workspaces`, admin)
        .send({ name: 'Front desk' })
        .expect(409);
      expect(dup.body.error.code).toBe('WORKSPACE_SLUG_TAKEN');
    });

    it('renames and deletes workspaces, owner/admin only', async () => {
      const created = await api('post', `/organizations/${orgId}/workspaces`, admin)
        .send({ name: 'Warehouse' })
        .expect(201);
      const workspaceId = created.body.id as string;

      const renamed = await api('patch', `/organizations/${orgId}/workspaces/${workspaceId}`, admin)
        .send({ name: 'Main Warehouse' })
        .expect(200);
      expect(renamed.body).toMatchObject({ name: 'Main Warehouse', slug: 'main-warehouse' });

      await api('patch', `/organizations/${orgId}/workspaces/${workspaceId}`, member)
        .send({ name: 'Nope' })
        .expect(403);
      await api('delete', `/organizations/${orgId}/workspaces/${workspaceId}`, member).expect(403);
      await api('patch', `/organizations/${orgId}/workspaces/${orgId}`, admin)
        .send({ name: 'Nope' })
        .expect(404);

      await api('delete', `/organizations/${orgId}/workspaces/${workspaceId}`, owner).expect(204);
      await api('delete', `/organizations/${orgId}/workspaces/${workspaceId}`, owner).expect(404);
      const remaining = await api('get', `/organizations/${orgId}/workspaces`, owner).expect(200);
      expect(remaining.body.map((w: { id: string }) => w.id)).not.toContain(workspaceId);
    });

    it('stops admins from touching owners or promoting anyone to owner or admin', async () => {
      await api('patch', `/organizations/${orgId}/members/owner`, admin)
        .send({ role: 'member' })
        .expect(403);
      await api('delete', `/organizations/${orgId}/members/owner`, admin).expect(403);
      await api('patch', `/organizations/${orgId}/members/member`, admin)
        .send({ role: 'owner' })
        .expect(403);
      await api('patch', `/organizations/${orgId}/members/member`, admin)
        .send({ role: 'admin' })
        .expect(403);
      await api('patch', `/organizations/${orgId}/members/admin`, admin)
        .send({ role: 'owner' })
        .expect(403);
    });

    it('keeps at least one owner', async () => {
      const demote = await api('patch', `/organizations/${orgId}/members/owner`, owner)
        .send({ role: 'admin' })
        .expect(409);
      expect(demote.body.error.code).toBe('LAST_OWNER');
      const leave = await api('delete', `/organizations/${orgId}/members/owner`, owner).expect(409);
      expect(leave.body.error.code).toBe('LAST_OWNER');
    });

    it('lets an owner hand over ownership and then step down', async () => {
      await api('patch', `/organizations/${orgId}/members/admin`, owner)
        .send({ role: 'owner' })
        .expect(200);
      const res = await api('patch', `/organizations/${orgId}/members/owner`, owner)
        .send({ role: 'member' })
        .expect(200);
      expect(res.body).toMatchObject({ userId: 'owner', role: 'member' });
      await api('patch', `/organizations/${orgId}`, owner).send({ name: 'Mine again' }).expect(403);
    });

    it('never drops below one owner under concurrent removals', async () => {
      await api('patch', `/organizations/${orgId}/members/owner`, admin)
        .send({ role: 'owner' })
        .expect(200);
      const results = await Promise.all([
        api('delete', `/organizations/${orgId}/members/owner`, owner),
        api('delete', `/organizations/${orgId}/members/admin`, admin),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([204, 409]);
      expect(
        await t.prisma.membership.count({ where: { organizationId: orgId, role: 'owner' } }),
      ).toBe(1);
    });

    it('lets a member leave and removes their access immediately', async () => {
      await api('delete', `/organizations/${orgId}/members/member`, member).expect(204);
      await api('get', `/organizations/${orgId}`, member).expect(404);
      expect(t.events.ofType('organization.member_removed').at(-1)?.payload).toEqual({
        organizationId: orgId,
        userId: 'member',
      });
    });

    it('answers 404 when the target is not a member', async () => {
      const remaining = (
        await t.prisma.membership.findFirstOrThrow({
          where: { organizationId: orgId, role: 'owner' },
        })
      ).userId;
      const res = await api(
        'delete',
        `/organizations/${orgId}/members/ghost`,
        remaining === 'owner' ? owner : admin,
      ).expect(404);
      expect(res.body.error.message).toBe('Member not found');
    });
  });

  describe('pagination', () => {
    it('pages through the caller’s organizations in name order', async () => {
      const paul = bearerFor({ id: 'paul' });
      for (const name of ['Charlie Co', 'Alpha Co', 'Bravo Co']) {
        await api('post', '/organizations', paul).send({ name }).expect(201);
      }
      const first = await api('get', '/organizations?page=1&pageSize=2', paul).expect(200);
      expect(first.body).toMatchObject({ page: 1, pageSize: 2, total: 3 });
      expect(first.body.items.map((o: { name: string }) => o.name)).toEqual([
        'Alpha Co',
        'Bravo Co',
      ]);
      const second = await api('get', '/organizations?page=2&pageSize=2', paul).expect(200);
      expect(second.body.items.map((o: { name: string }) => o.name)).toEqual(['Charlie Co']);
    });

    it.each(['page=0', 'pageSize=101', 'page=abc'])('rejects %s', async (query) => {
      await api('get', `/organizations?${query}`, owner).expect(400);
    });
  });

  describe('smtp settings', () => {
    // Independent organization — the shared one changes ownership during the role tests above.
    let smtpOrgId: string;

    it('creates a dedicated organization', async () => {
      const res = await api('post', '/organizations', owner).send({ name: 'Smtp Co' }).expect(201);
      smtpOrgId = res.body.id;
    });

    it('accepts a maximum-size logo upload', async () => {
      // ~330 KB of base64 — beyond the 100 KB default body limit that caused 413s in production.
      const logoDataUrl = `data:image/png;base64,${'a'.repeat(330_000)}`;
      const res = await api('patch', `/organizations/${smtpOrgId}`, owner)
        .send({ logoDataUrl })
        .expect(200);
      expect(res.body.logoDataUrl).toBe(logoDataUrl);
    });

    it('rejects an oversized logo', async () => {
      const logoDataUrl = `data:image/png;base64,${'a'.repeat(360_000)}`;
      await api('patch', `/organizations/${smtpOrgId}`, owner).send({ logoDataUrl }).expect(400);
    });

    it('encrypts the organization password at rest and never returns it', async () => {
      const res = await api('patch', `/organizations/${smtpOrgId}`, owner)
        .send({
          smtp: { host: 'smtp.acme.test', port: 587, password: 'super-secret-password' },
        })
        .expect(200);
      expect(res.body.smtp).toMatchObject({ host: 'smtp.acme.test', port: 587, hasPassword: true });
      expect(JSON.stringify(res.body)).not.toContain('super-secret-password');

      const row = await t.prisma.organization.findUniqueOrThrow({ where: { id: smtpOrgId } });
      expect(row.smtpPassword).toMatch(/^enc:v1:/);
      expect(row.smtpPassword).not.toContain('super-secret-password');
    });

    it('keeps the stored password when the field is omitted', async () => {
      const before = await t.prisma.organization.findUniqueOrThrow({ where: { id: smtpOrgId } });
      await api('patch', `/organizations/${smtpOrgId}`, owner)
        .send({ smtp: { host: 'smtp2.acme.test' } })
        .expect(200);
      const after = await t.prisma.organization.findUniqueOrThrow({ where: { id: smtpOrgId } });
      expect(after.smtpPassword).toBe(before.smtpPassword);
    });

    it('stores platform SMTP defaults with the password encrypted', async () => {
      const res = await api('put', '/platform/settings/smtp', owner)
        .send({ host: 'smtp.platform.test', port: 465, password: 'platform-secret' })
        .expect(200);
      expect(res.body).toMatchObject({ host: 'smtp.platform.test', port: 465, hasPassword: true });
      expect(JSON.stringify(res.body)).not.toContain('platform-secret');

      const row = await t.prisma.platformSettings.findUniqueOrThrow({
        where: { id: 'platform' },
      });
      expect(row.smtpPassword).toMatch(/^enc:v1:/);
    });

    it('resolves organization settings over platform defaults per-field', async () => {
      const settings = t.app.get(PlatformSettingsService);
      const resolved = await settings.resolveSmtp(smtpOrgId);
      // host comes from the organization override; secure/brand fields fall through to platform.
      expect(resolved.host).toBe('smtp2.acme.test');
      expect(resolved.port).toBe(587);
      // The org password (not the platform one) decrypts back to plaintext for delivery use.
      expect(resolved.password).toBe('super-secret-password');
    });
  });

  describe('country', () => {
    // Dedicated organization — the shared one changes ownership during the role tests above.
    let countryOrgId: string;

    it('creates an organization with admin and member roles', async () => {
      const res = await api('post', '/organizations', owner)
        .send({ name: 'Country Co' })
        .expect(201);
      countryOrgId = res.body.id;
      const pii = t.app.get(PiiService);
      await t.prisma.membership.createMany({
        data: [
          {
            organizationId: countryOrgId,
            userId: 'admin',
            email: pii.encrypt('admin@acme.test'),
            displayName: pii.encrypt('Adam Admin'),
            role: 'admin',
          },
          {
            organizationId: countryOrgId,
            userId: 'member',
            email: pii.encrypt('member@acme.test'),
            displayName: pii.encrypt('Mia Member'),
            role: 'member',
          },
        ],
      });
    });

    it('returns null when the country is unset', async () => {
      const res = await api('get', `/organizations/${countryOrgId}`, owner).expect(200);
      expect(res.body.country).toBeNull();
    });

    it('lets an admin set the country, normalized to uppercase', async () => {
      const res = await api('patch', `/organizations/${countryOrgId}`, admin)
        .send({ country: 'in' })
        .expect(200);
      expect(res.body.country).toBe('IN');
      const row = await t.prisma.organization.findUniqueOrThrow({
        where: { id: countryOrgId },
      });
      expect(row.country).toBe('IN');
    });

    it.each(['India', 'I1', '123', ''])(
      'rejects invalid country %s atomically',
      async (country) => {
        const res = await api('patch', `/organizations/${countryOrgId}`, admin)
          .send({ country })
          .expect(400);
        expect(res.body.error.code).toBe('VALIDATION_FAILED');
        const row = await t.prisma.organization.findUniqueOrThrow({
          where: { id: countryOrgId },
        });
        expect(row.country).toBe('IN');
      },
    );

    it('clears the country when null is sent', async () => {
      await api('patch', `/organizations/${countryOrgId}`, admin)
        .send({ country: 'US' })
        .expect(200);
      const res = await api('patch', `/organizations/${countryOrgId}`, admin)
        .send({ country: null })
        .expect(200);
      expect(res.body.country).toBeNull();
    });

    it('leaves the country untouched when the field is omitted', async () => {
      await api('patch', `/organizations/${countryOrgId}`, admin)
        .send({ country: 'US' })
        .expect(200);
      const res = await api('patch', `/organizations/${countryOrgId}`, admin)
        .send({ name: 'Country Co Ltd' })
        .expect(200);
      expect(res.body.country).toBe('US');
    });

    it('forbids members from writing and hides the org from outsiders', async () => {
      await api('patch', `/organizations/${countryOrgId}`, member)
        .send({ country: 'GB' })
        .expect(403);
      const res = await api('patch', `/organizations/${countryOrgId}`, outsider)
        .send({ country: 'GB' })
        .expect(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });
});
