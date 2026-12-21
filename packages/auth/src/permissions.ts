import { hasOrgPermission, ORG_PERMISSIONS, type OrgPermission, type OrgRole } from '@kbuddy/types';

export { hasOrgPermission, ORG_PERMISSIONS, type OrgPermission };

const ROLE_RANK: Record<OrgRole, number> = { member: 1, admin: 2, owner: 3 };

/** True when `actor` may assign, change or remove a member holding `target`. */
export function canManageRole(actor: OrgRole, target: OrgRole): boolean {
  return actor === 'owner' || ROLE_RANK[actor] > ROLE_RANK[target];
}
