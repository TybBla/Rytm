import { ChartColumn, FileText, Hourglass, SlidersHorizontal, Sunrise } from 'lucide-react';
import { useEffect, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router';
import { cn } from '@/lib/utils';
import { useMotionReduced } from './motion';
import { ROUTES } from './routes';
import { TAB_PATHS, tabDirection, tabIndexOf, type TabPath } from './tabOrder';

type NavKey = 'today' | 'focus' | 'notes' | 'stats' | 'settings';

const ITEM: Record<
  TabPath,
  { key: NavKey; icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }> }
> = {
  [ROUTES.today]: { key: 'today', icon: Sunrise },
  [ROUTES.focus]: { key: 'focus', icon: Hourglass },
  [ROUTES.notes]: { key: 'notes', icon: FileText },
  [ROUTES.stats]: { key: 'stats', icon: ChartColumn },
  [ROUTES.settings]: { key: 'settings', icon: SlidersHorizontal },
};

const TAB_DIR_CLEAR_MS = 300;

/** Kolejność z `TAB_PATHS` (ta sama, której używa gest przesunięcia). */
const ITEMS = TAB_PATHS.map((to) => ({ to, ...ITEM[to] }));

// Etykiety mają stałe 13 px (bez skali tekstu): pasek nie może rosnąć razem ze skalą,
// a 13 px to minimum czytelności.
// Kliknięcie animuje View Transition (Task 12): kierunek w `html[data-tab-dir]` ustawiany
// przed nawigacją; pasek ma własne `view-transition-name`, więc stoi w miejscu. Przy
// „Spokojnym widoku”/`prefers-reduced-motion` i na bieżącej zakładce — bez przejścia.
export function NavBar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const reduced = useMotionReduced();
  const current = tabIndexOf(pathname);
  // po przejściu (220 ms) kierunek znika — inne View Transition nie dziedziczą przesunięcia
  useEffect(() => {
    const t = setTimeout(() => {
      delete document.documentElement.dataset['tabDir'];
    }, TAB_DIR_CLEAR_MS);
    return () => {
      clearTimeout(t);
    };
  }, [pathname]);
  return (
    <nav
      aria-label={t('nav.label')}
      className={cn(
        '[view-transition-name:nav]',
        'bg-surface border-hairline fixed z-10 border shadow-sm',
        // mobile: pływający dolny pasek
        'right-1 bottom-[max(0.25rem,env(safe-area-inset-bottom))] left-1 rounded-nav p-0.5',
        // ≥ 840 px: pionowy pasek po lewej
        'min-[840px]:inset-y-3 min-[840px]:right-auto min-[840px]:left-3 min-[840px]:w-24 min-[840px]:bottom-3 min-[840px]:p-2',
      )}
    >
      <ul className="grid grid-cols-5 gap-0 min-[840px]:grid-cols-1 min-[840px]:content-start">
        {ITEMS.map(({ key, to, icon: Icon }, i) => (
          <li key={key} className="min-w-0">
            <NavLink
              to={to}
              end={to === ROUTES.today}
              viewTransition={!reduced && current !== i}
              onClick={() => {
                document.documentElement.dataset['tabDir'] = tabDirection(pathname, i);
              }}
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
