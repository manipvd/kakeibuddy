import { InvalidTokenError, type AuthUser, type TokenVerifier } from '@kbuddy/auth';
import type { EventPayloads, EventType } from '@kbuddy/types';

const PREFIX = 'test.';

/** Builds an Authorization header value that `fakeTokenVerifier` accepts. */
export function bearerFor(user: Partial<AuthUser> & Pick<AuthUser, 'id'>): string {
  const full: AuthUser = {
    email: `${user.id}@example.com`,
    emailVerified: true,
    name: user.id,
    realmRoles: [],
    ...user,
  };
  return `Bearer ${PREFIX}${Buffer.from(JSON.stringify(full)).toString('base64url')}`;
}

export const fakeTokenVerifier: TokenVerifier = {
  async verify(token) {
    if (!token.startsWith(PREFIX))
      throw new InvalidTokenError('Access token is invalid or expired');
    return JSON.parse(Buffer.from(token.slice(PREFIX.length), 'base64url').toString()) as AuthUser;
  },
};

export interface RecordedEvent<T extends EventType = EventType> {
  type: T;
  payload: EventPayloads[T];
  correlationId?: string;
}

/** Drop-in replacement for EventPublisher that records instead of delivering. */
export class RecordingEventPublisher {
  readonly events: RecordedEvent[] = [];

  async publish<T extends EventType>(type: T, payload: EventPayloads[T], correlationId?: string) {
    this.events.push({ type, payload, correlationId });
    return true;
  }

  ofType<T extends EventType>(type: T): RecordedEvent<T>[] {
    return this.events.filter((e): e is RecordedEvent<T> => e.type === type);
  }
}
