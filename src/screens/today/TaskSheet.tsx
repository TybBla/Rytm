import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { useNavigate } from 'react-router';
import { useRepos, useSettings } from '@/app/hooks';
import { noteHref } from '@/app/routes';
import { useClock } from '@/app/useClock';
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
import {
  DayKeySchema,
  TimeOfDaySchema,
  type Category,
  type Settings,
  type Task,
} from '@/data/schemas';
import { addDays, type DayKey } from '@/domain/day';
import { buildEstimateFields, suggestionHidden } from '@/domain/estimate';
import { suggestEstimate, toCompletedEstimates } from '@/domain/realism';
import { categoryName } from './categoryName';
import { CHIP as chip } from './styles';
import { useTaskActions } from './useTaskActions';
import { useSheetFocus } from './useSheetFocus';

const HISTORY_LIMIT = 10_000;
const PRESETS = ['15', '25', '45', '60'] as const;
const CUSTOM = 'custom';
/** Chwila zapisu (wywoływana tylko w obsłudze zdarzeń). */
const wallNow = (): number => Date.now();
const NO_CATEGORY = 'none'; // Radix traktuje '' jako brak wartości
const TITLE_MAX = 200;
const MIN_RANGE = z.number().int().min(1).max(600);

export interface TaskSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Bez zadania arkusz tworzy; z zadaniem edytuje. */
  task?: Task;
  defaultDay: DayKey;
}

/** Arkusz dolny dodawania i edycji zadania; zawartość montowana tylko przy otwarciu (świeży stan). */
export function TaskSheet({ open, onOpenChange, task, defaultDay }: TaskSheetProps) {
  const { t } = useTranslation();
  const settings = useSettings();
  const { titleRef, onOpenAutoFocus, onCloseAutoFocus } = useSheetFocus();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {settings !== undefined && (
        <SheetContent
          closeLabel={t('taskSheet.close')}
          aria-describedby={undefined}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <TaskForm
            key={task?.id ?? 'new'}
            titleRef={titleRef}
            settings={settings}
            task={task}
            defaultDay={defaultDay}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        </SheetContent>
      )}
    </Sheet>
  );
}

function durationKey(min: number | undefined): string {
  if (min === undefined) return '';
  const s = String(min);
  return (PRESETS as readonly string[]).includes(s) ? s : CUSTOM;
}

interface FormProps {
  titleRef: RefObject<HTMLInputElement | null>;
  settings: Settings;
  task: Task | undefined;
  defaultDay: DayKey;
  onClose: () => void;
}

