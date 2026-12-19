import { useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useDb } from '@/app/hooks';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { Button } from '@/components/ui/button';
import { exportBackup, importBackup, type ImportError } from '@/data/backup';
import { seedDefaults } from '@/data/repositories';
import type { Settings } from '@/data/schemas';
import { toDayKey } from '@/domain/day';
import { cn } from '@/lib/utils';
import { Section } from './Section';

/** Kopia ma kilka–kilkaset KB; większy plik to nie kopia Rytmu. */
const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DataSection({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const db = useDb();
  const [pending, setPending] = useState<File | undefined>(undefined);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Jedna operacja na danych naraz. */
  const guarded = async (op: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await op();
    } finally {
      setBusy(false);
    }
  };

  const errorText: Record<ImportError, string> = {
    'invalid-format': t('settings.data.importInvalid'),
    'newer-schema': t('settings.data.importNewer'),
    'not-rytm': t('settings.data.importNotRytm'),
  };

  const onExport = async (): Promise<void> => {
    try {
      const now = Date.now();
      const backup = await exportBackup(db, now);
      downloadJson(`rytm-kopia-${toDayKey(now, settings.timeZone)}.json`, backup);
      toast.success(t('settings.data.exportDone'));
    } catch {
      toast.error(t('settings.data.exportFailed'));
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    // Reset: ten sam plik można wybrać ponownie.
    e.target.value = '';
    if (file !== undefined) setPending(file);
  };

  const runImport = async (file: File): Promise<void> => {
    if (file.size > MAX_IMPORT_BYTES) {
      toast.error(errorText['invalid-format']);
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      toast.error(errorText['invalid-format']);
      return;
    }
    try {
      const result = await importBackup(db, parsed);
      if (result.ok) toast.success(t('settings.data.importDone'));
      else toast.error(errorText[result.error]);
    } catch {
      toast.error(t('settings.data.importFailed'));
    }
  };

  const runDelete = async (): Promise<void> => {
    try {
      // Czyszczenie i seed w jednej transakcji: zamknięta karta nie zostawi pustej bazy.
      await db.transaction('rw', db.tables, async () => {
        for (const table of db.tables) await table.clear();
        await seedDefaults(db, Date.now(), settings.timeZone);
      });
      toast.success(t('settings.data.deleteDone'));
    } catch {
      toast.error(t('settings.data.deleteFailed'));
    }
  };

  return (
    <Section id="settings-data" title={t('settings.data.title')}>
      <p className="text-sm text-muted min-h-11 py-2.5">{t('settings.data.status')}</p>
      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            void guarded(onExport);
          }}
        >
          {t('settings.data.export')}
        </Button>
        <label
          className={cn(
            buttonVariants({ variant: 'outline' }),
            'focus-within:ring-ring/50 cursor-pointer focus-within:ring-[3px]',
            busy && 'pointer-events-none opacity-50',
          )}
        >
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label={t('settings.data.import')}
            disabled={busy}
            onChange={onPick}
          />
          <span aria-hidden>{t('settings.data.import')}</span>
        </label>
        <Button
          type="button"
          variant="destructive"
          disabled={busy}
          onClick={() => {
            setConfirmDelete(true);
          }}
        >
          {t('settings.data.delete')}
        </Button>
      </div>

      <AlertDialog
        open={pending !== undefined}
        onOpenChange={(open) => {
          if (!open) setPending(undefined);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.data.importTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('settings.data.importBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('settings.data.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pending !== undefined) void guarded(() => runImport(pending));
              }}
            >
              {t('settings.data.importConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.data.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('settings.data.deleteBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('settings.data.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void guarded(runDelete);
              }}
            >
              {t('settings.data.deleteConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
