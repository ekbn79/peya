import { createDemoService, MotoringService, sampleMotoring, SampleRateProvider } from '@peya/core';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 8080);
const service = await createDemoService();
const app = createApp({
  service,
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  merchantPin: process.env.MERCHANT_PIN,
  fleetPin: process.env.FLEET_PIN,
  deviceKey: process.env.DEVICE_KEY,
  // Signs the QR codes on insurance certificates and road traffic receipts.
  motoring: new MotoringService(service, { ...sampleMotoring(), verifySecret: process.env.VERIFY_SECRET }),
});

// Refresh rates every hour. Swap SampleRateProvider for a real feed.
const provider = new SampleRateProvider();
setInterval(() => {
  provider.getRates().then((sheet) => service.setRates(sheet)).catch((e) => console.error(JSON.stringify({ level: 'error', msg: 'rate refresh failed', error: String(e) })));
}, 60 * 60 * 1000).unref();

app.listen(port, () => {
  console.log(JSON.stringify({ level: 'info', msg: 'peya api listening', port }));
});
