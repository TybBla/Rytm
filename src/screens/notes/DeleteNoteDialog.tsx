import { useTranslation } from 'react-i18next';
import { pluralKey } from '@/app/format';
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
import type { Lang } from '@/i18n';

/** Potwierdzenie usunięcia (Ruling 8): przy backlinkach mówi, ile linków się wyszarzy. */
export function DeleteNoteDialog({
  open,
  onOpenChange,
  backlinkCount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  backlinkCount: number;
  onConfirm: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'pl';
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('notes.editor.deleteTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {backlinkCount > 0
              ? t(`notes.editor.deleteBodyLinked.${pluralKey(lang, backlinkCount)}`, {
                  n: backlinkCount,
                })
              : t('notes.editor.deleteBody')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('notes.editor.cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {t('notes.editor.deleteConfirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
