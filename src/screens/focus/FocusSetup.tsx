import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useRepos, useSettings } from '@/app/hooks';
import { useFocusActions } from '@/app/focus/store';
import { useClock } from '@/app/useClock';
import { useKeyedLiveQuery } from '@/app/useKeyedLiveQuery';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { Category, Settings, Task } from '@/data/schemas';
import { MINI_SESSION_MIN, defaultSessionMin, isValidSessionMin } from '@/domain/focus';
import { suggestSessionLength } from '@/domain/personalization';
import { categoryName } from '@/screens/today/categoryName';
import { CHIP } from '@/screens/today/styles';

const NO_TASK = 'none'; // Radix traktuje '' jako brak wartości
const RECENT_LIMIT = 10;

type LengthKey = 'estimate' | 'default' | 'mini' | 'custom';

export interface FocusSetupProps {
  /** Z `?zadanie=`; nieznane lub zrobione id = „Bez zadania” (Ruling 14). */
  taskId?: string;
  /** Z `?czas=zmien`: fokus na wyborze długości zamiast na „Start”. */
  changeTime: boolean;
}

/** Ekran ustawienia sesji: zadanie + długość + „Start” (nie startuje sam, Ruling 14). */
export function FocusSetup(props: FocusSetupProps) {
  const settings = useSettings();
  return settings === undefined ? null : <SetupForm settings={settings} {...props} />;
}

function autoKey(task: Task | undefined, sessionMin: number): LengthKey {
  const min = defaultSessionMin(task, sessionMin);
  if (min === sessionMin) return 'default';
  if (min === MINI_SESSION_MIN) return 'mini';
  return 'estimate';
}

