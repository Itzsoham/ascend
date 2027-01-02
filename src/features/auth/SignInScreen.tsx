import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react';

import { fetchApiHealth, type ApiHealthResponse } from '@/data/cloud/cloudApiClient';
import { authClient } from '@/lib/authClient';
import { ThemeStudioControl } from '@/features/theme/ThemeStudioDialog';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/form-controls';

interface SignInScreenProps {
  onSignedIn?: () => void;
}

export function SignInScreen({ onSignedIn }: SignInScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);

  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void fetchApiHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Enter both your owner email address and password.');
      emailInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });

      if (result.error) {
        const status = (result.error as { status?: number }).status;
        if (status && status >= 500) {
          setErrorMessage(
            `API server error (${status}). Check Vercel function logs and environment configuration.`
          );
          return;
        }
        setErrorMessage(
          result.error.message ||
            'Invalid email or password. Verify OWNER_EMAIL and OWNER_BOOTSTRAP_PASSWORD via npm run owner:seed.'
        );
        return;
      }

      onSignedIn?.();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to reach ASCEND API server. Verify the API server is running.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const dbNotConfigured = health?.database.configured === false;
  const dbError = health?.database.configured === true && !health.database.ok;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <section className="ascend-panel p-6 sm:p-8 space-y-6" aria-labelledby="signin-heading">
        <header className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
              <h1
                id="signin-heading"
                className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]"
              >
                Sign in to ASCEND
              </h1>
            </div>
            <ThemeStudioControl compact />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Private single-owner workspace synced to PostgreSQL. Public registration is disabled.
          </p>
        </header>

        {(dbNotConfigured || dbError) && (
          <div
            role="status"
            className="rounded-md border border-[var(--status-warn)] bg-[var(--status-warn-bg)] p-3.5 text-xs text-[var(--status-warn)] space-y-1"
          >
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {dbNotConfigured
                  ? 'PostgreSQL connection pending in .env'
                  : 'Unable to reach PostgreSQL database'}
              </span>
            </div>
            <p className="text-[var(--text-secondary)]">
              {dbNotConfigured
                ? 'Add DATABASE_URL, DIRECT_URL, OWNER_EMAIL, and OWNER_BOOTSTRAP_PASSWORD to .env, run db:migrate and owner:seed, then sign in here.'
                : 'Check your Neon DATABASE_URL and network connection before signing in.'}
            </p>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-md border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-3.5 text-xs text-[var(--status-danger)]"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate={false}>
          <div className="space-y-1.5">
            <Label htmlFor="signin-email">Owner Email</Label>
            <Input
              ref={emailInputRef}
              id="signin-email"
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="min-h-12"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="signin-password">Password</Label>
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPassword ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Show</span>
                  </>
                )}
              </button>
            </div>
            <Input
              id="signin-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              minLength={8}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="min-h-12"
            />
            <p className="text-xs text-[var(--text-muted)]">
              First-time setup or password recovery runs via{' '}
              <code className="font-mono-tabular">npm run owner:seed</code> /{' '}
              <code className="font-mono-tabular">owner:reset-password</code>.
            </p>
          </div>

          <Button type="submit" size="lg" className="w-full min-h-12" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </section>
    </main>
  );
}
