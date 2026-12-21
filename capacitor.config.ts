import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sanyachae.ai',
  appName: '산야채 AI',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
