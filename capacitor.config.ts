import type {} from '@capgo/capacitor-updater';
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.turbiocity.argentina1810',
  appName: '1810 Argentina',
  webDir: '.tmp/mobile',
  ios: { contentInset: 'always', includePlugins: ['@sentry/capacitor', '@capgo/capacitor-updater'] },
  plugins: {
    SystemBars: { hidden: true },
    CapacitorUpdater: {
      autoUpdate: false, statsUrl: '', channelUrl: '', updateUrl: '',
      appReadyTimeout: 60000, resetWhenUpdate: true, autoDeleteFailed: true,
    },
  },
  backgroundColor: '#14110f',
};

export default config;
