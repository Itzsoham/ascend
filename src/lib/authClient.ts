import { createAuthClient } from 'better-auth/react';

function resolveClientOrigin(): string {
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
  ) {
    return window.location.origin;
  }
  return 'http://localhost:5174';
}

function makeClient() {
  return createAuthClient({
    baseURL: resolveClientOrigin(),
    basePath: '/api/auth',
    fetchOptions: {
      credentials: 'include',
      customFetchImpl: (input, init) => globalThis.fetch(input, init),
    },
  });
}

let activeClient = makeClient();

export const authClient = {
  useSession: () => activeClient.useSession(),
  getSession: () => activeClient.getSession(),
  signOut: () => activeClient.signOut(),
  signIn: {
    email: (params: { email: string; password: string }) => activeClient.signIn.email(params),
  },
};

export function resetAuthClientForTesting(): void {
  activeClient = makeClient();
}
