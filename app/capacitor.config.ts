import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.mpenn114.betterscroll',
  appName: 'Better Scroll',
  webDir: 'dist',
  plugins: {
    // Edge-to-edge: the page uses viewport-fit=cover and pads itself with
    // var(--safe-area-inset-*, env(safe-area-inset-*)). Older WebViews are padded natively.
    SystemBars: { insetsHandling: 'css', style: 'DEFAULT', initialViewportFitValueHint: 'cover' },
  },
};

export default config;
