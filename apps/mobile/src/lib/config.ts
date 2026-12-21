/**
 * Environment configuration. EXPO_PUBLIC_* vars are inlined at bundle time.
 *
 * On a physical device `localhost` points at the device itself — set
 * EXPO_PUBLIC_API_URL / EXPO_PUBLIC_KEYCLOAK_URL to your dev machine's LAN IP
 * (e.g. http://192.168.1.10:4100). The Keycloak issuer must be reachable from
 * the device for the auth browser session to complete discovery.
 */
export const config = {
  keycloakUrl: process.env.EXPO_PUBLIC_KEYCLOAK_URL ?? 'http://localhost:8180',
  realm: process.env.EXPO_PUBLIC_KEYCLOAK_REALM ?? 'kbuddy',
  clientId: process.env.EXPO_PUBLIC_KEYCLOAK_CLIENT_ID ?? 'kbuddy-mobile',
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4100',
};

export const issuer = `${config.keycloakUrl}/realms/${config.realm}`;
export const tokenEndpoint = `${issuer}/protocol/openid-connect/token`;

/** Must stay within the Keycloak client's `kbuddy://*` redirect URIs. */
export const redirectUri = 'kbuddy://auth';

/** api-client paths are `/v1/...`; the gateway mounts them under `/api`. */
export const apiBaseUrl = `${config.apiUrl}/api`;
