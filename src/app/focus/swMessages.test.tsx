import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFocusStore, setFocusView, useFocusStore } from './store';
import { useServiceWorkerNavigate, type SwContainerLike } from './swMessages';

function fakeContainer() {
  const ls = new Set<(e: Event) => void>();
  const c: SwContainerLike = {
    addEventListener: (_t, l) => {
      ls.add(l);
    },
    removeEventListener: (_t, l) => {
      ls.delete(l);
    },
  };
  return {
    c,
    emit: (data: unknown) => {
      ls.forEach((l) => {
        l(new MessageEvent('message', { data }));
      });
    },
  };
}

function Probe({ c }: { c: SwContainerLike }) {
  useServiceWorkerNavigate(c);
  const loc = useLocation();
  return <p data-testid="p">{loc.pathname + loc.search}</p>;
}

afterEach(resetFocusStore);

describe('useServiceWorkerNavigate', () => {
  it('rytm:navigate → przejście na /fokus w SPA', () => {
    const { c, emit } = fakeContainer();
    render(
      <MemoryRouter initialEntries={['/notatki']}>
        <Probe c={c} />
      </MemoryRouter>,
    );
    act(() => {
      emit({ type: 'rytm:navigate', to: '/fokus' });
    });
    expect(screen.getByTestId('p').textContent).toBe('/fokus');
  });
  it('z zakończoną sesją do pokazania → podsumowanie tej sesji, zdarzenie skonsumowane', () => {
    const { c, emit } = fakeContainer();
    setFocusView({ ended: { id: 'a', seq: 1 } });
    render(
      <MemoryRouter initialEntries={['/notatki']}>
        <Probe c={c} />
      </MemoryRouter>,
    );
    act(() => {
      emit({ type: 'rytm:navigate', to: '/fokus' });
    });
    expect(screen.getByTestId('p').textContent).toBe('/fokus?sesja=a');
    expect(useFocusStore.getState().ended).toBeNull();
  });
  it('obce wiadomości ignorowane', () => {
    const { c, emit } = fakeContainer();
    render(
      <MemoryRouter initialEntries={['/notatki']}>
        <Probe c={c} />
      </MemoryRouter>,
    );
    act(() => {
      emit({ type: 'x' });
      emit(null);
    });
    expect(screen.getByTestId('p').textContent).toBe('/notatki');
  });
});
