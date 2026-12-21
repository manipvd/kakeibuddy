import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { ERROR_CODES } from '@kbuddy/types';
import { getTokens } from '@/lib/auth';
import { serverEnv } from '@/lib/env';
import { isAllowedOrigin, issuerUrl } from '@/lib/tokens';

const SESSION_COOKIE = /^(__Secure-|__Host-)?next-auth\./;

/** Ends the portal session and the single sign-on session at the identity provider. */
export async function POST(request: NextRequest) {
  const env = serverEnv();
  const home = new URL('/', env.NEXTAUTH_URL);
  if (!isAllowedOrigin('POST', request.headers.get('origin'), home.origin)) {
    return NextResponse.json(
      { error: { code: ERROR_CODES.FORBIDDEN, message: 'Forbidden' } },
      { status: 403 },
    );
  }

  const { idToken } = await getTokens();
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (SESSION_COOKIE.test(name)) jar.delete(name);
  }
  if (!idToken) return NextResponse.redirect(home, 303);

  const endSession = new URL(issuerUrl(env.OIDC_ISSUER, '/protocol/openid-connect/logout'));
  endSession.searchParams.set('id_token_hint', idToken);
  endSession.searchParams.set('post_logout_redirect_uri', home.toString());
  return NextResponse.redirect(endSession, 303);
}
