import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.turbiocity.argentina1810',
  appName: '1810 Argentina',
  webDir: '.tmp/mobile',
  ios: { contentInset: 'always' },
  plugins: { SystemBars: { hidden: true } },
  backgroundColor: '#14110f',
};

export default config;
