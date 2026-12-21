import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import * as SecureStore from 'expo-secure-store';
import type { UserProfile } from '@kbuddy/types';
import { apiClient } from './api';
import { config, issuer, redirectUri } from './config';
import { clearTokens, loadTokens, onSessionCleared, storeTokens } from './tokens';

WebBrowser.maybeCompleteAuthSession();

const ORG_KEY = 'kb.org';
const WS_KEY = 'kb.ws';

export type SessionStatus = 'loading' | 'signed-out' | 'needs-workspace' | 'ready';

interface SessionContextValue {
  status: SessionStatus;
  user: UserProfile | null;
  orgId: string | null;
  workspaceId: string | null;
  /** Starts the Keycloak PKCE sign-in flow. */
  signIn: () => void;
  signOut: () => Promise<void>;
  /** Persists the chosen household + ledger and unlocks the app. */
  selectWorkspace: (orgId: string, workspaceId: string) => Promise<void>;
  /** Drops the workspace selection (e.g. "switch household"); status → needs-workspace. */
  clearWorkspace: () => Promise<void>;
  authError: string | null;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const discovery = AuthSession.useAutoDiscovery(issuer);
  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: config.clientId,
      redirectUri,
      scopes: ['openid', 'profile', 'email'],
      usePKCE: true,
    },
    discovery,
  );

  /** Loads profile + workspace selection after tokens are available. */
  const bootstrap = useCallback(async () => {
    try {
      const profile = await apiClient.users.me();
      setUser(profile);
      const [org, ws] = await Promise.all([
        SecureStore.getItemAsync(ORG_KEY),
        SecureStore.getItemAsync(WS_KEY),
      ]);
      setOrgId(org);
      setWorkspaceId(ws);
      setStatus(org && ws ? 'ready' : 'needs-workspace');
    } catch {
      setUser(null);
      setStatus('signed-out');
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const tokens = await loadTokens();
      if (!tokens) {
        setStatus('signed-out');
        return;
      }
      await bootstrap();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A cleared token store (refresh failure / 401) signs the user out.
  useEffect(
    () =>
      onSessionCleared(() => {
        setUser(null);
        setOrgId(null);
        setWorkspaceId(null);
        setStatus('signed-out');
      }),
    [],
  );

  // Complete the PKCE code exchange once the browser redirect arrives.
  useEffect(() => {
    if (response?.type !== 'success' || !request || !discovery) return;
    const code = response.params.code;
    const verifier = request.codeVerifier;
    if (!code || !verifier) {
      setAuthError('Sign-in response was missing the authorization code.');
      return;
    }
    void (async () => {
      setAuthError(null);
      try {
        const res = await AuthSession.exchangeCodeAsync(
          {
            clientId: config.clientId,
            code,
            redirectUri,
            extraParams: { code_verifier: verifier },
          },
          discovery,
        );
        await storeTokens({
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
          expiresAt: Date.now() + (res.expiresIn ?? 300) * 1000,
        });
        await bootstrap();
      } catch (e) {
        setAuthError(e instanceof Error ? e.message : 'Sign-in failed.');
      }
    })();
  }, [response, request, discovery, bootstrap]);

  const signIn = useCallback(() => {
    setAuthError(null);
    void promptAsync();
  }, [promptAsync]);

  const signOut = useCallback(async () => {
    const tokens = await loadTokens();
    if (tokens?.refreshToken) {
      // Best-effort revocation; local sign-out proceeds regardless.
      await AuthSession.revokeAsync(
        { clientId: config.clientId, token: tokens.refreshToken },
        discovery ? { revocationEndpoint: discovery.revocationEndpoint } : {},
      ).catch(() => {});
    }
    await Promise.all([
      clearTokens(),
      SecureStore.deleteItemAsync(ORG_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(WS_KEY).catch(() => {}),
    ]);
    setUser(null);
    setOrgId(null);
    setWorkspaceId(null);
    setStatus('signed-out');
  }, [discovery]);

  const selectWorkspace = useCallback(async (nextOrg: string, nextWs: string) => {
    await Promise.all([
      SecureStore.setItemAsync(ORG_KEY, nextOrg),
      SecureStore.setItemAsync(WS_KEY, nextWs),
    ]);
    setOrgId(nextOrg);
    setWorkspaceId(nextWs);
    setStatus('ready');
  }, []);

  const clearWorkspace = useCallback(async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(ORG_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(WS_KEY).catch(() => {}),
    ]);
    setOrgId(null);
    setWorkspaceId(null);
    setStatus('needs-workspace');
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      status,
      user,
      orgId,
      workspaceId,
      signIn,
      signOut,
      selectWorkspace,
      clearWorkspace,
      authError,
    }),
    [status, user, orgId, workspaceId, signIn, signOut, selectWorkspace, clearWorkspace, authError],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
