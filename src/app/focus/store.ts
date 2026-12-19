/**
 * Stan widoku sesji Fokusu (Ruling 31): rola karty, oczekujące pytanie strażnika, ostatnio
 * zakończona sesja i ogłoszenie dla czytnika ekranu. Pisze wyłącznie `FocusRuntime`
 * (`setFocusView`); ekrany tylko czytają (`useFocusStore`) i wołają `useFocusActions()`.
 * Rekord sesji czyta się z Dexie (`useActiveSession`) — tu nie ma kopii stanu timera.
 */
import { create } from 'zustand';

/**
 * `owner` — ta karta steruje sesją; `observer` — sesja trwa w innej karcie (tylko odczyt,
 * „Przejmij tutaj”); `deciding` — karta ma blokadę i czeka na „Wznów / Zakończ” (UC 3d);
 * `none` — brak sesji w toku.
 */
export type FocusRole = 'none' | 'owner' | 'observer' | 'deciding';

export interface PendingDistraction {
  at: number;
  durationMs: number;
}

export interface FocusViewState {
  role: FocusRole;
  /** Sesja `running|paused`, którą ta karta zna (także jako obserwator). */
  sessionId: string | null;
  /** „To było do nauki?” po powrocie z nieobecności dłuższej niż karencja (Ruling 17). */
  pendingDistraction: PendingDistraction | null;
  /** Ostatnio zakończona sesja (podsumowanie, Ruling 25); zmienia się przy każdym końcu. */
  lastEndedId: string | null;
  /** Tekst dla regionu `aria-live="polite"`: wstrzymano / wznowiono / 1 minuta / koniec. */
  announcement: string | null;
  /** `false` bez BroadcastChannel — UI ukrywa „Przejmij tutaj” (Ruling 5). */
  canTakeOver: boolean;
}

export const FOCUS_VIEW_INITIAL: FocusViewState = {
  role: 'none',
  sessionId: null,
  pendingDistraction: null,
  lastEndedId: null,
  announcement: null,
  canTakeOver: true,
};

export const useFocusStore = create<FocusViewState>()(() => ({ ...FOCUS_VIEW_INITIAL }));

/** @internal Tylko `FocusRuntime`. */
export function setFocusView(patch: Partial<FocusViewState>): void {
  useFocusStore.setState(patch);
}

/** Testy: stan początkowy. */
export function resetFocusStore(): void {
  useFocusStore.setState({ ...FOCUS_VIEW_INITIAL });
}

export interface FocusActions {
  /** Nowa sesja albo id już trwającej (Ruling 7). Odblokowuje dźwięk (gest). */
  start(input: { taskId?: string; plannedMin: number }): Promise<string>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  /** „+5 min” (gdy `canExtend`). */
  extend(): Promise<void>;
  /** „Skończone” → `completed`. */
  finish(): Promise<void>;
  /** „Przerywam” → `abandoned`. */
  abandon(): Promise<void>;
  /** „Przejmij tutaj” (obserwator). */
  takeOver(): Promise<void>;
  /** Odpowiedź na pytanie UC 3d (rola `deciding`). */
  resolveRecovery(choice: 'resume' | 'finish'): Promise<void>;
  /** Odpowiedź na „To było do nauki?”; `null` = zamknięte bez odpowiedzi. */
  answerDistraction(reason: 'study' | 'other' | null): Promise<void>;
  /** Odblokowanie `AudioContext` w obsłudze kliknięcia (Ruling 26). */
  unlockAudio(): void;
}

let controller: FocusActions | null = null;

/** @internal `FocusRuntime` rejestruje się przy montowaniu; zwraca wyrejestrowanie. */
export function registerFocusController(c: FocusActions): () => void {
  controller = c;
  return () => {
    if (controller === c) controller = null;
  };
}

const done = (): Promise<void> => Promise.resolve();

/** Stabilny obiekt: bez zamontowanego `FocusRuntime` komendy są no-op, a `start` odrzuca. */
const actions: FocusActions = {
  start: (input) =>
    controller === null
      ? Promise.reject(new Error('FocusRuntime nie jest zamontowany'))
      : controller.start(input),
  pause: () => controller?.pause() ?? done(),
  resume: () => controller?.resume() ?? done(),
  extend: () => controller?.extend() ?? done(),
  finish: () => controller?.finish() ?? done(),
  abandon: () => controller?.abandon() ?? done(),
  takeOver: () => controller?.takeOver() ?? done(),
  resolveRecovery: (choice) => controller?.resolveRecovery(choice) ?? done(),
  answerDistraction: (reason) => controller?.answerDistraction(reason) ?? done(),
  unlockAudio: () => {
    controller?.unlockAudio();
  },
};

export function useFocusActions(): FocusActions {
  return actions;
}
