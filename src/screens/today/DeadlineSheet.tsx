import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useRepos } from '@/app/hooks';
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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { DayKeySchema, type Deadline } from '@/data/schemas';
import type { DayKey } from '@/domain/day';
import { categoryName } from './categoryName';

const TITLE_MAX = 200;
const NO_CATEGORY = 'none'; // Radix traktuje '' jako brak wartości
/** Chwila zapisu (wywoływana tylko w obsłudze zdarzeń). */
const wallNow = (): number => Date.now();

export interface DeadlineSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Bez terminu arkusz tworzy; z terminem edytuje. */
  deadline?: Deadline;
  defaultDay: DayKey;
}

/** Arkusz dolny dodawania i edycji terminu; zawartość montowana tylko przy otwarciu. */
export function DeadlineSheet({ open, onOpenChange, deadline, defaultDay }: DeadlineSheetProps) {
  const { t } = useTranslation();
  const titleRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        closeLabel={t('deadlineSheet.close')}
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          // bez `Dialog.Trigger` Radix nie wie, komu oddać fokus — zapamiętujemy otwierający element
          const a = document.activeElement;
          openerRef.current = a instanceof HTMLElement && a !== document.body ? a : null;
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          const opener = openerRef.current;
          openerRef.current = null;
          if (opener?.isConnected === true) opener.focus();
          else document.querySelector<HTMLElement>('[data-focus-fallback]')?.focus();
        }}
      >
        <DeadlineForm
          key={deadline?.id ?? 'new'}
          titleRef={titleRef}
          deadline={deadline}
          defaultDay={defaultDay}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

interface FormProps {
  titleRef: RefObject<HTMLInputElement | null>;
  deadline: Deadline | undefined;
  defaultDay: DayKey;
  onClose: () => void;
}

function DeadlineForm({ titleRef, deadline, defaultDay, onClose }: FormProps) {
  const { t } = useTranslation();
  const repos = useRepos();
  const categories = useLiveQuery(() => repos.categories.all(), [repos]) ?? [];
  const [title, setTitle] = useState(deadline?.title ?? '');
  const [day, setDay] = useState<DayKey>(deadline?.date ?? defaultDay);
  const [categoryId, setCategoryId] = useState<string | undefined>(deadline?.categoryId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const busy = useRef(false);

  const trimmed = title.trim();
  const canSave = trimmed.length > 0 && trimmed.length <= TITLE_MAX;
  const chip =
    'rounded-pill min-h-11 border border-control px-4 text-base font-medium data-[state=on]:border-field data-[state=on]:bg-field data-[state=on]:text-on-field';

  const save = async (): Promise<void> => {
    if (!canSave || busy.current) return;
    busy.current = true;
    try {
      if (deadline === undefined) {
        await repos.deadlines.create(
          { title: trimmed, date: day, ...(categoryId === undefined ? {} : { categoryId }) },
          wallNow(),
        );
      } else {
        await repos.deadlines.update(
          deadline.id,
          { title: trimmed, date: day, categoryId },
          wallNow(),
        );
      }
      toast(t('deadlineSheet.saved'));
      onClose();
      // blokada zostaje po sukcesie: arkusz się zamyka, drugi zapis byłby duplikatem
    } catch {
      busy.current = false;
      toast.error(t('deadlineSheet.saveError'));
    }
  };

  const remove = async (): Promise<void> => {
    if (deadline === undefined || busy.current) return;
    busy.current = true;
    try {
      await repos.deadlines.remove(deadline.id, wallNow());
      onClose();
    } catch {
      busy.current = false;
      toast.error(t('deadlineSheet.saveError'));
    }
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {deadline === undefined ? t('deadlineSheet.titleNew') : t('deadlineSheet.titleEdit')}
        </SheetTitle>
      </SheetHeader>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="dl-title">{t('deadlineSheet.title')}</Label>
          <Input
            id="dl-title"
            ref={titleRef}
            value={title}
            maxLength={TITLE_MAX}
            placeholder={t('deadlineSheet.titlePlaceholder')}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="dl-date">{t('deadlineSheet.date')}</Label>
          <Input
            id="dl-date"
            type="date"
            value={day}
            onChange={(e) => {
              const parsed = DayKeySchema.safeParse(e.target.value);
              if (parsed.success) setDay(parsed.data);
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label id="dl-cat">{t('deadlineSheet.category')}</Label>
          <ToggleGroup
            type="single"
            aria-labelledby="dl-cat"
            value={categoryId ?? NO_CATEGORY}
            onValueChange={(v) => {
              setCategoryId(v === '' || v === NO_CATEGORY ? undefined : v);
            }}
            className="flex-wrap gap-2"
          >
            <ToggleGroupItem value={NO_CATEGORY} className={chip}>
              {t('deadlineSheet.noCategory')}
            </ToggleGroupItem>
            {categories.map((c) => (
              <ToggleGroupItem key={c.id} value={c.id} className={chip}>
                {categoryName(c, t)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" disabled={!canSave}>
            {t('deadlineSheet.save')}
          </Button>
          {deadline !== undefined && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmDelete(true);
              }}
            >
              {t('deadlineSheet.delete')}
            </Button>
          )}
        </div>
      </form>

      {deadline !== undefined && (
        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('deadlineSheet.deleteConfirmTitle')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('deadlineSheet.deleteConfirmBody', { title: deadline.title })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('deadlineSheet.cancel')}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  void remove();
                }}
              >
                {t('deadlineSheet.delete')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
