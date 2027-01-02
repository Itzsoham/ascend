import type { MiddlewareHandler } from 'hono';
import { getServerEnv } from '../env';
import { getAuth } from './auth';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  emailVerified?: boolean;
}

export interface AuthenticatedSession {
  id: string;
  userId: string;
  expiresAt: Date | string;
}

export interface AuthSessionPayload {
  user: AuthenticatedUser;
  session: AuthenticatedSession;
}

export type SessionResolver = (headers: Headers) => Promise<AuthSessionPayload | null>;

export type AscendApiVariables = {
  authUser: AuthenticatedUser;
  authSession: AuthenticatedSession;
};

export function defaultSessionResolver(headers: Headers): Promise<AuthSessionPayload | null> {
  return getAuth().api.getSession({ headers }) as Promise<AuthSessionPayload | null>;
}

/**
 * Enforces an authenticated single-owner Better Auth session on protected routes.
 * Rejects unauthenticated requests with 401 and non-owner emails (when OWNER_EMAIL is set) with 403.
 */
export function createOwnerAuthMiddleware(
  resolveSession: SessionResolver = defaultSessionResolver
): MiddlewareHandler<{ Variables: AscendApiVariables }> {
  return async (c, next) => {
    const resolved = await resolveSession(c.req.raw.headers);
    if (!resolved || !resolved.user || !resolved.session) {
      return c.json(
        {
          error: 'Authentication required. Please sign in to access ASCEND Cloud.',
        },
        401
      );
    }

    const env = getServerEnv();
    if (env.ownerEmail && resolved.user.email.trim().toLowerCase() !== env.ownerEmail) {
      return c.json(
        {
          error: 'Forbidden. This private ASCEND instance belongs to the configured owner only.',
        },
        403
      );
    }

    c.set('authUser', resolved.user);
    c.set('authSession', resolved.session);
    await next();
  };
}
