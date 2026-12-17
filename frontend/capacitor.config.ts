import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.unidining.mealapp',
  appName: 'UniDining Pro',
  webDir: 'out',
  server: {
    androidScheme: 'https',
    cleartext: true,
    // Note: To enable Instant Over-The-Air Web Updates directly from your server without waiting for Play Store reviews,
    // uncomment and set your live domain:
    // url: 'https://your-unidining-domain.com',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0f172a',
    },
  },
};

export default config;
