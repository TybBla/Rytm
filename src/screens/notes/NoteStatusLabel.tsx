import { Shrub, Sprout, TreeDeciduous, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { NoteStatus } from '@/data/schemas';

const ICONS: Record<NoteStatus, LucideIcon> = {
  seedling: Sprout,
  shrub: Shrub,
  tree: TreeDeciduous,
};

/** Status notatki: ikona + słowo (stan nigdy tylko kolorem). */
export function NoteStatusLabel({ status, size = 16 }: { status: NoteStatus; size?: number }) {
  const { t } = useTranslation();
  const Icon = ICONS[status];
  return (
    <span className="text-muted inline-flex items-center gap-1 whitespace-nowrap">
      <Icon aria-hidden size={size} />
      <span>{t(`notes.status.${status}`)}</span>
    </span>
  );
}
