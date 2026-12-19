import { ChartColumn, FileText, Hourglass, SlidersHorizontal, Sunrise } from 'lucide-react';
import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';
import { ROUTES } from './routes';

type NavKey = 'today' | 'focus' | 'notes' | 'stats' | 'settings';

const ITEMS: readonly {
  key: NavKey;
  to: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}[] = [
  { key: 'today', to: ROUTES.today, icon: Sunrise },
  { key: 'focus', to: ROUTES.focus, icon: Hourglass },
  { key: 'notes', to: ROUTES.notes, icon: FileText },
  { key: 'stats', to: ROUTES.stats, icon: ChartColumn },
  { key: 'settings', to: ROUTES.settings, icon: SlidersHorizontal },
];

// Etykiety mają stałe 13 px (bez skali tekstu): pasek nie może rosnąć razem ze skalą,
// a 13 px to minimum czytelności.
export function NavBar() {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('nav.label')}
      className={cn(
        'bg-surface border-hairline fixed z-10 border shadow-sm',
        // mobile: pływający dolny pasek
        'right-1 bottom-[max(0.25rem,env(safe-area-inset-bottom))] left-1 rounded-nav p-0.5',
        // ≥ 840 px: pionowy pasek po lewej
        'min-[840px]:inset-y-3 min-[840px]:right-auto min-[840px]:left-3 min-[840px]:w-24 min-[840px]:bottom-3 min-[840px]:p-2',
      )}
    >
      <ul className="grid grid-cols-5 gap-0 min-[840px]:grid-cols-1 min-[840px]:content-start">
        {ITEMS.map(({ key, to, icon: Icon }) => (
          <li key={key} className="min-w-0">
            <NavLink
              to={to}
              end={to === ROUTES.today}
              className={({ isActive }) =>
                cn(
                  'rounded-tab flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 px-0 py-1.5 text-center leading-tight font-medium',
                  'text-[13px] tracking-tight focus-visible:ring-field-deep focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset',
                  isActive ? 'bg-field text-on-field' : 'text-muted hover:bg-sunk',
                )
              }
            >
              <Icon className="size-[18px] min-[400px]:size-5 shrink-0" aria-hidden />
              <span className="max-w-full whitespace-nowrap">{t(`nav.${key}`)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
