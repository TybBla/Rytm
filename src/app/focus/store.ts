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
  /**
   * Zdarzenie „sesja się skończyła” do skonsumowania (podsumowanie, Ruling 25). Ustawiane przy
   * każdym końcu widzianym przez tę kartę: własny (czas, „Skończone”, „Przerywam”), wykryty po
   * przeładowaniu oraz koniec w innej karcie widziany przez obserwatora. Kontrakt dla Task 7–9:
   * ekran reaguje na nowe `seq` (np. przejście na `/fokus?sesja=<id>`), po czym woła
   * `ackEnded(seq)`, które czyści pole tylko, jeśli w międzyczasie nie przyszło nowsze zdarzenie.
   */
  ended: { id: string; seq: number } | null;
  /**
   * Ogłoszenie dla regionu `aria-live="polite"` (wstrzymano / wznowiono / 1 minuta / koniec).
   * Każde zdarzenie ma nowe `seq`, więc ten sam tekst dwa razy z rzędu też jest nowym
   * ogłoszeniem (np. `key={seq}` na elemencie). Nie trzeba go czyścić.
   */
  announcement: { text: string; seq: number } | null;
  /** `false` bez BroadcastChannel — UI ukrywa „Przejmij tutaj” (Ruling 5). */
  canTakeOver: boolean;
  /** Koniec trwającej przerwy (epoch ms) albo `null` (Ruling 25, `breakTimer.ts`). */
  breakEndsAt: number | null;
}

export const FOCUS_VIEW_INITIAL: FocusViewState = {
  role: 'none',
  sessionId: null,
  pendingDistraction: null,
  ended: null,
  announcement: null,
  canTakeOver: true,
  breakEndsAt: null,
};

export const useFocusStore = create<FocusViewState>()(() => ({ ...FOCUS_VIEW_INITIAL }));

/** @internal Tylko `FocusRuntime`. */
export function setFocusView(patch: Partial<FocusViewState>): void {
  useFocusStore.setState(patch);
}

let seq = 0;

/** @internal Kolejny numer zdarzenia widoku (`ended`, `announcement`); rośnie w obrębie strony. */
export function nextFocusSeq(): number {
  seq += 1;
  return seq;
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
  /**
   * Odpowiedź na pytanie UC 3d (rola `deciding`): `finish` → `completed`, `abandon` →
   * `abandoned` (przed planowanym końcem UI pyta przez `EndDialog`, Ruling 16).
   */
  resolveRecovery(choice: 'resume' | 'finish' | 'abandon'): Promise<void>;
  /** Odpowiedź na „To było do nauki?”; `null` = zamknięte bez odpowiedzi. */
  answerDistraction(reason: 'study' | 'other' | null): Promise<void>;
  /** Odblokowanie `AudioContext` w obsłudze kliknięcia (Ruling 26). */
  unlockAudio(): void;
  /** „Przerwa N min” — w geście (odblokowuje dźwięk końca przerwy). */
  startBreak(breakMin: number): void;
  /** „Pomiń przerwę” / start kolejnej sesji. */
  skipBreak(): void;
  /** Konsumpcja zdarzenia `ended` o danym `seq` (nowsze zostaje). */
  ackEnded(seq: number): void;
}

/** Komendy wykonywane przez `FocusRuntime` (`ackEnded` działa na samym store). */
export type FocusController = Omit<FocusActions, 'ackEnded'>;

let controller: FocusController | null = null;

/** @internal `FocusRuntime` rejestruje się przy montowaniu; zwraca wyrejestrowanie. */
export function registerFocusController(c: FocusController): () => void {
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
  startBreak: (min) => {
    controller?.startBreak(min);
  },
  skipBreak: () => {
    controller?.skipBreak();
  },
  ackEnded: (n) => {
    if (useFocusStore.getState().ended?.seq === n) useFocusStore.setState({ ended: null });
  },
};

export function useFocusActions(): FocusActions {
  return actions;
}
