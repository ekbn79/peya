import type { CapacitorConfig } from '@capacitor/cli';

// Android shell for MobiPeya Community Space, a separate app from MobiPeya
// (its own package, name and icon). It signs in with the same MobiPeya account.
const config: CapacitorConfig = {
  appId: 'mw.mobipeya.community',
  appName: 'Community Space',
  webDir: 'dist',
  backgroundColor: '#0B1016',
  android: {
    allowMixedContent: false,
  },
};

export default config;
