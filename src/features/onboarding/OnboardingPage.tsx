import { useEffect, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { AlertTriangle, Download, ShieldCheck, Sparkles } from 'lucide-react';
import type { z } from 'zod';

import { ascendClient } from '@/data/repositories/ascendClient';
import type { LegacyStorageInspection } from '@/data/db/migrations/legacyKhataMigration';
import { getSupportedTimezones } from '@/domain/dates/ascendDates';
import {
  ATTRIBUTE_DEFINITIONS,
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_TIMEZONE,
} from '@/domain/progression/progressionConfig';
import { AVATAR_ACCENT_PRESETS, FOCUS_DOMAIN_PRESETS } from '@/domain/rules/expandedRules';
import type { AccountabilityMode, ActivityManagementMode, WeeklyReviewMode } from '@/domain/types';
import { OnboardingFormSchema } from '@/domain/validation/schemas';
import { Button } from '@/components/ui/button';
import { CheckboxLikeToggle } from '@/features/onboarding/CheckboxLikeToggle';
import { ThemeStudioControl } from '@/features/theme/ThemeStudioDialog';
import { Input, Label, Select } from '@/components/ui/form-controls';
import { Progress } from '@/components/ui/primitives';

type OnboardingFormValues = z.infer<typeof OnboardingFormSchema>;

const GUIDED_STEP_TITLES = [
  'Welcome',
  'Identity',
  'Focus Domains',
  'Character Attributes',
  'Activity Mode',
  'Accountability',
  'Weekly Review',
  'Time & Boundary',
  'Reminders',
  'Ready',
] as const;

interface OnboardingPageProps {
  cloudMode?: boolean;
  localAdoptionSlot?: ReactNode;
}

export function OnboardingPage({ cloudMode = false, localAdoptionSlot }: OnboardingPageProps) {
  const [legacyInfo, setLegacyInfo] = useState<LegacyStorageInspection | null>(null);
  const [importLegacy, setImportLegacy] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Expanded Cloud personalisation state (all skippable & editable later in Settings)
  const [stepIndex, setStepIndex] = useState(0);
  const [avatarAccent, setAvatarAccent] = useState('#38bdf8');
  const [focusDomains, setFocusDomains] = useState<string[]>([]);
  const [activityMode, setActivityMode] = useState<ActivityManagementMode>('manual');
  const [accountabilityMode, setAccountabilityMode] = useState<AccountabilityMode>('balanced');
  const [weeklyReviewMode, setWeeklyReviewMode] = useState<WeeklyReviewMode>('both');
  const [enableStarterHabit, setEnableStarterHabit] = useState(false);
  const [enableDailyReminder, setEnableDailyReminder] = useState(false);
  const [reminderTime, setReminderTime] = useState('20:30');

  const timezones = getSupportedTimezones();

  const {
    register,
    watch,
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

  const finishOnboarding = async (values: OnboardingFormValues) => {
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
        avatarAccent,
        timezone: values.timezone,
        dayBoundaryTime: values.dayBoundaryTime,
        theme: values.theme,
        preservedJourneyStartDate: preservedStartDate,
        activityManagementMode: activityMode,
        accountabilityMode,
        weeklyReviewMode,
        focusDomains,
      });

      if (cloudMode && enableStarterHabit) {
        const today = new Date().toISOString().slice(0, 10);
        await ascendClient.createHabit({
          name: 'Daily Focus & Check-in',
          description: 'Starter daily anchor habit created during setup',
          categoryId: 'cat-routine',
          trackingType: 'binary',
          targetValue: 1,
          targetUnit: 'check-in',
          frequencyConfig: { type: 'daily' },
          difficulty: 'normal',
          primaryAttributeCode: 'DIS',
          startDate: today,
        });
      }

      if (cloudMode && enableDailyReminder) {
        await ascendClient.createReminder({
          entityType: 'daily_review',
          title: 'Daily ASCEND Check-in & Review',
          enabled: true,
          time: reminderTime,
          timezone: values.timezone,
        });
      }

      if (shouldMigrate && !cloudMode) {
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

  const progressPct = Math.round(((stepIndex + 1) / GUIDED_STEP_TITLES.length) * 100);
  const currentValues = watch();

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-4 py-10">
      <div className="ascend-panel p-6 sm:p-8 space-y-6">
        <header className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
              <h1 className="font-display text-3xl font-bold tracking-wide text-[var(--text-primary)]">
                Initialize ASCEND
              </h1>
            </div>
            <ThemeStudioControl compact />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {cloudMode
              ? 'Configure your private ASCEND Cloud profile or adopt an existing local V1 progression backup below.'
              : 'Configure your local progression profile. All data stays on this device in IndexedDB, with full JSON export and import whenever you need it.'}
          </p>
        </header>

        {localAdoptionSlot}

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

        {!cloudMode ? (
          <form onSubmit={handleSubmit(finishOnboarding)} className="space-y-4">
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
        ) : (
          <form onSubmit={handleSubmit(finishOnboarding)} className="space-y-5">
            <nav aria-label="Onboarding setup progress" className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span aria-current="step" className="font-semibold text-[var(--text-primary)]">
                  Step {stepIndex + 1} of {GUIDED_STEP_TITLES.length}:{' '}
                  {GUIDED_STEP_TITLES[stepIndex]}
                </span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit(finishOnboarding)}
                  className="text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  Skip Setup &amp; Start Now
                </button>
              </div>
              <Progress value={progressPct} aria-label="Onboarding completion progress" />
            </nav>

            {stepIndex === 0 && (
              <div className="space-y-2 text-sm text-[var(--text-secondary)]">
                <p>
                  ASCEND helps you organize habits, quests, skill mastery tracks, challenges, and
                  honest reflections inside one private cross-device workspace.
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Every preference here is optional and can be adjusted later in Settings.
                </p>
              </div>
            )}

            {stepIndex === 1 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-display-name">Display Name (optional)</Label>
                  <Input
                    id="onboard-display-name"
                    placeholder="e.g. Soham"
                    autoComplete="name"
                    {...register('displayName')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Avatar Accent</Label>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_ACCENT_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        aria-pressed={avatarAccent === preset.value}
                        onClick={() => setAvatarAccent(preset.value)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs cursor-pointer ${
                          avatarAccent === preset.value
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: preset.value }}
                          aria-hidden="true"
                        />
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {stepIndex === 2 && (
              <div className="space-y-2">
                <Label>Focus Domains (optional planning filters)</Label>
                <div className="flex flex-wrap gap-2">
                  {FOCUS_DOMAIN_PRESETS.map((domain) => {
                    const selected = focusDomains.includes(domain);
                    return (
                      <button
                        key={domain}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setFocusDomains((prev) =>
                            prev.includes(domain)
                              ? prev.filter((d) => d !== domain)
                              : [...prev, domain]
                          )
                        }
                        className={`rounded-md border px-3 py-1.5 text-xs cursor-pointer ${
                          selected
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {domain}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {stepIndex === 3 && (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  The 7 Character Attributes
                </h2>
                <ul className="grid gap-2 sm:grid-cols-2 text-xs">
                  {ATTRIBUTE_DEFINITIONS.map((attr) => (
                    <li
                      key={attr.code}
                      className="ascend-panel-elevated p-2.5 border border-[var(--border-subtle)]"
                    >
                      <span className="font-semibold text-[var(--accent-primary)]">
                        {attr.code}
                      </span>{' '}
                      · <span className="font-medium text-[var(--text-primary)]">{attr.name}</span>
                      <p className="text-[var(--text-muted)] mt-0.5">{attr.description}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {stepIndex === 4 && (
              <div className="space-y-1.5">
                <Label htmlFor="cloud-activity-mode">Activity Management Mode</Label>
                <Select
                  id="cloud-activity-mode"
                  value={activityMode}
                  onChange={(e) => setActivityMode(e.target.value as ActivityManagementMode)}
                >
                  <option value="manual">Manual — I create and adjust all commitments</option>
                  <option value="hybrid">Hybrid — Show starter templates for approval</option>
                  <option value="automatic">
                    Automatic — Propose rule-based routine templates
                  </option>
                </Select>
              </div>
            )}

            {stepIndex === 5 && (
              <div className="space-y-1.5">
                <Label htmlFor="cloud-accountability-mode">Accountability &amp; Streak Style</Label>
                <Select
                  id="cloud-accountability-mode"
                  value={accountabilityMode}
                  onChange={(e) => setAccountabilityMode(e.target.value as AccountabilityMode)}
                >
                  <option value="gentle">Gentle — emphasize recovery and steady wins</option>
                  <option value="balanced">
                    Balanced — clear streak &amp; commitment visibility
                  </option>
                  <option value="strict">Strict — direct feedback (never deducts XP)</option>
                </Select>
              </div>
            )}

            {stepIndex === 6 && (
              <div className="space-y-1.5">
                <Label htmlFor="cloud-weekly-mode">Weekly Character Review Mode</Label>
                <Select
                  id="cloud-weekly-mode"
                  value={weeklyReviewMode}
                  onChange={(e) => setWeeklyReviewMode(e.target.value as WeeklyReviewMode)}
                >
                  <option value="both">Both — Calculated Insights + Guided Reflection</option>
                  <option value="automatic">Automatic — Calculated Insights Only</option>
                  <option value="manual">Manual — Reflection Prompts Only</option>
                </Select>
              </div>
            )}

            {stepIndex === 7 && (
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
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-boundary">Day Boundary Time</Label>
                  <Input id="onboard-boundary" type="time" {...register('dayBoundaryTime')} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="onboard-theme">Interface Theme</Label>
                  <Select id="onboard-theme" {...register('theme')}>
                    <option value="dark">Dark (Default)</option>
                    <option value="light">Light</option>
                    <option value="system">Match System</option>
                  </Select>
                </div>
              </div>
            )}

            {stepIndex === 8 && (
              <div className="space-y-3">
                <CheckboxLikeToggle
                  id="cloud-onboard-rem"
                  checked={enableDailyReminder}
                  onChange={setEnableDailyReminder}
                  label="Create an opt-in Daily Check-in Reminder"
                />
                {enableDailyReminder && (
                  <div className="space-y-1">
                    <Label htmlFor="cloud-onboard-rem-time">Reminder Local Time</Label>
                    <Input
                      id="cloud-onboard-rem-time"
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}

            {stepIndex === 9 && (
              <div className="space-y-3">
                <CheckboxLikeToggle
                  id="cloud-onboard-starter-habit"
                  checked={enableStarterHabit}
                  onChange={setEnableStarterHabit}
                  label='Create a starter "Daily Focus & Check-in" habit (optional)'
                />
                <div className="ascend-panel-elevated p-3 text-xs text-[var(--text-secondary)] space-y-1">
                  <div>Profile: {currentValues.displayName || 'Hunter'}</div>
                  <div>
                    Timezone: {currentValues.timezone} (Day resets {currentValues.dayBoundaryTime})
                  </div>
                  <div>
                    Modes: {activityMode} · {accountabilityMode} · {weeklyReviewMode} review
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                disabled={stepIndex === 0}
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                Previous
              </Button>

              {stepIndex < GUIDED_STEP_TITLES.length - 1 ? (
                <Button
                  type="button"
                  onClick={() =>
                    setStepIndex((i) => Math.min(GUIDED_STEP_TITLES.length - 1, i + 1))
                  }
                >
                  Next
                </Button>
              ) : (
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Initializing...' : 'Start ASCEND Journey'}
                </Button>
              )}
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
