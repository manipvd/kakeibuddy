import { createApiClient } from '@kbuddy/api-client';
import { apiBaseUrl } from './config';
import { clearTokens, getValidAccessToken } from './tokens';

/**
 * Shared typed API client. `getValidAccessToken` transparently refreshes the
 * Keycloak token; a 401 clears the session, which the SessionProvider observes
 * via `onSessionCleared` and routes back to sign-in.
 */
export const apiClient = createApiClient({
  baseUrl: apiBaseUrl,
  getAccessToken: getValidAccessToken,
  onUnauthenticated: () => {
    void clearTokens();
  },
});
