import { describe, expect, it } from 'vitest';
import { DEVICE_ID_KEY, getDeviceId } from './deviceId';

const memStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    map: m,
  };
};

describe('getDeviceId', () => {
  it('tworzy id przy pierwszym wywołaniu i potem je zwraca', () => {
    const s = memStorage();
    const id = getDeviceId(s);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(s.map.get(DEVICE_ID_KEY)).toBe(id);
    expect(getDeviceId(s)).toBe(id);
  });

  it('storage rzuca → stałe id w pamięci modułu', () => {
    const broken = {
      getItem: (): string | null => {
        throw new Error('SecurityError');
      },
      setItem: (): void => {
        throw new Error('SecurityError');
      },
    };
    const a = getDeviceId(broken);
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(getDeviceId(broken)).toBe(a);
  });
});
