import type { OrgRole } from './organization.js';

export const EVENTS_EXCHANGE = 'kbuddy.events';

export interface EventPayloads {
  'identity.user_registered': { userId: string; email: string; displayName: string };
  'identity.user_profile_updated': { userId: string; email: string; displayName: string };
  'identity.user_email_changed': { userId: string; email: string };
  'identity.user_password_changed': { userId: string };
  'organization.created': {
    organizationId: string;
    name: string;
    slug: string;
    createdBy: string;
  };
  'organization.member_added': { organizationId: string; userId: string; role: OrgRole };
  'organization.member_removed': { organizationId: string; userId: string };
  'organization.invitation_created': {
    organizationId: string;
    invitationId: string;
    email: string;
    role: OrgRole;
    invitedBy: string;
    expiresAt: string;
  };
  'finance.account_created': {
    organizationId: string;
    workspaceId: string;
    accountId: string;
    type: string;
    currency: string;
    createdBy: string;
  };
  'finance.transaction_created': {
    organizationId: string;
    workspaceId: string;
    transactionId: string;
    accountId: string;
    categoryId: string | null;
    type: string;
    amountMinor: number;
    currency: string;
    occurredAt: string;
    createdBy: string;
  };
  'budget.budget_exceeded': {
    organizationId: string;
    workspaceId: string;
    budgetId: string;
    categoryId: string | null;
    kakeiboPillar: string | null;
    period: string;
    spentMinor: number;
    limitMinor: number;
    currency: string;
  };
  'budget.goal_reached': {
    organizationId: string;
    workspaceId: string;
    goalId: string;
    targetMinor: number;
    currency: string;
  };
  'capture.job_completed': {
    organizationId: string;
    workspaceId: string;
    jobId: string;
    kind: string;
    transactionIds: string[];
  };
}

export type EventType = keyof EventPayloads;

export interface DomainEvent<T extends EventType = EventType> {
  id: string;
  type: T;
  source: string;
  occurredAt: string;
  correlationId?: string;
  payload: EventPayloads[T];
}
