import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { AlertTriangle, Download, ShieldCheck, Sparkles } from 'lucide-react';
import type { z } from 'zod';

import { ascendClient } from '@/data/repositories/ascendClient';
import type { LegacyStorageInspection } from '@/data/db/migrations/legacyKhataMigration';
import { getSupportedTimezones } from '@/domain/dates/ascendDates';
import {
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_TIMEZONE,
} from '@/domain/progression/progressionConfig';
import { OnboardingFormSchema } from '@/domain/validation/schemas';
import { Button } from '@/components/ui/button';
import { CheckboxLikeToggle } from '@/features/onboarding/CheckboxLikeToggle';
import { Input, Label, Select } from '@/components/ui/form-controls';

type OnboardingFormValues = z.infer<typeof OnboardingFormSchema>;

export function OnboardingPage() {
  const [legacyInfo, setLegacyInfo] = useState<LegacyStorageInspection | null>(null);
  const [importLegacy, setImportLegacy] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const timezones = getSupportedTimezones();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(OnboardingFormSchema),
    defaultValues: {
      displayName: '',
      timezone: DEFAULT_TIMEZONE,
      dayBoundaryTime: DEFAULT_DAY_BOUNDARY_TIME,
      theme: 'dark',
    },
  });

  useEffect(() => {
    let active = true;
    void ascendClient.inspectLegacyStorage().then((info) => {
      if (!active) return;
      setLegacyInfo(info);
      setImportLegacy(info.found && info.valid && info.hasMeaningfulData && !info.alreadyMigrated);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleDownloadLegacyBackup = () => {
    if (!legacyInfo?.rawPayload) return;
    try {
      const parsed = JSON.parse(legacyInfo.rawPayload);
      ascendClient.downloadJsonBackup('ascend-legacy-khata-v1-backup.json', parsed);
      toast.success('Legacy KHATA backup downloaded.');
    } catch {
      const blob = new Blob([legacyInfo.rawPayload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ascend-legacy-khata-v1-raw.txt';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast.success('Raw legacy backup downloaded.');
    }
  };

  const onSubmit = async (values: OnboardingFormValues) => {
    setSubmitting(true);
    try {
      const shouldMigrate =
        Boolean(legacyInfo?.found && legacyInfo.valid && !legacyInfo.alreadyMigrated) &&
        importLegacy;

      const preservedStartDate =
        shouldMigrate && legacyInfo?.earliestMeaningfulDate
          ? legacyInfo.earliestMeaningfulDate
          : null;

      await ascendClient.initializeJourney({
        displayName: values.displayName,
        timezone: values.timezone,
        dayBoundaryTime: values.dayBoundaryTime,
        theme: values.theme,
        preservedJourneyStartDate: preservedStartDate,
      });

      if (shouldMigrate) {
        const migration = await ascendClient.migrateLegacyStorage(values.timezone);
        if (migration.status === 'migrated') {
          toast.success(
            `Migrated ${migration.migratedCompletions} legacy entries across ${migration.migratedDailyRecords} days.`
          );
        }
      } else {
        toast.success('Your ASCEND journey has started.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to initialize ASCEND.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-4 py-10">
      <div className="ascend-panel p-6 sm:p-8 space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
            <h1 className="font-display text-3xl font-bold tracking-wide text-[var(--text-primary)]">
              Initialize ASCEND
            </h1>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Configure your local progression profile. All data stays on this device in IndexedDB,
            with full JSON export and import whenever you need it.
          </p>
        </header>

        {legacyInfo?.found && legacyInfo.valid && !legacyInfo.alreadyMigrated && (
          <section
            aria-label="Legacy data detected"
            className="ascend-panel-elevated p-4 space-y-3 border-[var(--border-strong)]"
          >
            <div className="flex items-start gap-3">
              <ShieldCheck
                className="h-5 w-5 text-[var(--accent-primary)] mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Existing KHATA v1 Data Detected
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Found {legacyInfo.totalDays} stored day entries ({legacyInfo.filledDays} with
                  recorded inputs, {legacyInfo.restDays} rest days) in{' '}
                  <code className="font-mono-tabular">ascend_khata_v1</code>.
                  {legacyInfo.earliestMeaningfulDate
                    ? ` Earliest logged date: ${legacyInfo.earliestMeaningfulDate}.`
                    : ' Only blank default entries were found.'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Date-only legacy entries retain their calendar date with clock time marked as
                  unknown. Your original localStorage data is kept safe and never overwritten.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <CheckboxLikeToggle
                id="toggle-migrate-legacy"
                checked={importLegacy}
                onChange={setImportLegacy}
                label="Migrate valid legacy entries and preserve journey start date"
              />
              <Button variant="secondary" size="sm" onClick={handleDownloadLegacyBackup}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Download Backup First
              </Button>
            </div>
          </section>
        )}

        {legacyInfo?.found && !legacyInfo.valid && (
          <section
            aria-label="Legacy data warning"
            className="ascend-panel-elevated p-4 space-y-2 border-[var(--status-warn)]"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="h-5 w-5 text-[var(--status-warn)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Legacy Storage Could Not Be Auto-Migrated
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {legacyInfo.error ?? 'Unexpected structure in ascend_khata_v1.'}
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={handleDownloadLegacyBackup}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Raw Legacy Data
            </Button>
          </section>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="onboard-display-name">Display Name (optional)</Label>
            <Input
              id="onboard-display-name"
              placeholder="e.g. Soham"
              autoComplete="name"
              {...register('displayName')}
            />
            {errors.displayName && (
              <p className="text-xs text-[var(--status-danger)]">{errors.displayName.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="onboard-timezone">IANA Timezone</Label>
              <Select id="onboard-timezone" {...register('timezone')}>
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </Select>
              {errors.timezone && (
                <p className="text-xs text-[var(--status-danger)]">{errors.timezone.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onboard-boundary">Day Boundary Time</Label>
              <Input
                id="onboard-boundary"
                type="time"
                aria-describedby="onboard-boundary-help"
                {...register('dayBoundaryTime')}
              />
              <p id="onboard-boundary-help" className="text-xs text-[var(--text-muted)]">
                With 04:00, activity at 02:00 belongs to the previous ASCEND day.
              </p>
              {errors.dayBoundaryTime && (
                <p className="text-xs text-[var(--status-danger)]">
                  {errors.dayBoundaryTime.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="onboard-theme">Interface Theme</Label>
            <Select id="onboard-theme" {...register('theme')}>
              <option value="dark">Dark (Default)</option>
              <option value="light">Light</option>
              <option value="system">Match System</option>
            </Select>
          </div>

          <div className="pt-2 flex justify-end">
            <Button type="submit" size="lg" disabled={submitting}>
              {submitting ? 'Initializing...' : 'Start ASCEND Journey'}
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
