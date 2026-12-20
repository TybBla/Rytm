import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n } from '@/i18n';
import { PlantPanel } from './PlantPanel';

beforeAll(async () => {
  await initI18n('pl');
});

const NONE = { length: 0, repairUsedThisWeek: false };
const plant = (growthPoints: number, extra: { health?: number; strictMode?: boolean } = {}) => ({
  growthPoints,
  health: extra.health ?? 3,
  strictMode: extra.strictMode ?? false,
});

describe('PlantPanel', () => {
  it('10 punktów → Młoda roślina, Etap 3 z 5, jeszcze 5 sesji do „Krzew” (15 − 10)', () => {
    render(<PlantPanel plant={plant(10)} streak={NONE} />);
    expect(screen.getByText('Młoda roślina · Etap 3 z 5')).toBeVisible();
    expect(screen.getByText('Jeszcze 5 sesji do etapu „Krzew”')).toBeVisible();
  });

  it('liczba mnoga: 1 sesja, 2 sesje', () => {
    const { unmount } = render(<PlantPanel plant={plant(24)} streak={NONE} />);
    expect(screen.getByText('Jeszcze 1 sesja do etapu „Kwitnie”')).toBeVisible();
    unmount();
    render(<PlantPanel plant={plant(23)} streak={NONE} />);
    expect(screen.getByText('Jeszcze 2 sesje do etapu „Kwitnie”')).toBeVisible();
  });

  it('25 punktów → najwyższy etap', () => {
    render(<PlantPanel plant={plant(25)} streak={NONE} />);
    expect(screen.getByText('Kwitnie · Etap 5 z 5')).toBeVisible();
    expect(screen.getByText('Kwitnie — najwyższy etap.')).toBeVisible();
  });

  it('tryb ścisły + zdrowie 1 → „Zaniedbana”, etap zostaje', () => {
    render(<PlantPanel plant={plant(25, { health: 1, strictMode: true })} streak={NONE} />);
    expect(screen.getByText('Roślina czeka na ukończoną sesję. Etap zostaje.')).toBeVisible();
    expect(screen.getByText('Kwitnie · Etap 5 z 5')).toBeVisible();
  });

  it('zdrowie 1 bez trybu ścisłego → bez komunikatu', () => {
    render(<PlantPanel plant={plant(5, { health: 1 })} streak={NONE} />);
    expect(screen.queryByText(/czeka na ukończoną sesję/)).toBeNull();
  });

  it('seria: wybaczony dzień i zero', () => {
    const { unmount } = render(
      <PlantPanel plant={plant(0)} streak={{ length: 5, repairUsedThisWeek: true }} />,
    );
    expect(screen.getByText('5 dni z rzędu')).toBeVisible();
    expect(screen.getByText('W tym tygodniu jeden dzień przerwy został wybaczony.')).toBeVisible();
    unmount();
    render(<PlantPanel plant={plant(0)} streak={NONE} />);
    expect(screen.getByText('Zacznij serię dziś')).toBeVisible();
    expect(screen.queryByText(/wybaczony/)).toBeNull();
  });

  it('brak rośliny (ładowanie) → etap 1', () => {
    render(<PlantPanel plant={undefined} streak={NONE} />);
    expect(screen.getByText('Kiełek · Etap 1 z 5')).toBeVisible();
  });
});
