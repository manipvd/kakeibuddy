import {
  AcceptInvitationInput,
  Account,
  Budget,
  BudgetProgress,
  CaptureJob,
  Category,
  ConfirmCaptureJobInput,
  ConfirmCaptureJobResult,
  ConfirmVerificationInput,
  CreateAccountInput,
  CreateCaptureJobInput,
  CreateCategoryInput,
  CreateGoalInput,
  CreateInvitationInput,
  CreateLoanInput,
  CreateOrganizationInput,
  CreateRecurringRuleInput,
  CreateTransactionInput,
  BillSplit,
  CreateBillSplitInput,
  CreateTripInput,
  CreateWorkspaceInput,
  CreatedInvitation,
  DeleteBudgetInput,
  ERROR_CODES,
  ErrorCode,
  ErrorResponse,
  Goal,
  Invitation,
  KakeiboMonth,
  KakeiboSummary,
  Loan,
  Membership,
  Organization,
  OrganizationWithRole,
  PageQuery,
  Paginated,
  PlatformSmtpSettings,
  ReceiptImage,
  RecurringRule,
  RequestEmailChangeInput,
  RequestPasswordChangeInput,
  RequestPhoneChangeInput,
  RunRecurringResult,
  SetBillSplitShareInput,
  Transaction,
  Trip,
  TripSummary,
  UpdateAccountInput,
  UpdateBillSplitInput,
  UpdateCategoryInput,
  UpdateGoalInput,
  UpdateLoanInput,
  UpdateMemberRoleInput,
  UpdateOrganizationInput,
  UpdateProfileInput,
  UpdateKakeiboMonthInput,
  UpdateRecurringRuleInput,
  UpdateSmtpSettingsInput,
  UpdateTransactionInput,
  UpdateTripInput,
  UpdateWorkspaceInput,
  UpsertBudgetInput,
  UpsertKakeiboMonthInput,
  UserProfile,
  UserSession,
  VerificationChallengeInfo,
  Workspace,
  WorkspaceBalances,
  WorkspaceInsights,
} from '@kbuddy/types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
    readonly correlationId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  /** Gateway base URL including the `/api` prefix, e.g. `http://localhost:4100/api`. */
  baseUrl: string;
  getAccessToken: () => string | undefined | Promise<string | undefined>;
  fetch?: typeof fetch;
  /** Called whenever a request fails with an expired/invalid session (401). Fire-and-forget. */
  onUnauthenticated?: () => void;
}

