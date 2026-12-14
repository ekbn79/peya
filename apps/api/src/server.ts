import { createDemoService, MotoringService, sampleMotoring, SampleRateProvider, sampleSocial, SocialService } from '@peya/core';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 8080);
const service = await createDemoService();
const app = createApp({
  service,
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  merchantPin: process.env.MERCHANT_PIN,
  fleetPin: process.env.FLEET_PIN,
  deviceKey: process.env.DEVICE_KEY,
  // Sample money for each new sign-up (MWK 50,000 by default) while the API runs on sample data.
  signupCredit: Number(process.env.SIGNUP_CREDIT_TAMBALA ?? 5_000_000),
  // Signs the QR codes on insurance certificates and road traffic receipts.
  motoring: new MotoringService(service, { ...sampleMotoring(), verifySecret: process.env.VERIFY_SECRET }),
  // Ticheze Malawi. No email sender is wired up yet, so business page codes are shown in the app
  // unless SHOW_EMAIL_CODES=false (set that once codes go out by email).
  social: new SocialService(service, { ...sampleSocial(), revealCodes: process.env.SHOW_EMAIL_CODES !== 'false' }),
  // Community spaces. DESK_KEY lets the Ticheze Malawi desk approve national announcements.
  // COMMUNITY_DEMO_REVIEW=false removes the "simulate review" buttons once a real desk and councils check things.
  deskKey: process.env.DESK_KEY,
  demoReview: process.env.COMMUNITY_DEMO_REVIEW !== 'false',
});

// Refresh rates every hour. Swap SampleRateProvider for a real feed.
const provider = new SampleRateProvider();
setInterval(() => {
  provider.getRates().then((sheet) => service.setRates(sheet)).catch((e) => console.error(JSON.stringify({ level: 'error', msg: 'rate refresh failed', error: String(e) })));
}, 60 * 60 * 1000).unref();

app.listen(port, () => {
  console.log(JSON.stringify({ level: 'info', msg: 'peya api listening', port }));
});
