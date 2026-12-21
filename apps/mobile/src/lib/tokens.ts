import * as SecureStore from 'expo-secure-store';
import * as AuthSession from 'expo-auth-session';
import { config, tokenEndpoint } from './config';

const TOKENS_KEY = 'kb.tokens';
const REFRESH_MARGIN_MS = 60_000;

export interface StoredTokens {
  accessToken: string;
  refreshToken?: string;
  /** Epoch ms when the access token expires. */
  expiresAt: number;
}

let cache: StoredTokens | null = null;
let loaded = false;
let refreshInFlight: Promise<StoredTokens | null> | null = null;
const clearedListeners = new Set<() => void>();

export function onSessionCleared(listener: () => void) {
  clearedListeners.add(listener);
  return () => {
    clearedListeners.delete(listener);
  };
}

function emitCleared() {
  cache = null;
  loaded = true;
  for (const listener of clearedListeners) listener();
}

export async function loadTokens(): Promise<StoredTokens | null> {
  if (loaded) return cache;
  try {
    const raw = await SecureStore.getItemAsync(TOKENS_KEY);
    if (raw) cache = JSON.parse(raw) as StoredTokens;
  } catch {
    cache = null;
  }
  loaded = true;
  return cache;
}

export async function storeTokens(tokens: StoredTokens) {
  cache = tokens;
  loaded = true;
  await SecureStore.setItemAsync(TOKENS_KEY, JSON.stringify(tokens));
}

export async function clearTokens() {
  cache = null;
  loaded = true;
  await SecureStore.deleteItemAsync(TOKENS_KEY).catch(() => {});
  emitCleared();
}

function expiresAtFrom(expiresInSeconds: number | undefined) {
  return Date.now() + (expiresInSeconds ?? 3600) * 1000;
}

async function refresh(tokens: StoredTokens): Promise<StoredTokens | null> {
  if (!tokens.refreshToken) {
    await clearTokens();
    return null;
  }
  try {
    const res = await AuthSession.refreshAsync(
      { clientId: config.clientId, refreshToken: tokens.refreshToken },
      { tokenEndpoint },
    );
    const next: StoredTokens = {
      accessToken: res.accessToken,
      refreshToken: res.refreshToken ?? tokens.refreshToken,
      expiresAt: expiresAtFrom(res.expiresIn),
    };
    await storeTokens(next);
    return next;
  } catch {
    await clearTokens();
    return null;
  }
}

/**
 * Returns a usable access token, refreshing it when it is expired or about to
 * expire. Returns undefined (and clears storage) when the session is gone.
 */
export async function getValidAccessToken(): Promise<string | undefined> {
  const tokens = await loadTokens();
  if (!tokens) return undefined;
  if (tokens.expiresAt - Date.now() > REFRESH_MARGIN_MS) return tokens.accessToken;
  refreshInFlight ??= refresh(tokens).finally(() => {
    refreshInFlight = null;
  });
  const refreshed = await refreshInFlight;
  return refreshed?.accessToken;
}
