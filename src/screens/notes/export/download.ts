/**
 * Pobranie tekstu jako pliku: `Blob` + `URL.createObjectURL` + tymczasowy `<a download>`.
 * iOS Safari honoruje `download` od wersji 13; gdy pobranie nie ruszy, plik i tak otwiera
 * się w karcie z możliwością „Udostępnij/Zapisz” (adres blob: żyje do `revokeObjectURL`).
 * Zwolnienie adresu z opóźnieniem — Safari i Firefox czytają blob asynchronicznie, więc
 * natychmiastowe `revoke` potrafi uciąć pobieranie.
 */
export const REVOKE_DELAY_MS = 30_000;

export type ExportMime = 'text/markdown' | 'text/html';

export function downloadText(fileName: string, mime: ExportMime, text: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.append(a);
  try {
    a.click();
  } finally {
    a.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, REVOKE_DELAY_MS);
  }
}
