import { describe, expect, it } from 'vitest';
import { en } from './en';
import { pl } from './pl';

function flatten(obj: object, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix === '' ? k : `${prefix}.${k}`;
    if (typeof v === 'string') out.set(path, v);
    else for (const [p, s] of flatten(v as object, path)) out.set(p, s); // cast: wartość nie-string to zagnieżdżony obiekt tłumaczeń
  }
  return out;
}

const vars = (s: string): string[] =>
  [...s.matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)].map((m) => m[1] ?? '').sort();

describe('zasoby i18n', () => {
  const plFlat = flatten(pl);
  const enFlat = flatten(en);

  it('PL i EN mają identyczne ścieżki kluczy', () => {
    expect([...plFlat.keys()].sort()).toEqual([...enFlat.keys()].sort());
  });
  it('żadna wartość nie jest pusta', () => {
    for (const [p, s] of [...plFlat, ...enFlat]) expect(s.trim(), p).not.toBe('');
  });
  it('zmienne {{...}} w PL i EN są te same', () => {
    for (const [p, s] of plFlat) expect(vars(enFlat.get(p) ?? ''), p).toEqual(vars(s));
  });
});
