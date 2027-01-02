import { useRef, useState, type ChangeEvent } from 'react';
import { CloudUpload, Download, ShieldCheck, Upload, X } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient } from '@/data/repositories/ascendClient';
import { Button } from '@/components/ui/button';
import {
  dismissLocalAdoptionBanner,
  markLocalDataAdoptedInCloud,
  prepareLocalBundleForCloudAdoption,
  type LocalBrowserDataSummary,
} from './localAdoption';

interface LocalAdoptionPanelProps {
  localSummary: LocalBrowserDataSummary | null;
  onAdopted?: () => void;
  onDismissed?: () => void;
  allowDismiss?: boolean;
}

export function LocalAdoptionPanel({
  localSummary,
  onAdopted,
  onDismissed,
  allowDismiss = true,
}: LocalAdoptionPanelProps) {
  const [adopting, setAdopting] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAdoptBrowserData = async () => {
    setErrorMessage(null);
    setAdopting(true);
    try {
      const bundle = localSummary?.bundle ?? (await prepareLocalBundleForCloudAdoption());
      if (!bundle) {
        toast.info('No local V1 records found in this browser.');
        return;
      }

      const res = await ascendClient.adoptLocalBundle(bundle, 'local-browser-v1');
      markLocalDataAdoptedInCloud();
      toast.success(
        `Adopted local progress into Cloud (${res.addedRecords} records synced, ${res.totalXpAfterAdoption} Total XP preserved).`
      );
      onAdopted?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to adopt local V1 data.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setAdopting(false);
    }
  };

  const handleDownloadSafetyBackup = async () => {
    try {
      const bundle = localSummary?.bundle ?? (await prepareLocalBundleForCloudAdoption());
      if (!bundle) {
        toast.info('No local IndexedDB records available to export.');
        return;
      }
      ascendClient.downloadJsonBackup(
        `ascend-v1-safety-backup-${new Date().toISOString().slice(0, 10)}.json`,
        bundle
      );
      toast.success('Local V1 safety backup downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to export local backup.');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setUploadingFile(true);
    try {
      const raw = await file.text();
      const parsed = ascendClient.parseImportJson(raw);
      if (!parsed.ok || !parsed.bundle) {
        const msg = parsed.error ?? 'Selected JSON file is not a valid ASCEND V1 backup.';
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }

      const res = await ascendClient.adoptLocalBundle(parsed.bundle, `uploaded:${file.name}`);
      markLocalDataAdoptedInCloud();
      toast.success(
        `Imported "${file.name}" into Cloud (${res.addedRecords} records added, ${res.totalXpAfterAdoption} Total XP).`
      );
      onAdopted?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload V1 backup into Cloud.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDismiss = () => {
    dismissLocalAdoptionBanner();
    onDismissed?.();
  };

  const hasBrowserRecords = Boolean(localSummary?.hasLocalData);

  return (
    <section
      aria-labelledby="local-adoption-heading"
      className="ascend-panel-elevated p-4 sm:p-5 space-y-3 border border-[var(--border-strong)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="h-5 w-5 text-[var(--accent-primary)] mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2
              id="local-adoption-heading"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              {hasBrowserRecords
                ? 'Local ASCEND V1 Data Found on This Device'
                : 'Migrate Existing ASCEND V1 Backup to Cloud'}
            </h2>
            {hasBrowserRecords && localSummary ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Found{' '}
                <span className="font-mono-tabular">
                  {localSummary.habitsCount} {localSummary.habitsCount === 1 ? 'habit' : 'habits'}
                </span>
                ,{' '}
                <span className="font-mono-tabular">
                  {localSummary.questsCount} {localSummary.questsCount === 1 ? 'quest' : 'quests'}
                </span>
                ,{' '}
                <span className="font-mono-tabular">
                  {localSummary.xpTransactionsCount} XP ledger entries
                </span>
                {localSummary.earliestDate ? ` (starting ${localSummary.earliestDate})` : ''}. Local
                storage stays intact and untouched as an extra safety copy.
              </p>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                Have an exported <code className="font-mono-tabular">ascend-v1-backup-*.json</code>{' '}
                file from another browser or V1 session? Import it safely into your Cloud database
                without losing timestamps, streaks, or XP ledger history.
              </p>
            )}
          </div>
        </div>

        {allowDismiss && hasBrowserRecords && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Dismiss local data adoption banner"
            onClick={handleDismiss}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-md border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]"
        >
          {errorMessage}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {hasBrowserRecords && (
          <>
            <Button
              size="sm"
              disabled={adopting || uploadingFile}
              onClick={() => void handleAdoptBrowserData()}
            >
              <CloudUpload className="h-4 w-4" aria-hidden="true" />
              {adopting ? 'Syncing to Cloud...' : 'Adopt Local Data into Cloud'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={adopting || uploadingFile}
              onClick={() => void handleDownloadSafetyBackup()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Safety Backup
            </Button>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleFileChange(e)}
          className="visually-hidden"
          aria-label="Select exported V1 backup JSON file"
        />
        <Button
          variant={hasBrowserRecords ? 'outline' : 'secondary'}
          size="sm"
          disabled={adopting || uploadingFile}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {uploadingFile ? 'Uploading Backup...' : 'Upload Exported V1 Backup JSON'}
        </Button>
      </div>
    </section>
  );
}
