import { DISCOVER_MERCHANTS } from './discover';
import { SampleRateProvider } from './forex';
import type { OnlineShop, Place } from './places';
import { PeyaService, type ServiceOptions } from './service';
import { SAMPLE_TARIFF_MWK } from './tariff';
import { DEMO_DRIVER_USER, MOBILITY_OPENING_BALANCES, SAMPLE_FLEET_OPTIONS, SAMPLE_ORDER_OPTIONS, SAMPLE_RIDE_OPTIONS } from './seed-mobility';

/**
 * Sample people, merchants, places and balances for the demo. Every name is
 * made up. Demo PIN for all users: 1234.
 */
export const DEMO_PIN = '1234';

export const SAMPLE_PLACES: Place[] = [
  { id: 'pl_capital_plaza', name: 'Capital Plaza Shopping Centre', kind: 'shopping_centre', lat: -13.9571, lng: 33.7802, hours: '08:00 to 20:00', note: '42 MobiPeya merchants' },
  { id: 'pl_lakeview', name: 'Lakeview Mall', kind: 'shopping_centre', lat: -13.9812, lng: 33.7905, hours: '09:00 to 21:00', note: '28 MobiPeya merchants' },
  { id: 'pl_area3_market', name: 'Area 3 Market', kind: 'shopping_centre', lat: -13.9702, lng: 33.7650, hours: '06:00 to 18:00', note: 'Open-air market, QR at most stalls' },
  { id: 'pl_fresh_mart', name: 'Capital Fresh Mart', kind: 'merchant', lat: -13.9580, lng: 33.7795, hours: '07:00 to 21:00', note: 'Groceries' },
  { id: 'pl_agent_1187', name: 'MobiPeya agent 1187, Area 3', kind: 'agent', lat: -13.9690, lng: 33.7662, hours: '07:00 to 19:00', note: 'Cash in and out' },
  { id: 'pl_agent_2204', name: 'MobiPeya agent 2204, City Centre', kind: 'agent', lat: -13.9634, lng: 33.7748, hours: 'Open 24 hours', note: 'Cash in and out' },
];

export const SAMPLE_SHOPS: OnlineShop[] = [
  { id: 'shop_kwacha', name: 'Kwacha Market', category: 'Groceries, delivery', url: 'https://example.com/kwacha-market' },
  { id: 'shop_techhub', name: 'TechHub MW', category: 'Phones, electronics', url: 'https://example.com/techhub' },
  { id: 'shop_farmfresh', name: 'FarmFresh Online', category: 'Produce from farms', url: 'https://example.com/farmfresh' },
  { id: 'shop_chitenje', name: 'Chitenje Co.', category: 'Fashion, fabrics', url: 'https://example.com/chitenje' },
];

export async function sampleOptions(now: () => Date = () => new Date()): Promise<ServiceOptions> {
  return {
    tariff: SAMPLE_TARIFF_MWK,
    rates: await new SampleRateProvider(100, now).getRates(),
    now,
    users: [
      { id: 'usr_thandiwe', name: 'Thandiwe M.', phone: '0991234567', network: 'airtel', linked: ['airtel', 'card'], pin: DEMO_PIN },
      { id: 'usr_chisomo', name: 'Chisomo B.', phone: '0881234567', network: 'tnm', linked: ['tnm'], pin: DEMO_PIN },
      { id: 'usr_james', name: 'James P.', phone: '0997654321', network: 'airtel', linked: ['airtel'], pin: DEMO_PIN },
      { ...DEMO_DRIVER_USER, pin: DEMO_PIN },
    ],
    rides: SAMPLE_RIDE_OPTIONS,
    fleet: SAMPLE_FLEET_OPTIONS,
    orders: SAMPLE_ORDER_OPTIONS,
    merchants: [
      { id: 'mch_freshmart', name: 'Capital Fresh Mart', city: 'Lilongwe', mcc: '5411', settlementAccount: 'Bank account ending 0931' },
      { id: 'mch_techhub', name: 'TechHub MW', city: 'Blantyre', mcc: '5732', settlementAccount: 'Bank account ending 5520' },
      // Lodge, clinic, school, tours and events that take payment from the Ticheze Malawi website.
      ...DISCOVER_MERCHANTS,
    ],
    agents: [
      { id: 'agt_1187', name: 'Agent 1187, Area 3', city: 'Lilongwe' },
      { id: 'agt_2204', name: 'Agent 2204, City Centre', city: 'Lilongwe' },
    ],
    places: SAMPLE_PLACES,
    shops: SAMPLE_SHOPS,
    openingBalances: [
      ['usr_thandiwe', 'MWK', 24856000],
      ['usr_thandiwe', 'USDC', 25000000],
      ['usr_thandiwe', 'ETH', 1500000],
      ['usr_chisomo', 'MWK', 5000000],
      ['usr_james', 'MWK', 12000000],
      ['agt_1187', 'MWK', 200000000],
      ['agt_2204', 'MWK', 150000000],
      ['sys:crypto-desk', 'MWK', 5000000000],
      ['sys:crypto-desk', 'USDC', 100000000000],
      ['sys:crypto-desk', 'USDT', 100000000000],
      ['sys:crypto-desk', 'ETH', 5000000000],
      ...MOBILITY_OPENING_BALANCES,
      // Opening equity so the ledger balances per asset.
      ['sys:opening-equity', 'MWK', -(24856000 + 5000000 + 12000000 + 200000000 + 150000000 + 5000000000 + MOBILITY_OPENING_BALANCES.reduce((a, [, , n]) => a + n, 0))],
      ['sys:opening-equity', 'USDC', -(25000000 + 100000000000)],
      ['sys:opening-equity', 'USDT', -100000000000],
      ['sys:opening-equity', 'ETH', -(1500000 + 5000000000)],
    ],
  };
}

/** A ready-to-use service with sample data and a few of today's sales. */
export async function createDemoService(now: () => Date = () => new Date()): Promise<PeyaService> {
  const svc = new PeyaService(await sampleOptions(now));
  const qr = svc.merchantQr('mch_freshmart');
  svc.payQr('usr_james', qr, { amount: 420000, source: 'airtel' });
  svc.payQr('usr_chisomo', qr, { amount: 315000, source: 'tnm' });
  svc.payQr('usr_thandiwe', qr, { amount: 845000 });
  svc.sendToPhone('usr_chisomo', '0991234567', 2000000);
  return svc;
}
