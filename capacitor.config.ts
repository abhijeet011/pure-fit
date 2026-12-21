import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.abhijeet011.purefit',
  appName: 'Pure Fit',
  webDir: 'dist/pure-fit/browser',
  server: {
    // Serve the app as https://abhijeet011.github.io inside the phone.
    // YouTube checks which website a video is embedded on; a normal web address
    // avoids "Error 153 - Video player configuration error" in the in-app player.
    androidScheme: 'https',
    hostname: 'abhijeet011.github.io',
  },
};

export default config;