function TaskForm({ titleRef, settings, task, defaultDay, onClose }: FormProps) {
  const { t, i18n } = useTranslation();
  const repos = useRepos();
  const actions = useTaskActions();
  const { today, nowMs } = useClock(settings.timeZone);
  const tomorrow = addDays(today, 1);

  const data = useLiveQuery(async () => {
    const [history, categories, research] = await Promise.all([
      repos.tasks.completedHistory(HISTORY_LIMIT),
      repos.categories.all(),
      repos.research.get(),
    ]);
    return { history, categories, research };
  }, [repos]);

  const [title, setTitle] = useState(task?.title ?? '');
  const [durKey, setDurKey] = useState(durationKey(task?.estimateMin));
  const [customText, setCustomText] = useState(
    durationKey(task?.estimateMin) === CUSTOM ? String(task?.estimateMin) : '',
  );
  const [day, setDay] = useState<DayKey>(task?.plannedFor ?? defaultDay);
  const [picking, setPicking] = useState(
    (task?.plannedFor ?? defaultDay) !== today && (task?.plannedFor ?? defaultDay) !== tomorrow,
  );
  const [start, setStart] = useState(task?.plannedStart ?? '');
  const [categoryId, setCategoryId] = useState<string | undefined>(task?.categoryId);
  const [firstStep, setFirstStep] = useState(task?.firstStep ?? '');
  const [accepted, setAccepted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const busy = useRef(false);
  const noteBusy = useRef(false);
  const navigate = useNavigate();

  const trimmed = title.trim();
  const customParsed = MIN_RANGE.safeParse(
    customText.trim() === '' ? Number.NaN : Number(customText),
  );
  const customInvalid = durKey === CUSTOM && !customParsed.success;
  const ownMin: number | undefined =
    durKey === ''
      ? undefined
      : durKey === CUSTOM
        ? customParsed.success
          ? customParsed.data
          : undefined
        : Number(durKey);
  const timeValid = start === '' || TimeOfDaySchema.safeParse(start).success;
  const dayValid = DayKeySchema.safeParse(day).success;
  const canSave =
    trimmed.length > 0 &&
    trimmed.length <= TITLE_MAX &&
    !customInvalid &&
    timeValid &&
    dayValid &&
    data !== undefined;

  // Edycja zadania z pierwszym szacunkiem zachowuje sugestię i decyzję (PB2) — nie pokazujemy jej ponownie.
  const existing =
    task?.estimateInitialMin === undefined
      ? undefined
      : {
          estimateInitialMin: task.estimateInitialMin,
          ...(task.estimateMin === undefined ? {} : { estimateMin: task.estimateMin }),
          ...(task.suggestedMin === undefined ? {} : { suggestedMin: task.suggestedMin }),
          ...(task.suggestionDecision === undefined
            ? {}
            : { suggestionDecision: task.suggestionDecision }),
        };
  const suggestion =
    data === undefined || ownMin === undefined
      ? undefined
      : suggestEstimate(ownMin, toCompletedEstimates(data.history), categoryId, {
          hidden: suggestionHidden(data.research, nowMs, settings.timeZone),
        });
  const visible = existing === undefined ? suggestion : undefined;

  const dirty =
    task !== undefined &&
    (trimmed !== task.title ||
      day !== (task.plannedFor ?? defaultDay) ||
      start !== (task.plannedStart ?? '') ||
      categoryId !== task.categoryId ||
      firstStep.trim() !== (task.firstStep ?? '') ||
      ownMin !== task.estimateMin ||
      accepted);

  /** Zapis formularza (tworzenie albo edycja); rzuca przy błędzie. */
  const persist = async (): Promise<void> => {
    const fields = buildEstimateFields({
      ownMin,
      accepted,
      suggestion,
      ...(existing === undefined ? {} : { existing }),
    });
    // zadanie bez plannedFor z nieruszonym dniem zostaje bez plannedFor (Ruling 29a)
    const keepUnplanned = task !== undefined && task.plannedFor === undefined && day === defaultDay;
    const base = {
      title: trimmed,
      plannedFor: DayKeySchema.parse(day),
      plannedStart: start === '' ? undefined : start,
      categoryId,
      firstStep: firstStep.trim() === '' ? undefined : firstStep.trim(),
    };
    if (task === undefined) {
      await repos.tasks.create(
        {
          done: false,
          source: 'user',
          title: base.title,
          plannedFor: base.plannedFor,
          ...(base.plannedStart === undefined ? {} : { plannedStart: base.plannedStart }),
          ...(base.categoryId === undefined ? {} : { categoryId: base.categoryId }),
          ...(base.firstStep === undefined ? {} : { firstStep: base.firstStep }),
          ...fields,
        },
        wallNow(),
      );
    } else {
      await repos.tasks.update(
        task.id,
        {
          title: base.title,
          ...(keepUnplanned ? {} : { plannedFor: base.plannedFor }),
          plannedStart: base.plannedStart,
          categoryId: base.categoryId,
          firstStep: base.firstStep,
          estimateInitialMin: fields.estimateInitialMin,
          estimateMin: fields.estimateMin,
          suggestedMin: fields.suggestedMin,
          suggestionDecision: fields.suggestionDecision,
        },
        wallNow(),
      );
    }
  };

  const save = async (): Promise<void> => {
    if (!canSave || busy.current) return;
    busy.current = true;
    try {
      await persist();
      toast(t('taskSheet.saved'));
      onClose();
      // blokada zostaje po sukcesie: arkusz się zamyka, drugi zapis byłby duplikatem
    } catch {
      busy.current = false;
      toast.error(t('taskSheet.saveError'));
    }
  };

  /** Ruling 28: notatka o tytule zadania; arkusz się zamyka, edytor otwiera notatkę. */
  const newNote = async (): Promise<void> => {
    if (task === undefined || noteBusy.current || (dirty && !canSave)) return;
    noteBusy.current = true;
    try {
      if (dirty) await persist();
      const note = await repos.notes.create({ title: dirty ? trimmed : task.title }, wallNow());
      onClose();
      void navigate(noteHref(note.id));
    } catch {
      noteBusy.current = false;
      toast.error(t('taskSheet.newNoteError'));
    }
  };

  const kText = (k: number): string =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(k);
  const categories: Category[] = data?.categories ?? [];

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {task === undefined ? t('taskSheet.titleNew') : t('taskSheet.titleEdit')}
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
          <Label htmlFor="ts-title">{t('taskSheet.title')}</Label>
          <Input
            id="ts-title"
            ref={titleRef}
            value={title}
            maxLength={TITLE_MAX}
            placeholder={t('taskSheet.titlePlaceholder')}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label id="ts-dur">{t('taskSheet.duration')}</Label>
          <ToggleGroup
            type="single"
            aria-labelledby="ts-dur"
            value={durKey}
            onValueChange={(v) => {
              if (v === '' && existing !== undefined) return; // edycja: szacunku nie czyścimy
              setDurKey(v);
              setAccepted(false);
            }}
            className="flex-wrap gap-2"
          >
            {PRESETS.map((p) => (
              <ToggleGroupItem key={p} value={p} className={chip}>
                {t('units.min', { n: Number(p) })}
              </ToggleGroupItem>
            ))}
            <ToggleGroupItem value={CUSTOM} className={chip}>
              {t('taskSheet.custom')}
            </ToggleGroupItem>
          </ToggleGroup>
          {durKey === CUSTOM && (
            <>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                step={1}
                aria-label={t('taskSheet.custom')}
                aria-invalid={customInvalid}
                aria-describedby={customInvalid ? 'ts-custom-hint' : undefined}
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  setAccepted(false);
                }}
              />
              {customInvalid && (
                <p id="ts-custom-hint" role="alert" className="text-xs text-clay-text">
                  {t('taskSheet.customRange')}
                </p>
              )}
            </>
          )}
          {visible?.kind === 'suggest' && (
            <div className="rounded-button flex flex-wrap items-center gap-2 bg-field-tint p-3">
              <p className="text-base text-pretty">
                {t('taskSheet.suggestion', {
                  k: kText(visible.k),
                  min: t('units.min', { n: visible.suggestedMin }),
                })}
              </p>
              <Button
                type="button"
                size="sm"
                variant={accepted ? 'secondary' : 'default'}
                aria-pressed={accepted}
                onClick={() => {
                  setAccepted((a) => !a);
                }}
              >
                {accepted ? t('taskSheet.accepted') : t('taskSheet.accept')}
              </Button>
            </div>
          )}
          {visible?.kind === 'accurate' && (
            <p className="text-base text-muted">{t('taskSheet.accurate')}</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label id="ts-date">{t('taskSheet.date')}</Label>
          <ToggleGroup
            type="single"
            aria-labelledby="ts-date"
            value={
              picking ? 'pick' : day === today ? 'today' : day === tomorrow ? 'tomorrow' : 'pick'
            }
            onValueChange={(v) => {
              if (v === 'today') {
                setDay(today);
                setPicking(false);
              } else if (v === 'tomorrow') {
                setDay(tomorrow);
                setPicking(false);
              } else if (v === 'pick') setPicking(true);
            }}
            className="flex-wrap gap-2"
          >
            <ToggleGroupItem value="today" className={chip}>
              {t('taskSheet.today')}
            </ToggleGroupItem>
            <ToggleGroupItem value="tomorrow" className={chip}>
              {t('taskSheet.tomorrow')}
            </ToggleGroupItem>
            <ToggleGroupItem value="pick" className={chip}>
              {t('taskSheet.pick')}
            </ToggleGroupItem>
          </ToggleGroup>
          {picking && (
            <Input
              type="date"
              aria-label={t('taskSheet.date')}
              value={day}
              onChange={(e) => {
                const parsed = DayKeySchema.safeParse(e.target.value);
                if (parsed.success) setDay(parsed.data);
              }}
            />
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="ts-time">{t('taskSheet.time')}</Label>
          <div className="flex gap-2">
            <Input
              id="ts-time"
              type="time"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
              }}
            />
            {start !== '' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setStart('');
                }}
              >
                {t('taskSheet.clearTime')}
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label id="ts-cat">{t('taskSheet.category')}</Label>
          <ToggleGroup
            type="single"
            aria-labelledby="ts-cat"
            value={categoryId ?? NO_CATEGORY}
            onValueChange={(v) => {
              setCategoryId(v === '' || v === NO_CATEGORY ? undefined : v);
              setAccepted(false);
            }}
            className="flex-wrap gap-2"
          >
            <ToggleGroupItem value={NO_CATEGORY} className={chip}>
              {t('taskSheet.noCategory')}
            </ToggleGroupItem>
            {categories.map((c) => (
              <ToggleGroupItem key={c.id} value={c.id} className={chip}>
                {categoryName(c, t)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="ts-step">{t('taskSheet.firstStep')}</Label>
          <Input
            id="ts-step"
            value={firstStep}
            placeholder={t('taskSheet.firstStepPlaceholder')}
            onChange={(e) => {
              setFirstStep(e.target.value);
            }}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" disabled={!canSave}>
            {t('taskSheet.save')}
          </Button>
          {task !== undefined && (
            <Button
              type="button"
              variant="outline"
              disabled={dirty && !canSave}
              onClick={() => {
                void newNote();
              }}
            >
              {t('taskSheet.newNote')}
            </Button>
          )}
          {task !== undefined && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmDelete(true);
              }}
            >
              {t('taskSheet.delete')}
            </Button>
          )}
        </div>
      </form>

      {task !== undefined && (
        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('today.deleteConfirmTitle')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('today.deleteConfirmBody', { title: task.title })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('today.cancel')}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  void actions.remove(task).then((ok) => {
                    if (ok) onClose();
                  });
                }}
              >
                {t('today.delete')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
