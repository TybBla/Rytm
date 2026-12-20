import { act, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { nextFocusSeq, resetFocusStore, setFocusView, useFocusStore } from '@/app/focus/store';
import { initI18n, pl } from '@/i18n';
import { DistractionPrompt } from './DistractionPrompt';

beforeAll(async () => {
  await initI18n('pl');
});
afterEach(resetFocusStore);

describe('DistractionPrompt: ogłoszenie (Ruling 30)', () => {
  it('ustawia announcement na tekst pytania dokładnie raz, także po ponownym renderze', () => {
    const pending = { at: 1, durationMs: 3 * 60_000 };
    const { container, rerender } = render(<DistractionPrompt pending={pending} />);
    const first = useFocusStore.getState().announcement;
    expect(first?.text).toBe(pl.focus.distraction.text.replace('{{n}}', '3'));
    rerender(<DistractionPrompt pending={{ ...pending }} />);
    expect(useFocusStore.getState().announcement).toBe(first);
    expect(container.querySelector('[role="status"], [aria-live]')).toBeNull();
  });

  it('po odmontowaniu czyści własne ogłoszenie, ale nie nadpisuje nowszego', () => {
    const pending = { at: 1, durationMs: 3 * 60_000 };
    const a = render(<DistractionPrompt pending={pending} />);
    a.unmount();
    expect(useFocusStore.getState().announcement).toBeNull();

    const b = render(<DistractionPrompt pending={pending} />);
    const newer = { text: 'Wstrzymano', seq: nextFocusSeq() };
    act(() => {
      setFocusView({ announcement: newer });
    });
    b.unmount();
    expect(useFocusStore.getState().announcement).toBe(newer);
  });
});
