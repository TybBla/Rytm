import { Outlet } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { NavBar } from './NavBar';
import { UpdatePrompt } from './UpdatePrompt';

export function AppLayout() {
  return (
    <div className="relative z-[1] min-h-dvh">
      <NavBar />
      <Toaster position="top-center" />
      <UpdatePrompt />
      <main
        className={
          'mx-auto w-full max-w-3xl px-4 pt-6 ' +
          'pb-[calc(6.5rem+env(safe-area-inset-bottom))] ' +
          'min-[840px]:pr-6 min-[840px]:pb-6 min-[840px]:pl-32'
        }
      >
        <Outlet />
      </main>
    </div>
  );
}
