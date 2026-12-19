import { useSettings } from '@/app/hooks';
import { TodayView } from './today/TodayView';

export function TodayScreen() {
  const settings = useSettings();
  if (settings === undefined) return null;
  return <TodayView settings={settings} />;
}