type Query = Record<string, string | number | null | undefined>;

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const doFetch = options.fetch ?? fetch;

  async function request<T>(
    method: string,
    path: string,
    init: { body?: unknown; query?: Query } = {},
  ): Promise<T> {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(init.query ?? {})) {
      if (value !== undefined && value !== null) search.set(key, String(value));
    }
    const url = `${baseUrl}${path}${search.size ? `?${search}` : ''}`;
    const token = await options.getAccessToken();
    const form = init.body instanceof FormData ? init.body : undefined;
    const response = await doFetch(url, {
      method,
      headers: {
        accept: 'application/json',
        ...(init.body !== undefined && !form && { 'content-type': 'application/json' }),
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
    });

    if (response.status === 204) return undefined as T;
    const text = await response.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
    if (!response.ok) {
      const error = (data as Partial<ErrorResponse> | undefined)?.error;
      const code = error?.code ?? ERROR_CODES.UNKNOWN_ERROR;
      if (response.status === 401 && code === ERROR_CODES.UNAUTHENTICATED) {
        options.onUnauthenticated?.();
      }
      throw new ApiError(
        response.status,
        code,
        error?.message ?? `Request failed with status ${response.status}`,
        error?.details,
        error?.correlationId,
      );
    }
    return data as T;
  }

  const id = encodeURIComponent;
  const page = (q?: PageQuery): Query => ({ page: q?.page, pageSize: q?.pageSize });
  const financeBase = (orgId: string, workspaceId: string) =>
    `/v1/finance/organizations/${id(orgId)}/workspaces/${id(workspaceId)}`;
  const budgetBase = (orgId: string, workspaceId: string) =>
    `/v1/budget/organizations/${id(orgId)}/workspaces/${id(workspaceId)}`;
  const captureBase = (orgId: string, workspaceId: string) =>
    `/v1/capture/organizations/${id(orgId)}/workspaces/${id(workspaceId)}`;

  return {
    users: {
      me: () => request<UserProfile>('GET', '/v1/users/me'),
      updateMe: (input: UpdateProfileInput) =>
        request<UserProfile>('PATCH', '/v1/users/me', { body: input }),
      verification: {
        requestEmailChange: (input: RequestEmailChangeInput) =>
          request<VerificationChallengeInfo>('POST', '/v1/users/me/email-change', {
            body: input,
          }),
        requestPhoneChange: (input: RequestPhoneChangeInput) =>
          request<VerificationChallengeInfo>('POST', '/v1/users/me/phone-change', {
            body: input,
          }),
        requestPasswordChange: (input: RequestPasswordChangeInput) =>
          request<VerificationChallengeInfo>('POST', '/v1/users/me/password-change', {
            body: input,
          }),
        confirm: (input: ConfirmVerificationInput) =>
          request<{ confirmed: true }>('POST', '/v1/users/me/verification/confirm', {
            body: input,
          }),
      },
    },
    sessions: {
      list: () => request<UserSession[]>('GET', '/v1/sessions'),
      revoke: (sessionId: string) => request<void>('DELETE', `/v1/sessions/${id(sessionId)}`),
    },
    organizations: {
      list: (q?: PageQuery) =>
        request<Paginated<OrganizationWithRole>>('GET', '/v1/organizations', {
          query: page(q),
        }),
      create: (input: CreateOrganizationInput) =>
        request<OrganizationWithRole>('POST', '/v1/organizations', { body: input }),
      get: (orgId: string) =>
        request<OrganizationWithRole>('GET', `/v1/organizations/${id(orgId)}`),
      update: (orgId: string, input: UpdateOrganizationInput) =>
        request<Organization>('PATCH', `/v1/organizations/${id(orgId)}`, { body: input }),
      workspaces: {
        list: (orgId: string) =>
          request<Workspace[]>('GET', `/v1/organizations/${id(orgId)}/workspaces`),
        create: (orgId: string, input: CreateWorkspaceInput) =>
          request<Workspace>('POST', `/v1/organizations/${id(orgId)}/workspaces`, {
            body: input,
          }),
        update: (orgId: string, workspaceId: string, input: UpdateWorkspaceInput) =>
          request<Workspace>(
            'PATCH',
            `/v1/organizations/${id(orgId)}/workspaces/${id(workspaceId)}`,
            { body: input },
          ),
        delete: (orgId: string, workspaceId: string) =>
          request<void>('DELETE', `/v1/organizations/${id(orgId)}/workspaces/${id(workspaceId)}`),
      },
      members: {
        list: (orgId: string, q?: PageQuery) =>
          request<Paginated<Membership>>('GET', `/v1/organizations/${id(orgId)}/members`, {
            query: page(q),
          }),
        updateRole: (orgId: string, userId: string, input: UpdateMemberRoleInput) =>
          request<Membership>('PATCH', `/v1/organizations/${id(orgId)}/members/${id(userId)}`, {
            body: input,
          }),
        remove: (orgId: string, userId: string) =>
          request<void>('DELETE', `/v1/organizations/${id(orgId)}/members/${id(userId)}`),
      },
      invitations: {
        list: (orgId: string) =>
          request<Invitation[]>('GET', `/v1/organizations/${id(orgId)}/invitations`),
        create: (orgId: string, input: CreateInvitationInput) =>
          request<CreatedInvitation>('POST', `/v1/organizations/${id(orgId)}/invitations`, {
            body: input,
          }),
        revoke: (orgId: string, invitationId: string) =>
          request<void>('DELETE', `/v1/organizations/${id(orgId)}/invitations/${id(invitationId)}`),
      },
    },
    platformSettings: {
      smtp: {
        get: () => request<PlatformSmtpSettings>('GET', '/v1/platform/settings/smtp'),
        update: (input: UpdateSmtpSettingsInput) =>
          request<PlatformSmtpSettings>('PUT', '/v1/platform/settings/smtp', { body: input }),
      },
    },
    invitations: {
      accept: (input: AcceptInvitationInput) =>
        request<OrganizationWithRole>('POST', '/v1/invitations/accept', { body: input }),
    },
    finance: {
      accounts: (orgId: string, workspaceId: string) =>
        request<Account[]>('GET', `${financeBase(orgId, workspaceId)}/accounts`),
      createAccount: (orgId: string, workspaceId: string, input: CreateAccountInput) =>
        request<Account>('POST', `${financeBase(orgId, workspaceId)}/accounts`, {
          body: input,
        }),
      updateAccount: (
        orgId: string,
        workspaceId: string,
        accountId: string,
        input: UpdateAccountInput,
      ) =>
        request<Account>('PATCH', `${financeBase(orgId, workspaceId)}/accounts/${id(accountId)}`, {
          body: input,
        }),
      archiveAccount: (orgId: string, workspaceId: string, accountId: string) =>
        request<void>('DELETE', `${financeBase(orgId, workspaceId)}/accounts/${id(accountId)}`),

      categories: (orgId: string, workspaceId: string) =>
        request<Category[]>('GET', `${financeBase(orgId, workspaceId)}/categories`),
      createCategory: (orgId: string, workspaceId: string, input: CreateCategoryInput) =>
        request<Category>('POST', `${financeBase(orgId, workspaceId)}/categories`, {
          body: input,
        }),
      updateCategory: (
        orgId: string,
        workspaceId: string,
        categoryId: string,
        input: UpdateCategoryInput,
      ) =>
        request<Category>(
          'PATCH',
          `${financeBase(orgId, workspaceId)}/categories/${id(categoryId)}`,
          { body: input },
        ),
      deleteCategory: (orgId: string, workspaceId: string, categoryId: string) =>
        request<void>('DELETE', `${financeBase(orgId, workspaceId)}/categories/${id(categoryId)}`),

      transactions: (
        orgId: string,
        workspaceId: string,
        query?: PageQuery & {
          accountId?: string;
          categoryId?: string;
          tripId?: string;
          type?: string;
          from?: string;
          to?: string;
        },
      ) =>
        request<Paginated<Transaction>>('GET', `${financeBase(orgId, workspaceId)}/transactions`, {
          query: { ...page(query), ...query },
        }),
      createTransaction: (orgId: string, workspaceId: string, input: CreateTransactionInput) =>
        request<Transaction>('POST', `${financeBase(orgId, workspaceId)}/transactions`, {
          body: input,
        }),
      updateTransaction: (
        orgId: string,
        workspaceId: string,
        transactionId: string,
        input: UpdateTransactionInput,
      ) =>
        request<Transaction>(
          'PATCH',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}`,
          { body: input },
        ),
      deleteTransaction: (orgId: string, workspaceId: string, transactionId: string) =>
        request<void>(
          'DELETE',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}`,
        ),
      /** Receipt images with data URLs — the transaction DTO only carries metadata. */
      transactionReceipts: (orgId: string, workspaceId: string, transactionId: string) =>
        request<ReceiptImage[]>(
          'GET',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}/receipts`,
        ),
      transaction: (orgId: string, workspaceId: string, transactionId: string) =>
        request<Transaction>(
          'GET',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}`,
        ),
      billSplit: (orgId: string, workspaceId: string, transactionId: string) =>
        request<BillSplit>(
          'GET',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}/split`,
        ),
      createBillSplit: (
        orgId: string,
        workspaceId: string,
        transactionId: string,
        input: CreateBillSplitInput,
      ) =>
        request<BillSplit>(
          'PUT',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}/split`,
          { body: input },
        ),
      updateBillSplit: (
        orgId: string,
        workspaceId: string,
        transactionId: string,
        input: UpdateBillSplitInput,
      ) =>
        request<BillSplit>(
          'PATCH',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}/split`,
          { body: input },
        ),
      deleteBillSplit: (orgId: string, workspaceId: string, transactionId: string) =>
        request<void>(
          'DELETE',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}/split`,
        ),
      setBillSplitShare: (
        orgId: string,
        workspaceId: string,
        transactionId: string,
        personId: string,
        input: SetBillSplitShareInput,
      ) =>
        request<BillSplit>(
          'PATCH',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}/split/shares/${encodeURIComponent(personId)}`,
          { body: input },
        ),
      billSplitShareSummary: (
        orgId: string,
        workspaceId: string,
        transactionId: string,
        personId: string,
      ) =>
        request<{ text: string }>(
          'GET',
          `${financeBase(orgId, workspaceId)}/transactions/${id(transactionId)}/split/share-summary`,
          { query: { personId } },
        ),

      trips: (orgId: string, workspaceId: string) =>
        request<Trip[]>('GET', `${financeBase(orgId, workspaceId)}/trips`),
      createTrip: (orgId: string, workspaceId: string, input: CreateTripInput) =>
        request<Trip>('POST', `${financeBase(orgId, workspaceId)}/trips`, { body: input }),
      updateTrip: (orgId: string, workspaceId: string, tripId: string, input: UpdateTripInput) =>
        request<Trip>('PATCH', `${financeBase(orgId, workspaceId)}/trips/${id(tripId)}`, {
          body: input,
        }),
      deleteTrip: (orgId: string, workspaceId: string, tripId: string) =>
        request<void>('DELETE', `${financeBase(orgId, workspaceId)}/trips/${id(tripId)}`),
      tripSummary: (orgId: string, workspaceId: string, tripId: string) =>
        request<TripSummary>(
          'GET',
          `${financeBase(orgId, workspaceId)}/trips/${id(tripId)}/summary`,
        ),

      balances: (orgId: string, workspaceId: string) =>
        request<WorkspaceBalances>('GET', `${financeBase(orgId, workspaceId)}/balances`),
    },
    budget: {
      list: (orgId: string, workspaceId: string, month: string) =>
        request<Budget[]>('GET', `${budgetBase(orgId, workspaceId)}/budgets`, {
          query: { month },
        }),
      upsert: (orgId: string, workspaceId: string, input: UpsertBudgetInput) =>
        request<Budget>('PUT', `${budgetBase(orgId, workspaceId)}/budgets`, { body: input }),
      remove: (orgId: string, workspaceId: string, input: DeleteBudgetInput) =>
        request<void>('DELETE', `${budgetBase(orgId, workspaceId)}/budgets`, { query: input }),
      progress: (orgId: string, workspaceId: string, month: string) =>
        request<BudgetProgress[]>('GET', `${budgetBase(orgId, workspaceId)}/budgets/progress`, {
          query: { month },
        }),
      kakeibo: (orgId: string, workspaceId: string, month: string) =>
        request<KakeiboSummary>('GET', `${budgetBase(orgId, workspaceId)}/kakeibo`, {
          query: { month },
        }),
      kakeiboMonths: (orgId: string, workspaceId: string) =>
        request<KakeiboMonth[]>('GET', `${budgetBase(orgId, workspaceId)}/kakeibo/months`),
      upsertKakeiboMonth: (orgId: string, workspaceId: string, input: UpsertKakeiboMonthInput) =>
        request<KakeiboMonth>('PUT', `${budgetBase(orgId, workspaceId)}/kakeibo/months`, {
          body: input,
        }),
      updateKakeiboMonth: (
        orgId: string,
        workspaceId: string,
        month: string,
        input: UpdateKakeiboMonthInput,
      ) =>
        request<KakeiboMonth>(
          'PATCH',
          `${budgetBase(orgId, workspaceId)}/kakeibo/months/${month}`,
          { body: input },
        ),
      insights: (orgId: string, workspaceId: string, month?: string) =>
        request<WorkspaceInsights>('GET', `${budgetBase(orgId, workspaceId)}/insights`, {
          query: { month },
        }),

      goals: (orgId: string, workspaceId: string) =>
        request<Goal[]>('GET', `${budgetBase(orgId, workspaceId)}/goals`),
      createGoal: (orgId: string, workspaceId: string, input: CreateGoalInput) =>
        request<Goal>('POST', `${budgetBase(orgId, workspaceId)}/goals`, { body: input }),
      updateGoal: (orgId: string, workspaceId: string, goalId: string, input: UpdateGoalInput) =>
        request<Goal>('PATCH', `${budgetBase(orgId, workspaceId)}/goals/${id(goalId)}`, {
          body: input,
        }),
      deleteGoal: (orgId: string, workspaceId: string, goalId: string) =>
        request<void>('DELETE', `${budgetBase(orgId, workspaceId)}/goals/${id(goalId)}`),

      recurring: (orgId: string, workspaceId: string) =>
        request<RecurringRule[]>('GET', `${budgetBase(orgId, workspaceId)}/recurring`),
      createRecurring: (orgId: string, workspaceId: string, input: CreateRecurringRuleInput) =>
        request<RecurringRule>('POST', `${budgetBase(orgId, workspaceId)}/recurring`, {
          body: input,
        }),
      updateRecurring: (
        orgId: string,
        workspaceId: string,
        ruleId: string,
        input: UpdateRecurringRuleInput,
      ) =>
        request<RecurringRule>(
          'PATCH',
          `${budgetBase(orgId, workspaceId)}/recurring/${id(ruleId)}`,
          { body: input },
        ),
      deleteRecurring: (orgId: string, workspaceId: string, ruleId: string) =>
        request<void>('DELETE', `${budgetBase(orgId, workspaceId)}/recurring/${id(ruleId)}`),
      runRecurring: (orgId: string, workspaceId: string) =>
        request<RunRecurringResult>('POST', `${budgetBase(orgId, workspaceId)}/recurring/run`),

      loans: (orgId: string, workspaceId: string) =>
        request<Loan[]>('GET', `${budgetBase(orgId, workspaceId)}/loans`),
      createLoan: (orgId: string, workspaceId: string, input: CreateLoanInput) =>
        request<Loan>('POST', `${budgetBase(orgId, workspaceId)}/loans`, { body: input }),
      updateLoan: (orgId: string, workspaceId: string, loanId: string, input: UpdateLoanInput) =>
        request<Loan>('PATCH', `${budgetBase(orgId, workspaceId)}/loans/${id(loanId)}`, {
          body: input,
        }),
      deleteLoan: (orgId: string, workspaceId: string, loanId: string) =>
        request<void>('DELETE', `${budgetBase(orgId, workspaceId)}/loans/${id(loanId)}`),
      setInstallmentPaid: (
        orgId: string,
        workspaceId: string,
        loanId: string,
        installmentNo: number,
        paid: boolean,
        options?: { paidFromAccountId?: string; paidOn?: string },
      ) =>
        request<Loan>(
          'PATCH',
          `${budgetBase(orgId, workspaceId)}/loans/${id(loanId)}/installments/${installmentNo}`,
          { body: { paid, ...options } },
        ),
    },
    capture: {
      jobs: (orgId: string, workspaceId: string) =>
        request<CaptureJob[]>('GET', `${captureBase(orgId, workspaceId)}/jobs`),
      createJob: (orgId: string, workspaceId: string, input: CreateCaptureJobInput) =>
        request<CaptureJob>('POST', `${captureBase(orgId, workspaceId)}/jobs`, { body: input }),
      /** Uploads a receipt photo for OCR → drafts. `file` is a Blob (web) or `{ uri, name, type }` (React Native). */
      createImageJob: (
        orgId: string,
        workspaceId: string,
        file: Blob | { uri: string; name: string; type: string },
      ) => {
        const form = new FormData();
        form.append('image', file as unknown as Blob);
        return request<CaptureJob>('POST', `${captureBase(orgId, workspaceId)}/jobs/image`, {
          body: form,
        });
      },
      getJob: (orgId: string, workspaceId: string, jobId: string) =>
        request<CaptureJob>('GET', `${captureBase(orgId, workspaceId)}/jobs/${id(jobId)}`),
      confirmJob: (
        orgId: string,
        workspaceId: string,
        jobId: string,
        input: ConfirmCaptureJobInput,
      ) =>
        request<ConfirmCaptureJobResult>(
          'POST',
          `${captureBase(orgId, workspaceId)}/jobs/${id(jobId)}/confirm`,
          { body: input },
        ),
    },
    raw: request,
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