function SetupForm({ settings, taskId, changeTime }: FocusSetupProps & { settings: Settings }) {
  const { t } = useTranslation();
  const repos = useRepos();
  const actions = useFocusActions();
  const { today } = useClock(settings.timeZone);

  const data = useKeyedLiveQuery(today, async () => {
    const [tasks, categories, recent] = await Promise.all([
      repos.tasks.byDay(today),
      repos.categories.all(),
      repos.sessions.recent(RECENT_LIMIT),
    ]);
    return { tasks: tasks.filter((x) => !x.done), categories, recent };
  }, [repos]);

  const [pickedTask, setPickedTask] = useState<string | undefined>(undefined);
  const [lenKey, setLenKey] = useState<LengthKey | null>(null);
  const [customText, setCustomText] = useState('');
  const [hintDismissed, setHintDismissed] = useState(false);
  const busy = useRef(false);
  const [starting, setStarting] = useState(false);
  const mounted = useRef(true);
  const startRef = useRef<HTMLButtonElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const focused = useRef(false);

  const tasks = data?.tasks ?? [];
  const wanted = pickedTask ?? taskId;
  const task = wanted === undefined ? undefined : tasks.find((x) => x.id === wanted);
  const sessionMin = settings.sessionMin;

  const estimateMin = defaultSessionMin(task, sessionMin);
  const hasEstimateChip =
    task?.estimateMin !== undefined && autoKey(task, sessionMin) === 'estimate';
  const key: LengthKey = lenKey ?? autoKey(task, sessionMin);
  const customNumber = customText.trim() === '' ? Number.NaN : Number(customText);
  const customInvalid = key === 'custom' && !isValidSessionMin(customNumber);
  const plannedMin: number | null =
    key === 'custom'
      ? isValidSessionMin(customNumber)
        ? customNumber
        : null
      : key === 'mini'
        ? MINI_SESSION_MIN
        : key === 'default'
          ? sessionMin
          : estimateMin;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (data === undefined || focused.current) return;
    focused.current = true;
    if (changeTime) {
      groupRef.current?.querySelector<HTMLElement>('[data-state="on"]')?.focus();
    } else {
      startRef.current?.focus();
    }
  }, [data, changeTime]);

  const suggested =
    data === undefined || plannedMin === null
      ? null
      : suggestSessionLength(data.recent, plannedMin);

  const applySuggested = (n: number): void => {
    if (n === MINI_SESSION_MIN) {
      setLenKey('mini');
    } else {
      setLenKey('custom');
      setCustomText(String(n));
    }
  };

  const start = async (): Promise<void> => {
    if (plannedMin === null || busy.current) return;
    busy.current = true;
    setStarting(true);
    try {
      await actions.start({
        plannedMin,
        ...(task === undefined ? {} : { taskId: task.id }),
      });
    } catch {
      toast.error(t('focus.setup.startError'));
    } finally {
      busy.current = false;
      if (mounted.current) setStarting(false);
    }
  };

  const categories: Category[] = data?.categories ?? [];
  const detail = (x: Task): string => {
    const cat = categoryName(
      categories.find((c) => c.id === x.categoryId),
      t,
    );
    const est = x.estimateMin === undefined ? undefined : t('units.min', { n: x.estimateMin });
    return [cat, est].filter((p): p is string => p !== undefined).join(' · ');
  };

  return (
    <div className="mx-auto flex max-w-prose flex-col gap-6 py-6">
      <h1 className="font-display text-h1 text-ink">{t('focus.setup.title')}</h1>

      <section className="flex flex-col gap-2">
        <h2 id="fs-task" className="text-base font-semibold text-ink">
          {t('focus.setup.task')}
        </h2>
        <RadioGroup
          aria-labelledby="fs-task"
          value={task?.id ?? NO_TASK}
          onValueChange={(v) => {
            setPickedTask(v === NO_TASK ? '' : v);
            setLenKey(null);
          }}
        >
          {tasks.map((x) => (
            <div key={x.id} className="flex flex-col">
              <Label
                htmlFor={`fs-t-${x.id}`}
                className="rounded-button flex min-h-11 items-center gap-3 border border-hairline bg-surface px-3 py-2"
              >
                <RadioGroupItem id={`fs-t-${x.id}`} value={x.id} />
                <span className="flex min-w-0 flex-col">
                  <span className="text-base font-medium break-words text-ink">{x.title}</span>
                  {detail(x) !== '' && <span className="text-xs text-muted">{detail(x)}</span>}
                </span>
              </Label>
              {task?.id === x.id && x.firstStep !== undefined && (
                <p className="px-3 pt-1 text-base text-muted">
                  {t('focus.setup.firstStep', { step: x.firstStep })}
                </p>
              )}
            </div>
          ))}
          <Label
            htmlFor="fs-t-none"
            className="rounded-button flex min-h-11 items-center gap-3 border border-hairline bg-surface px-3 py-2"
          >
            <RadioGroupItem id="fs-t-none" value={NO_TASK} />
            <span className="text-base font-medium text-ink">{t('focus.setup.noTask')}</span>
          </Label>
        </RadioGroup>
      </section>

      <section className="flex flex-col gap-2">
        <h2 id="fs-len" className="text-base font-semibold text-ink">
          {t('focus.setup.length')}
        </h2>
        <ToggleGroup
          ref={groupRef}
          type="single"
          aria-labelledby="fs-len"
          value={key}
          onValueChange={(v) => {
            if (v === 'estimate' || v === 'default' || v === 'mini' || v === 'custom') setLenKey(v);
          }}
          className="flex-wrap gap-2"
        >
          {hasEstimateChip && (
            <ToggleGroupItem value="estimate" className={CHIP}>
              {t('focus.setup.lengthEstimate', { n: estimateMin })}
            </ToggleGroupItem>
          )}
          <ToggleGroupItem value="default" className={CHIP}>
            {t('focus.setup.lengthDefault', { n: sessionMin })}
          </ToggleGroupItem>
          <ToggleGroupItem value="mini" className={CHIP}>
            {t('focus.setup.lengthMini', { n: MINI_SESSION_MIN })}
          </ToggleGroupItem>
          <ToggleGroupItem value="custom" className={CHIP}>
            {t('focus.setup.lengthCustom')}
          </ToggleGroupItem>
        </ToggleGroup>
        {key === 'custom' && (
          <>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={180}
              step={1}
              aria-label={t('focus.setup.lengthCustom')}
              aria-invalid={customInvalid && customText !== ''}
              aria-describedby={customInvalid && customText !== '' ? 'fs-custom-hint' : undefined}
              value={customText}
              onChange={(e) => {
                setCustomText(e.target.value);
              }}
            />
            {customInvalid && customText !== '' && (
              <p id="fs-custom-hint" role="alert" className="text-xs text-clay-text">
                {t('focus.setup.customRange')}
              </p>
            )}
          </>
        )}
        {suggested !== null && !hintDismissed && (
          <div className="rounded-button flex flex-wrap items-center gap-2 bg-field-tint p-3">
            <p className="text-base text-pretty">
              {t('focus.setup.suggestLength', { n: suggested })}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                applySuggested(suggested);
              }}
            >
              {t('focus.setup.useLength', { n: suggested })}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setHintDismissed(true);
              }}
            >
              {t('focus.setup.notNow')}
            </Button>
          </div>
        )}
      </section>

      <button
        ref={startRef}
        type="button"
        onClick={() => {
          void start();
        }}
        disabled={plannedMin === null || data === undefined || starting}
        aria-busy={starting}
        className="bg-field text-on-field rounded-button h-14 w-full text-base font-semibold disabled:opacity-50"
      >
        {t('focus.setup.start')}
      </button>
    </div>
  );
}
