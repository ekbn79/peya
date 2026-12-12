import type { CapacitorConfig } from '@capacitor/cli';

// Android app shell around the web build in dist/. The app ships its files
// inside the APK, so it opens offline; with no VITE_API_URL at build time it
// runs in demo mode on sample data.
const config: CapacitorConfig = {
  appId: 'mw.mobipeya.app',
  appName: 'MobiPeya',
  webDir: 'dist',
  backgroundColor: '#0B1016',
  android: {
    allowMixedContent: false,
  },
};

export default config;
