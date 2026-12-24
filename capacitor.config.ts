import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nepalipatro.app',
  appName: 'Nepali Patro',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#FAF6EE',
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#FAF6EE',
      showSpinner: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_patro',
      iconColor: '#123104',
    },
  },
};

export default config;
