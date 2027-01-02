import { useEffect, useState, type ChangeEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  AlertTriangle,
  Archive,
  Check,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type { z } from 'zod';

import {
  ascendClient,
  getAscendTransportMode,
  type AscendSnapshot,
} from '@/data/repositories/ascendClient';
import { LocalAdoptionPanel } from '@/features/migration/LocalAdoptionPanel';
import { ThemeStudioControl } from '@/features/theme/ThemeStudioDialog';
import {
  inspectLocalBrowserData,
  type LocalBrowserDataSummary,
} from '@/features/migration/localAdoption';
import { invalidateCloudSnapshot } from '@/lib/queryClient';
import type { LegacyStorageInspection } from '@/data/db/migrations/legacyKhataMigration';
import type { ImportMode, ParsedImportResult } from '@/data/import/importService';
import { getSupportedTimezones } from '@/domain/dates/ascendDates';
import { AVATAR_ACCENT_PRESETS, FOCUS_DOMAIN_PRESETS } from '@/domain/rules/expandedRules';
import type {
  AccountabilityMode,
  ActivityManagementMode,
  CategoryRecord,
  WeeklyReviewMode,
} from '@/domain/types';
import { RemindersSection } from './RemindersSection';
import { CategoryFormSchema, SettingsFormSchema } from '@/domain/validation/schemas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/form-controls';
import { Switch } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';

type SettingsFormValues = z.infer<typeof SettingsFormSchema>;
type CategoryFormValues = z.infer<typeof CategoryFormSchema>;

interface SettingsPageProps {
  snapshot: AscendSnapshot;
}

export function SettingsPage({ snapshot }: SettingsPageProps) {
  const isCloudMode = getAscendTransportMode() === 'cloud';
  const timezones = getSupportedTimezones();
  const [legacyInfo, setLegacyInfo] = useState<LegacyStorageInspection | null>(null);
  const [localSummary, setLocalSummary] = useState<LocalBrowserDataSummary | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  const [activityMode, setActivityMode] = useState<ActivityManagementMode>(
    snapshot.profile?.activityManagementMode ?? 'manual'
  );
  const [accountabilityMode, setAccountabilityMode] = useState<AccountabilityMode>(
    snapshot.profile?.accountabilityMode ?? 'balanced'
  );
  const [weeklyReviewMode, setWeeklyReviewMode] = useState<WeeklyReviewMode>(
    snapshot.profile?.weeklyReviewMode ?? 'both'
  );
  const [avatarAccent, setAvatarAccent] = useState<string>(
    snapshot.profile?.avatarAccent ?? '#38bdf8'
  );
  const [focusDomains, setFocusDomains] = useState<string[]>(snapshot.profile?.focusDomains ?? []);

  // Import state
  const [importPreview, setImportPreview] = useState<ParsedImportResult | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [importing, setImporting] = useState(false);

  // Category edit state
  const [editingCat, setEditingCat] = useState<CategoryRecord | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const {
    register,
    watch,
    setValue,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(SettingsFormSchema),
    defaultValues: {
      displayName: snapshot.profile?.displayName ?? '',
      timezone: snapshot.settings.timezone,
      dayBoundaryTime: snapshot.settings.dayBoundaryTime,
      qualifyingDayRule: snapshot.settings.qualifyingDayRule,
      qualifyingMinXp: snapshot.settings.qualifyingMinXp,
      theme: snapshot.settings.theme,
      soundEnabled: snapshot.settings.soundEnabled,
    },
  });

  const {
    register: registerCat,
    reset: resetCatForm,
    handleSubmit: handleCatSubmit,
    formState: { errors: catErrors, isSubmitting: catSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(CategoryFormSchema),
    defaultValues: {
      name: '',
      color: '#38bdf8',
    },
  });

  useEffect(() => {
    reset({
      displayName: snapshot.profile?.displayName ?? '',
      timezone: snapshot.settings.timezone,
      dayBoundaryTime: snapshot.settings.dayBoundaryTime,
      qualifyingDayRule: snapshot.settings.qualifyingDayRule,
      qualifyingMinXp: snapshot.settings.qualifyingMinXp,
      theme: snapshot.settings.theme,
      soundEnabled: snapshot.settings.soundEnabled,
    });
    setActivityMode(snapshot.profile?.activityManagementMode ?? 'manual');
    setAccountabilityMode(snapshot.profile?.accountabilityMode ?? 'balanced');
    setWeeklyReviewMode(snapshot.profile?.weeklyReviewMode ?? 'both');
    setAvatarAccent(snapshot.profile?.avatarAccent ?? '#38bdf8');
    setFocusDomains(snapshot.profile?.focusDomains ?? []);
  }, [snapshot.profile, snapshot.settings, reset]);

  useEffect(() => {
    void ascendClient.inspectLegacyStorage().then(setLegacyInfo);
    if (isCloudMode) {
      void inspectLocalBrowserData().then(setLocalSummary);
    }
  }, [snapshot.migrationArchives.length, isCloudMode]);

  const watchedTimezone = watch('timezone');
  const watchedBoundary = watch('dayBoundaryTime');
  const watchedRule = watch('qualifyingDayRule');
  const watchedSound = watch('soundEnabled');

  const boundaryOrTzEdited =
    watchedTimezone !== snapshot.settings.timezone ||
    watchedBoundary !== snapshot.settings.dayBoundaryTime;

  const onSaveSettings = async (values: SettingsFormValues) => {
    try {
      const outcome = await ascendClient.updateSettings({
        ...values,
        avatarAccent,
        activityManagementMode: activityMode,
        accountabilityMode,
        weeklyReviewMode,
        focusDomains,
      });
      if (outcome.boundaryOrTimezoneChanged) {
        toast.info(
          'Settings updated. Future records will use the new timezone/boundary; historical day keys were preserved.'
        );
      } else {
        toast.success('Settings saved.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  };

  const onAddCategory = async (values: CategoryFormValues) => {
    try {
      await ascendClient.createCategory(values);
      resetCatForm({ name: '', color: '#38bdf8' });
      toast.success(`Category "${values.name}" created.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create category.');
    }
  };

  const handleRenameCategory = async () => {
    if (!editingCat || !renameValue.trim()) return;
    try {
      await ascendClient.updateCategory(editingCat.id, { name: renameValue });
      toast.success(`Category renamed to "${renameValue.trim()}".`);
      setEditingCat(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to rename category.');
    }
  };

  const handleExportJson = async () => {
    try {
      const { bundle, filename } = await ascendClient.exportDatabaseJson();
      ascendClient.downloadJsonBackup(filename, bundle);
      toast.success(`Exported backup (${filename}).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to export backup.');
    }
  };

  const handleImportFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const result = ascendClient.parseImportJson(text);
    setImportPreview(result);
    e.target.value = '';
  };

  const handleConfirmImport = async () => {
    if (!importPreview?.ok || !importPreview.bundle) return;
    setImporting(true);
    try {
      const res = await ascendClient.applyImport(importPreview.bundle, importMode);
      toast.success(
        `Import complete (${res.addedRecords} records written, ${res.skippedExisting} existing preserved).`
      );
      setImportPreview(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleMigrateLegacyNow = async () => {
    try {
      const res = await ascendClient.migrateLegacyStorage(snapshot.settings.timezone);
      if (res.status === 'migrated') {
        toast.success(
          `Migrated ${res.migratedCompletions} completions across ${res.migratedDailyRecords} legacy days.`
        );
      } else if (res.status === 'already_migrated') {
        toast.info('Legacy KHATA v1 data has already been migrated.');
      } else {
        toast.info('No valid legacy records found to migrate.');
      }
      const updated = await ascendClient.inspectLegacyStorage();
      setLegacyInfo(updated);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Legacy migration failed.');
    }
  };

  const handleResetAll = async () => {
    await ascendClient.resetAllData();
    toast.success('All ASCEND local database records cleared.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
          Settings &amp; Data
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Profile, timezone, ASCEND day boundary, categories, export/import, and local data
          controls.
        </p>
      </div>

      {/* General Settings */}
      <section className="ascend-panel p-5 space-y-4" aria-labelledby="settings-general-heading">
        <h2
          id="settings-general-heading"
          className="text-base font-semibold text-[var(--text-primary)]"
        >
          Profile, Boundary &amp; Rules
        </h2>

        <form onSubmit={handleSubmit(onSaveSettings)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="set-display-name">Display Name</Label>
              <Input id="set-display-name" {...register('displayName')} />
              {errors.displayName && (
                <p className="text-xs text-[var(--status-danger)]">{errors.displayName.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-theme">Mode &amp; Theme Studio</Label>
              <div className="flex items-center gap-2">
                <Select id="set-theme" {...register('theme')}>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                  <option value="system">System</option>
                </Select>
                <ThemeStudioControl snapshot={snapshot} compact />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-timezone">IANA Timezone</Label>
              <Select id="set-timezone" {...register('timezone')}>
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
              <Label htmlFor="set-boundary">ASCEND Day Boundary (Local Time)</Label>
              <Input id="set-boundary" type="time" {...register('dayBoundaryTime')} />
              {errors.dayBoundaryTime && (
                <p className="text-xs text-[var(--status-danger)]">
                  {errors.dayBoundaryTime.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-qualifying-rule">Overall Qualifying-Day Rule</Label>
              <Select id="set-qualifying-rule" {...register('qualifyingDayRule')}>
                <option value="at_least_one_completion">
                  At least 1 completed habit or quest (Default)
                </option>
                <option value="at_least_two_completions">
                  At least 2 completed habits or quests
                </option>
                <option value="minimum_xp">Minimum daily XP threshold</option>
              </Select>
            </div>

            {watchedRule === 'minimum_xp' && (
              <div className="space-y-1.5">
                <Label htmlFor="set-min-xp">Minimum Daily XP</Label>
                <Input
                  id="set-min-xp"
                  type="number"
                  min={1}
                  max={500}
                  {...register('qualifyingMinXp')}
                />
                {errors.qualifyingMinXp && (
                  <p className="text-xs text-[var(--status-danger)]">
                    {errors.qualifyingMinXp.message}
                  </p>
                )}
              </div>
            )}
          </div>

          {boundaryOrTzEdited && (
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-md border border-[var(--status-warn)] bg-[var(--status-warn-bg)] p-3 text-xs text-[var(--text-primary)]"
            >
              <AlertTriangle
                className="h-4 w-4 text-[var(--status-warn)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Changing your timezone or day boundary affects <strong>future</strong> activity
                records only. Historical day keys and past streaks remain untouched.
              </span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 pt-2 border-t border-[var(--border-subtle)]">
            <div className="space-y-1.5">
              <Label htmlFor="set-activity-mode">Activity Management Mode</Label>
              <Select
                id="set-activity-mode"
                value={activityMode}
                onChange={(e) => setActivityMode(e.target.value as ActivityManagementMode)}
              >
                <option value="manual">Manual — full direct control</option>
                <option value="hybrid">Hybrid — curated starter suggestions</option>
                <option value="automatic">Automatic — template proposals for approval</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-accountability-mode">Accountability Tone</Label>
              <Select
                id="set-accountability-mode"
                value={accountabilityMode}
                onChange={(e) => setAccountabilityMode(e.target.value as AccountabilityMode)}
              >
                <option value="gentle">Gentle — recovery focus</option>
                <option value="balanced">Balanced — clear context</option>
                <option value="strict">Strict — direct feedback (never penalizes XP)</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-weekly-review-mode">Weekly Review Mode</Label>
              <Select
                id="set-weekly-review-mode"
                value={weeklyReviewMode}
                onChange={(e) => setWeeklyReviewMode(e.target.value as WeeklyReviewMode)}
              >
                <option value="both">Insights + Reflection</option>
                <option value="automatic">Automatic Insights Only</option>
                <option value="manual">Manual Reflection Only</option>
              </Select>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <Label>Profile Accent &amp; Focus Domains</Label>
            <div className="flex flex-wrap items-center gap-2">
              {AVATAR_ACCENT_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={avatarAccent === preset.value}
                  onClick={() => setAvatarAccent(preset.value)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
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
            <div className="flex flex-wrap gap-2 pt-1">
              {FOCUS_DOMAIN_PRESETS.map((domain) => {
                const selected = focusDomains.includes(domain);
                return (
                  <button
                    key={domain}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setFocusDomains((prev) =>
                        prev.includes(domain) ? prev.filter((d) => d !== domain) : [...prev, domain]
                      )
                    }
                    className={`rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-3">
              <Switch
                id="set-sound"
                checked={watchedSound}
                onCheckedChange={(checked) => setValue('soundEnabled', checked)}
              />
              <Label htmlFor="set-sound" className="cursor-pointer">
                Subtle Sound Effects ({watchedSound ? 'On' : 'Off'})
              </Label>
            </div>

            <Button type="submit" disabled={isSubmitting}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </form>
      </section>

      {/* Categories Management */}
      <section className="ascend-panel p-5 space-y-4" aria-labelledby="settings-cats-heading">
        <div>
          <h2
            id="settings-cats-heading"
            className="text-base font-semibold text-[var(--text-primary)]"
          >
            Categories &amp; Life Domains
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Renaming or archiving a category never breaks historical references.
          </p>
        </div>

        <form onSubmit={handleCatSubmit(onAddCategory)} className="flex flex-wrap items-end gap-3">
          <div className="space-y-1 flex-1 min-w-[180px]">
            <Label htmlFor="new-cat-name">New Category Name</Label>
            <Input id="new-cat-name" placeholder="e.g. Craft" {...registerCat('name')} />
            {catErrors.name && (
              <p className="text-xs text-[var(--status-danger)]">{catErrors.name.message}</p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="new-cat-color">Accent</Label>
            <Input id="new-cat-color" type="color" className="w-16 p-1" {...registerCat('color')} />
          </div>
          <Button type="submit" size="sm" disabled={catSubmitting}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Category
          </Button>
        </form>

        <ul className="divide-y divide-[var(--border-subtle)]">
          {snapshot.categories.map((cat) => (
            <li
              key={cat.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="h-3 w-3 rounded-full border border-[var(--border-subtle)]"
                  style={{ backgroundColor: cat.color }}
                  aria-hidden="true"
                />
                {editingCat?.id === cat.id ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      aria-label="New category name"
                      className="min-h-8 h-8 w-44 text-xs"
                    />
                    <Button size="sm" onClick={() => void handleRenameCategory()}>
                      Save
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditingCat(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <span className="font-medium text-[var(--text-primary)]">{cat.name}</span>
                )}
                {cat.status === 'archived' && <Badge>Archived</Badge>}
              </div>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Rename ${cat.name}`}
                  onClick={() => {
                    setEditingCat(cat);
                    setRenameValue(cat.name);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Rename
                </Button>
                {cat.status === 'active' ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Archive ${cat.name}`}
                    onClick={() => void ascendClient.updateCategory(cat.id, { status: 'archived' })}
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Restore ${cat.name}`}
                    onClick={() => void ascendClient.updateCategory(cat.id, { status: 'active' })}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Restore
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Export / Import */}
      <section className="ascend-panel p-5 space-y-4" aria-labelledby="settings-backup-heading">
        <div>
          <h2
            id="settings-backup-heading"
            className="text-base font-semibold text-[var(--text-primary)]"
          >
            Export &amp; Import Backup (JSON)
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Versioned JSON backups preserve IDs, timestamps, XP ledger, and activity events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => void handleExportJson()}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export Full Backup
          </Button>

          <label className="inline-flex items-center gap-2 rounded-md border border-[var(--border-strong)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] cursor-pointer min-h-10">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Import JSON Backup</span>
            <input
              type="file"
              accept="application/json"
              onChange={(e) => void handleImportFileSelect(e)}
              className="visually-hidden"
            />
          </label>
        </div>

        {importPreview && !importPreview.ok && (
          <div
            role="alert"
            className="rounded-md border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-3 text-xs text-[var(--status-danger)]"
          >
            {importPreview.error}
          </div>
        )}
      </section>

      {/* Reminders & Notifications */}
      <RemindersSection snapshot={snapshot} />

      {/* Cloud Adoption & Local V1 Import */}
      {isCloudMode && (
        <LocalAdoptionPanel
          localSummary={localSummary}
          allowDismiss={false}
          onAdopted={() => {
            void inspectLocalBrowserData().then(setLocalSummary);
            void invalidateCloudSnapshot();
          }}
        />
      )}

      {/* Legacy KHATA Inspector */}
      {legacyInfo?.found && (
        <section className="ascend-panel p-5 space-y-3" aria-labelledby="settings-legacy-heading">
          <h2
            id="settings-legacy-heading"
            className="text-base font-semibold text-[var(--text-primary)]"
          >
            Legacy KHATA v1 Storage (`ascend_khata_v1`)
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {legacyInfo.valid
              ? `Detected ${legacyInfo.totalDays} entries (${legacyInfo.filledDays} with logged inputs). Status: ${
                  legacyInfo.alreadyMigrated
                    ? 'Migrated & Archived in IndexedDB'
                    : 'Pending migration'
                }.`
              : legacyInfo.error}
          </p>
          <div className="flex flex-wrap gap-2">
            {legacyInfo.rawPayload && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  try {
                    ascendClient.downloadJsonBackup(
                      'ascend-legacy-khata-v1.json',
                      JSON.parse(legacyInfo.rawPayload!)
                    );
                    toast.success('Legacy backup downloaded.');
                  } catch {
                    toast.error('Legacy JSON is malformed.');
                  }
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download Legacy JSON
              </Button>
            )}
            {legacyInfo.valid && !legacyInfo.alreadyMigrated && (
              <Button size="sm" onClick={() => void handleMigrateLegacyNow()}>
                Migrate Legacy Data Now
              </Button>
            )}
          </div>
        </section>
      )}

      {/* Danger Zone */}
      {!isCloudMode && (
        <section
          className="ascend-panel p-5 space-y-3 border-[var(--status-danger)]"
          aria-labelledby="settings-reset-heading"
        >
          <h2
            id="settings-reset-heading"
            className="text-base font-semibold text-[var(--status-danger)]"
          >
            Reset Local Application Data
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Permanently deletes your local IndexedDB profile, habits, quests, XP ledger, reviews,
            and history. This cannot be undone unless you exported a backup first.
          </p>
          <Button variant="danger" size="sm" onClick={() => setResetDialogOpen(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Reset All Local Data
          </Button>
        </section>
      )}

      {/* Import Preview Modal */}
      <Dialog
        open={Boolean(importPreview?.ok)}
        onOpenChange={(open) => {
          if (!open) setImportPreview(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Validate &amp; Preview Backup Import</DialogTitle>
            <DialogDescription>
              Review the validated record counts before modifying your local database.
            </DialogDescription>
          </DialogHeader>

          {importPreview?.counts && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                <div className="ascend-panel-elevated p-2">
                  Habits: {importPreview.counts.habits} ({importPreview.counts.habitCompletions}{' '}
                  logs)
                </div>
                <div className="ascend-panel-elevated p-2">
                  Quests: {importPreview.counts.quests} ({importPreview.counts.questCompletions}{' '}
                  logs)
                </div>
                <div className="ascend-panel-elevated p-2">
                  Quest Groups: {importPreview.counts.questGroups}
                </div>
                <div className="ascend-panel-elevated p-2">
                  XP Ledger: {importPreview.counts.xpTransactions}
                </div>
                <div className="ascend-panel-elevated p-2">
                  Daily Records: {importPreview.counts.dailyRecords}
                </div>
                <div className="ascend-panel-elevated p-2">
                  Events: {importPreview.counts.activityEvents}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="import-mode-select">Import Mode</Label>
                <Select
                  id="import-mode-select"
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as ImportMode)}
                >
                  <option value="merge">
                    Safe Merge — add missing IDs only (never overwrites current data)
                  </option>
                  {!isCloudMode && (
                    <option value="replace">
                      Replace Local Database — clear current data and restore backup
                    </option>
                  )}
                </Select>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="secondary" onClick={() => setImportPreview(null)}>
              Cancel
            </Button>
            <Button
              variant={importMode === 'replace' ? 'danger' : 'primary'}
              disabled={importing}
              onClick={() => void handleConfirmImport()}
            >
              {importing
                ? 'Importing...'
                : importMode === 'replace'
                  ? 'Replace & Restore'
                  : 'Merge Backup'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={resetDialogOpen}
        onOpenChange={setResetDialogOpen}
        title="Reset All Local Data"
        description="This will erase every habit, quest, completion, XP transaction, daily review, and profile stored in IndexedDB. Export a backup first if you want to keep your history."
        confirmLabel="Erase Everything"
        destructive
        requireTypedPhrase="RESET ASCEND"
        onConfirm={handleResetAll}
      />
    </div>
  );
}
