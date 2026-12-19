/**
 * Jedna karta edytuje daną notatkę (Ruling 12 etapu 1e): blokada Web Locks i kanał
 * BroadcastChannel `rytm-note:<id>` przez koordynator kart z 1d (ten sam protokół
 * `takeover`/`released`). Pozostałe karty pokazują notatkę tylko do odczytu.
 *
 * Właściciel w `onLost` (wołanym synchronicznie, zanim blokada zostanie oddana) najpierw woła
 * `saver.flushSync()` — szkic awaryjny i start zapisu — a dopiero potem przechodzi w odczyt.
 */
import {
  createTabCoordinator,
  type TabCoordinator,
  type TabCoordinatorDeps,
} from '@/app/focus/tabCoordinator';
import { newId } from '@/data/meta';

export function noteLockName(noteId: string): string {
  return 'rytm-note:' + noteId;
}

export function createNoteCoordinator(
  noteId: string,
  deps: Partial<Omit<TabCoordinatorDeps, 'lockName' | 'channelName'>> = {},
): TabCoordinator {
  const name = noteLockName(noteId);
  return createTabCoordinator({
    locks:
      'locks' in deps
        ? deps.locks
        : typeof navigator !== 'undefined' && 'locks' in navigator
          ? navigator.locks
          : undefined,
    openChannel:
      'openChannel' in deps
        ? deps.openChannel
        : typeof BroadcastChannel === 'undefined'
          ? undefined
          : (n: string) => new BroadcastChannel(n),
    tabId: deps.tabId ?? newId(),
    setTimeout: deps.setTimeout ?? globalThis.setTimeout.bind(globalThis),
    ...(deps.onError !== undefined && { onError: deps.onError }),
    lockName: name,
    channelName: name,
  });
}

/**
 * Próba zostania pisarzem przy montowaniu. Z Web Locks: `tryAcquire` (zajęta → `false`,
 * czytelnik z „Edytuj tutaj”). Bez Web Locks (Ruling 5 z 1d): `takeOver` — najnowsza karta
 * wygrywa, starsze dostają `onLost`; bez kanału nie ma kogo powiadomić → od razu właściciel.
 * Zamknięty koordynator → `false`.
 */
export async function acquireNote(c: TabCoordinator): Promise<boolean> {
  if (c.usesLocks || !c.canTakeOver) return c.tryAcquire();
  try {
    await c.takeOver();
    return true;
  } catch {
    return false;
  }
}
