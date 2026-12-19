/**
 * Identyfikator urządzenia sesji (Ruling 8): UUIDv7 w `localStorage`, nie w Dexie i nie
 * synchronizowany (ustawienia są synchronizowane — to samo id na dwóch urządzeniach byłoby błędem).
 */
import { newId } from '@/data/meta';

export const DEVICE_ID_KEY = 'rytm.deviceId';

/** Zapas, gdy storage rzuca (tryb prywatny, zablokowane cookies): jedno id na życie strony. */
let memoryId: string | null = null;

export function getDeviceId(storage: Pick<Storage, 'getItem' | 'setItem'>): string {
  try {
    const stored = storage.getItem(DEVICE_ID_KEY);
    if (stored !== null && stored !== '') return stored;
    const id = newId();
    storage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    memoryId ??= newId();
    return memoryId;
  }
}
