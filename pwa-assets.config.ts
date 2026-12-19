import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    // tło ikon jest już w source.svg (zaokrąglony kwadrat na polu), bez dodatkowego dopełnienia
    maskable: {
      ...minimal2023Preset.maskable,
      padding: 0,
      resizeOptions: { background: '#55735A' },
    },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#55735A' } },
  },
  images: ['public/icons/source.svg'],
});
