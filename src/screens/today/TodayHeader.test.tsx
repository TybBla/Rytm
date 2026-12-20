import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DayKeySchema } from '@/data/schemas';
import { initI18n } from '@/i18n';
import { TodayHeader } from './TodayHeader';

const DAY = DayKeySchema.parse('2026-12-18');

function renderHeader(neglected: boolean) {
  render(
    <TodayHeader
      mode="dzis"
      onModeChange={() => undefined}
      day={DAY}
      stage={3}
      neglected={neglected}
      streakDays={2}
    />,
  );
}

describe('TodayHeader: opis rośliny (role=img)', () => {
  beforeEach(async () => {
    await initI18n('pl');
  });

  it('bez zaniedbania: etap i seria', () => {
    renderHeader(false);
    expect(screen.getByRole('img')).toHaveAccessibleName('Wzrost: etap 3 z 5, 2 dni z rzędu');
  });

  it('zaniedbana (PL): stan w nazwie, etap bez zmian', () => {
    renderHeader(true);
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Wzrost: etap 3 z 5, zaniedbana, 2 dni z rzędu',
    );
  });

  it('zaniedbana (EN)', async () => {
    await initI18n('en');
    renderHeader(true);
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('neglected');
  });
});
