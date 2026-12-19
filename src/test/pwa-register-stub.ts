// Zaślepka modułu wirtualnego vite-plugin-pwa — w testach zawsze podmieniana przez vi.mock.
type Flag = [boolean, (value: boolean) => void];

export function useRegisterSW(): {
  needRefresh: Flag;
  offlineReady: Flag;
  updateServiceWorker: (reload?: boolean) => Promise<void>;
} {
  return {
    needRefresh: [false, () => undefined],
    offlineReady: [false, () => undefined],
    updateServiceWorker: () => Promise.resolve(),
  };
}
