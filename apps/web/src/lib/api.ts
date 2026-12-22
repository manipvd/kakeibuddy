import { ApiError, createApiClient } from '@kbuddy/api-client';
import { sessionExpiry } from '@kbuddy/ui-web';
import { ERROR_CODES, type ErrorCode } from '@kbuddy/types';

/** Browser-side client. Calls go to the portal's own `/api/gateway` proxy, authenticated by cookie. */
export const api = createApiClient({
  baseUrl: '/api/gateway',
  getAccessToken: () => undefined,
  onUnauthenticated: () => sessionExpiry.emit(),
});

/** Codes whose backend message is too technical or ambiguous for end users. */
const friendlyMessages: Partial<Record<ErrorCode, string>> = {
  [ERROR_CODES.ORGANIZATION_SLUG_TAKEN]:
    'That organization address is already taken. Try a different name.',
  [ERROR_CODES.WORKSPACE_SLUG_TAKEN]:
    'A workspace with that name already exists. Try a different name.',
  [ERROR_CODES.SLUG_REQUIRED]: 'Use a name with at least two letters or numbers.',
  [ERROR_CODES.ALREADY_MEMBER]: 'That person is already a member of this organization.',
  [ERROR_CODES.LAST_OWNER]: 'An organization must keep at least one owner.',
  [ERROR_CODES.INVITATION_NOT_FOUND]: 'This invitation is invalid or has expired.',
  [ERROR_CODES.INVITATION_EMAIL_MISMATCH]: 'This invitation was sent to a different email address.',
  [ERROR_CODES.EMAIL_TAKEN]: 'That email address is already registered to another account.',
  [ERROR_CODES.VERIFICATION_CODE_INVALID]:
    'That code doesn’t match — check the email and try again.',
  [ERROR_CODES.VERIFICATION_EXPIRED]: 'That code has expired — request a new one.',
  [ERROR_CODES.VERIFICATION_NOT_FOUND]: 'No verification is pending — request a new code first.',
  [ERROR_CODES.VALIDATION_FAILED]: 'Check the highlighted fields and try again.',
  [ERROR_CODES.ACCOUNT_IN_USE]: 'This account has transactions — archive it instead of deleting.',
  [ERROR_CODES.ACCOUNT_ARCHIVED]: 'This account is archived.',
  [ERROR_CODES.CATEGORY_IN_USE]: 'This category is in use — deactivate it instead.',
  [ERROR_CODES.CATEGORY_SYSTEM]: 'Built-in categories cannot be changed.',
  [ERROR_CODES.TRANSFER_ACCOUNT_MISMATCH]: 'Pick a different destination account for the transfer.',
  [ERROR_CODES.BUDGET_PERIOD_CONFLICT]: 'A budget already exists for that period.',
  [ERROR_CODES.GOAL_ALREADY_FUNDED]: 'That goal has already reached its target.',
  [ERROR_CODES.RECURRING_RULE_INACTIVE]: 'That recurring rule is no longer active.',
  [ERROR_CODES.CAPTURE_JOB_NOT_FOUND]: 'That import job no longer exists.',
  [ERROR_CODES.CAPTURE_UNSUPPORTED_SOURCE]: 'That source type is not supported yet.',
  [ERROR_CODES.CAPTURE_SERVICE_UNAVAILABLE]: 'Could not read that image — try a clearer photo.',
  [ERROR_CODES.UNAUTHENTICATED]: 'Your session has expired; sign in again.',
  [ERROR_CODES.RATE_LIMITED]: 'Too many requests; try again shortly.',
  [ERROR_CODES.UPSTREAM_UNAVAILABLE]: 'A service is temporarily unavailable; try again shortly.',
  [ERROR_CODES.INTERNAL_ERROR]: 'Something went wrong on our side; try again shortly.',
};

export const errorMessage = (error: unknown) => {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  return friendlyMessages[error.code] ?? error.message;
};

export const queryKeys = {
  me: ['me'] as const,
  sessions: ['sessions'] as const,
  organizations: ['organizations'] as const,
  organization: (id: string) => ['organizations', id] as const,
  workspaces: (id: string) => ['organizations', id, 'workspaces'] as const,
  members: (id: string) => ['organizations', id, 'members'] as const,
  invitations: (id: string) => ['organizations', id, 'invitations'] as const,
  finance: {
    accounts: (orgId: string, workspaceId: string) =>
      ['finance', orgId, workspaceId, 'accounts'] as const,
    categories: (orgId: string, workspaceId: string) =>
      ['finance', orgId, workspaceId, 'categories'] as const,
    transactions: (orgId: string, workspaceId: string, filters: unknown) =>
      ['finance', orgId, workspaceId, 'transactions', filters] as const,
    balances: (orgId: string, workspaceId: string) =>
      ['finance', orgId, workspaceId, 'balances'] as const,
    trips: (orgId: string, workspaceId: string) =>
      ['finance', orgId, workspaceId, 'trips'] as const,
    tripSummary: (orgId: string, workspaceId: string, tripId: string) =>
      ['finance', orgId, workspaceId, 'trips', tripId, 'summary'] as const,
    transaction: (orgId: string, workspaceId: string, transactionId: string) =>
      ['finance', orgId, workspaceId, 'transactions', transactionId] as const,
    billSplit: (orgId: string, workspaceId: string, transactionId: string) =>
      ['finance', orgId, workspaceId, 'transactions', transactionId, 'split'] as const,
  },
  budget: {
    budgets: (orgId: string, workspaceId: string, month: string) =>
      ['budget', orgId, workspaceId, 'budgets', month] as const,
    progress: (orgId: string, workspaceId: string, month: string) =>
      ['budget', orgId, workspaceId, 'progress', month] as const,
    kakeibo: (orgId: string, workspaceId: string, month: string) =>
      ['budget', orgId, workspaceId, 'kakeibo', month] as const,
    kakeiboMonths: (orgId: string, workspaceId: string) =>
      ['budget', orgId, workspaceId, 'kakeibo', 'months'] as const,
    insights: (orgId: string, workspaceId: string, month?: string) =>
      ['budget', orgId, workspaceId, 'insights', month ?? 'current'] as const,
    goals: (orgId: string, workspaceId: string) => ['budget', orgId, workspaceId, 'goals'] as const,
    recurring: (orgId: string, workspaceId: string) =>
      ['budget', orgId, workspaceId, 'recurring'] as const,
    loans: (orgId: string, workspaceId: string) => ['budget', orgId, workspaceId, 'loans'] as const,
  },
  capture: {
    jobs: (orgId: string, workspaceId: string) => ['capture', orgId, workspaceId, 'jobs'] as const,
  },
};
