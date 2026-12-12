import type { FleetOptions } from './fleet';
import type { Asset } from './assets';
import type { OrderOptions } from './orders';
import type { RideOptions } from './rides';

/**
 * Sample drivers, pickup places, fleets and trackers for Lilongwe and
 * Blantyre. Every person and company is made up; coordinates are approximate.
 */

const P = {
  // Lilongwe
  llCentre: { lat: -13.9626, lng: 33.7741 },
  llOldTown: { lat: -13.987, lng: 33.7681 },
  llArea3: { lat: -13.9702, lng: 33.765 },
  llKch: { lat: -13.9897, lng: 33.7836 },
  llAirport: { lat: -13.7894, lng: 33.781 },
  llArea47: { lat: -13.942, lng: 33.752 },
  llArea25: { lat: -13.908, lng: 33.74 },
  llLakeview: { lat: -13.9812, lng: 33.7905 },
  // Blantyre
  btCbd: { lat: -15.7861, lng: 35.0058 },
  btLimbe: { lat: -15.8116, lng: 35.0569 },
  btChichiri: { lat: -15.7945, lng: 35.023 },
  btNdirande: { lat: -15.774, lng: 35.035 },
  btChileka: { lat: -15.6791, lng: 34.974 },
  btMandala: { lat: -15.8, lng: 35.011 },
  btKameza: { lat: -15.762, lng: 34.989 },
  zomba: { lat: -15.3833, lng: 35.3188 },
};

export const SAMPLE_RIDE_PLACES: RideOptions['places'] = [
  { city: 'Lilongwe', name: 'City Centre', ...P.llCentre },
  { city: 'Lilongwe', name: 'Old Town', ...P.llOldTown },
  { city: 'Lilongwe', name: 'Area 3 Market', ...P.llArea3 },
  { city: 'Lilongwe', name: 'Kamuzu Central Hospital', ...P.llKch },
  { city: 'Lilongwe', name: 'Kamuzu International Airport', ...P.llAirport },
  { city: 'Lilongwe', name: 'Area 47', ...P.llArea47 },
  { city: 'Lilongwe', name: 'Lakeview Mall', ...P.llLakeview },
  { city: 'Blantyre', name: 'Blantyre CBD', ...P.btCbd },
  { city: 'Blantyre', name: 'Limbe', ...P.btLimbe },
  { city: 'Blantyre', name: 'Chichiri', ...P.btChichiri },
  { city: 'Blantyre', name: 'Ndirande', ...P.btNdirande },
  { city: 'Blantyre', name: 'Chileka Airport', ...P.btChileka },
  { city: 'Blantyre', name: 'Mandala', ...P.btMandala },
];

const near = (p: { lat: number; lng: number }, dLat: number, dLng: number) => ({ lat: p.lat + dLat, lng: p.lng + dLng });

/** Demo driver who signs in to the app: phone 0999111222, PIN 1234. */
export const DEMO_DRIVER_USER = { id: 'usr_kondwani', name: 'Kondwani P.', phone: '0999111222', network: 'airtel' as const, linked: ['airtel' as const] };

export const SAMPLE_RIDE_OPTIONS: RideOptions = {
  places: SAMPLE_RIDE_PLACES,
  drivers: [
    // Lilongwe
    { id: 'drv_kondwani', accountId: 'usr_kondwani', name: 'Kondwani P.', phone: '0999111222', city: 'Lilongwe', rideClass: 'go', vehicle: { make: 'Toyota', model: 'Corolla', colour: 'Silver', plate: 'LL 4821' }, rating: 4.9, trips: 812, home: near(P.llCentre, 0.004, -0.003), autopilot: false, online: false },
    { id: 'drv_blessings', accountId: 'drv_blessings', name: 'Blessings K.', phone: '0999200301', city: 'Lilongwe', rideClass: 'go', vehicle: { make: 'Toyota', model: 'Vitz', colour: 'Grey', plate: 'LL 5106' }, rating: 4.8, trips: 1290, home: near(P.llCentre, -0.006, 0.005), autopilot: true, online: true },
    { id: 'drv_mphatso', accountId: 'drv_mphatso', name: 'Mphatso C.', phone: '0888200302', city: 'Lilongwe', rideClass: 'kabaza', vehicle: { make: 'Bajaj', model: 'Boxer', colour: 'Red', plate: 'LL 9310' }, rating: 4.7, trips: 2210, home: near(P.llArea3, 0.003, 0.002), autopilot: true, online: true },
    { id: 'drv_grace', accountId: 'drv_grace', name: 'Grace N.', phone: '0999200303', city: 'Lilongwe', rideClass: 'kabaza', vehicle: { make: 'Honda', model: 'Ace', colour: 'Black', plate: 'LL 8840' }, rating: 4.9, trips: 640, home: near(P.llOldTown, 0.004, 0.006), autopilot: true, online: true },
    { id: 'drv_chimwemwe', accountId: 'drv_chimwemwe', name: 'Chimwemwe M.', phone: '0888200304', city: 'Lilongwe', rideClass: 'bicycle', vehicle: { make: 'Phoenix', model: 'Roadster', colour: 'Black', plate: 'Permit LL-K 0412' }, rating: 4.8, trips: 3105, home: near(P.llCentre, 0.002, 0.004), autopilot: true, online: true },
    { id: 'drv_tamanda', accountId: 'drv_tamanda', name: 'Tamanda J.', phone: '0999200305', city: 'Lilongwe', rideClass: 'comfort', vehicle: { make: 'Toyota', model: 'Axio', colour: 'White', plate: 'LL 6627' }, rating: 4.9, trips: 455, home: near(P.llLakeview, -0.003, -0.004), autopilot: true, online: true },
    { id: 'drv_yamikani', accountId: 'drv_yamikani', name: 'Yamikani T.', phone: '0888200306', city: 'Lilongwe', rideClass: 'van', vehicle: { make: 'Toyota', model: 'Noah', colour: 'Blue', plate: 'LL 3019' }, rating: 4.6, trips: 377, home: near(P.llCentre, 0.008, 0.006), autopilot: true, online: true },
    // Blantyre
    { id: 'drv_chikondi', accountId: 'drv_chikondi', name: 'Chikondi L.', phone: '0999200307', city: 'Blantyre', rideClass: 'go', vehicle: { make: 'Toyota', model: 'Corolla', colour: 'White', plate: 'BT 7712' }, rating: 4.8, trips: 980, home: near(P.btCbd, 0.003, 0.004), autopilot: true, online: true },
    { id: 'drv_limbani', accountId: 'drv_limbani', name: 'Limbani S.', phone: '0888200308', city: 'Blantyre', rideClass: 'kabaza', vehicle: { make: 'TVS', model: 'Star', colour: 'Blue', plate: 'BT 5520' }, rating: 4.7, trips: 1802, home: near(P.btChichiri, -0.002, 0.003), autopilot: true, online: true },
    { id: 'drv_fatsani', accountId: 'drv_fatsani', name: 'Fatsani D.', phone: '0999200309', city: 'Blantyre', rideClass: 'kabaza', vehicle: { make: 'Bajaj', model: 'Boxer', colour: 'Black', plate: 'BT 6315' }, rating: 4.8, trips: 920, home: near(P.btLimbe, 0.003, -0.003), autopilot: true, online: true },
    { id: 'drv_pemphero', accountId: 'drv_pemphero', name: 'Pemphero W.', phone: '0888200310', city: 'Blantyre', rideClass: 'bicycle', vehicle: { make: 'Phoenix', model: 'Roadster', colour: 'Green', plate: 'Permit BT-K 0177' }, rating: 4.9, trips: 2650, home: near(P.btCbd, -0.003, 0.002), autopilot: true, online: true },
    { id: 'drv_madalitso', accountId: 'drv_madalitso', name: 'Madalitso G.', phone: '0999200311', city: 'Blantyre', rideClass: 'comfort', vehicle: { make: 'Honda', model: 'Fit', colour: 'Maroon', plate: 'BT 2288' }, rating: 4.9, trips: 512, home: near(P.btMandala, 0.002, 0.003), autopilot: true, online: true },
    { id: 'drv_takondwa', accountId: 'drv_takondwa', name: 'Takondwa F.', phone: '0888200312', city: 'Blantyre', rideClass: 'van', vehicle: { make: 'Nissan', model: 'Caravan', colour: 'White', plate: 'BT 9041' }, rating: 4.7, trips: 301, home: near(P.btChichiri, 0.005, -0.004), autopilot: true, online: true },
  ],
};

export const SAMPLE_FLEET_OPTIONS: FleetOptions = {
  orgs: [
    { id: 'flt_kwacha', name: 'Kwacha Wheels Car Hire', city: 'Blantyre', kind: 'car_hire', plan: { name: 'Fleet Track', perVehicleMonth: 1500000 } },
    { id: 'flt_lakeshore', name: 'Lakeshore Community Health', city: 'Lilongwe', kind: 'organisation', plan: { name: 'Fleet Track for organisations', perVehicleMonth: 1200000 } },
  ],
  drivers: [
    { id: 'fdr_bt1', orgId: 'flt_kwacha', name: 'Austin M.', phone: '0999300401', licence: 'MW-DL 220431' },
    { id: 'fdr_bt2', orgId: 'flt_kwacha', name: 'Esther B.', phone: '0888300402', licence: 'MW-DL 198877' },
    { id: 'fdr_bt3', orgId: 'flt_kwacha', name: 'Hastings N.', phone: '0999300403', licence: 'MW-DL 240016' },
    { id: 'fdr_bt4', orgId: 'flt_kwacha', name: 'Lusungu K.', phone: '0888300404', licence: 'MW-DL 233590' },
    { id: 'fdr_bt5', orgId: 'flt_kwacha', name: 'Precious Z.', phone: '0999300405', licence: 'MW-DL 251102' },
    { id: 'fdr_ll1', orgId: 'flt_lakeshore', name: 'Dalitso R.', phone: '0999300406', licence: 'MW-DL 187640' },
    { id: 'fdr_ll2', orgId: 'flt_lakeshore', name: 'Ruth H.', phone: '0888300407', licence: 'MW-DL 205518' },
    { id: 'fdr_ll3', orgId: 'flt_lakeshore', name: 'Wongani E.', phone: '0999300408', licence: 'MW-DL 229974' },
  ],
  vehicles: [
    { id: 'veh_bt01', orgId: 'flt_kwacha', plate: 'BT 4410', make: 'Toyota', model: 'Corolla', colour: 'White', kind: 'saloon', deviceId: '356938035640101', speedLimitKph: 60, driverId: 'fdr_bt1', sim: { waypoints: [P.btCbd, P.btChichiri, P.btLimbe, P.btMandala], cruiseKph: 35, parkMin: 15 } },
    { id: 'veh_bt02', orgId: 'flt_kwacha', plate: 'BT 8812', make: 'Toyota', model: 'Fortuner', colour: 'Black', kind: 'suv', deviceId: '356938035640102', speedLimitKph: 80, driverId: 'fdr_bt2', sim: { waypoints: [P.btCbd, P.btKameza, P.btChileka], cruiseKph: 50, parkMin: 25, speeder: true } },
    { id: 'veh_bt03', orgId: 'flt_kwacha', plate: 'BT 2235', make: 'Toyota', model: 'Hilux', colour: 'Silver', kind: 'pickup', deviceId: '356938035640103', speedLimitKph: 80, driverId: 'fdr_bt3', sim: { waypoints: [P.btCbd, P.zomba], cruiseKph: 72, parkMin: 40, speeder: true } },
    { id: 'veh_bt04', orgId: 'flt_kwacha', plate: 'BT 6603', make: 'Honda', model: 'Fit', colour: 'Blue', kind: 'saloon', deviceId: '356938035640104', speedLimitKph: 50, sim: { waypoints: [P.btNdirande, P.btCbd, P.btMandala], cruiseKph: 28, parkMin: 10 } },
    { id: 'veh_bt05', orgId: 'flt_kwacha', plate: 'BT 3377', make: 'Toyota', model: 'HiAce', colour: 'White', kind: 'minibus', deviceId: '356938035640105', speedLimitKph: 60, driverId: 'fdr_bt4', sim: { waypoints: [P.btLimbe, P.btChichiri, P.btKameza], cruiseKph: 32, parkMin: 20 } },
    { id: 'veh_ll01', orgId: 'flt_lakeshore', plate: 'LL 1204', make: 'Toyota', model: 'Land Cruiser', colour: 'White', kind: 'ambulance', deviceId: '356938035640201', speedLimitKph: 70, driverId: 'fdr_ll1', sim: { waypoints: [P.llArea3, P.llKch, P.llOldTown, P.llCentre], cruiseKph: 38, parkMin: 20 } },
    { id: 'veh_ll02', orgId: 'flt_lakeshore', plate: 'LL 7781', make: 'Toyota', model: 'Hilux', colour: 'White', kind: 'pickup', deviceId: '356938035640202', speedLimitKph: 80, driverId: 'fdr_ll2', sim: { waypoints: [P.llCentre, P.llArea25, P.llAirport], cruiseKph: 55, parkMin: 30, speeder: true } },
    { id: 'veh_ll03', orgId: 'flt_lakeshore', plate: 'LL 5530', make: 'Mitsubishi', model: 'Pajero', colour: 'Green', kind: 'suv', deviceId: '356938035640203', speedLimitKph: 60, driverId: 'fdr_ll3', sim: { waypoints: [P.llCentre, P.llArea47, P.llArea25], cruiseKph: 35, parkMin: 20 } },
  ],
  geofences: [
    { id: 'geo_bt_city', orgId: 'flt_kwacha', name: 'Blantyre city area', center: { lat: -15.79, lng: 35.02 }, radiusM: 11000, rule: 'stay_inside' },
    { id: 'geo_bt_limbe', orgId: 'flt_kwacha', name: 'Limbe market no-parking zone', center: P.btLimbe, radiusM: 500, rule: 'keep_out' },
    { id: 'geo_ll_city', orgId: 'flt_lakeshore', name: 'Lilongwe city area', center: { lat: -13.96, lng: 33.77 }, radiusM: 12000, rule: 'stay_inside' },
  ],
};

/** Opening balances for the demo driver and the fleet accounts (MWK minor units). */
export const MOBILITY_OPENING_BALANCES: Array<[string, Asset, number]> = [
  ['usr_kondwani', 'MWK', 3500000],
  ['flt_kwacha', 'MWK', 50000000],
  ['flt_lakeshore', 'MWK', 30000000],
];

const outlet = (shopId: string, shopName: string, city: string, name: string, p: { lat: number; lng: number }) => ({ shopId, shopName, city, name, ...p });
const item = (shopId: string, id: string, name: string, mwk: number, size: 'small' | 'medium' | 'large' = 'small') => ({ id, shopId, name, price: mwk * 100, size });

/** Sample catalogues for the online shops already listed in the app. Prices in MWK are made up. */
export const SAMPLE_ORDER_OPTIONS: OrderOptions = {
  outlets: [
    outlet('shop_kwacha', 'Kwacha Market', 'Lilongwe', 'Area 3', { lat: -13.9695, lng: 33.7662 }),
    outlet('shop_kwacha', 'Kwacha Market', 'Blantyre', 'Chichiri', { lat: -15.7935, lng: 35.0215 }),
    outlet('shop_techhub', 'TechHub MW', 'Blantyre', 'Blantyre CBD', { lat: -15.7855, lng: 35.0049 }),
    outlet('shop_techhub', 'TechHub MW', 'Lilongwe', 'City Centre', { lat: -13.9611, lng: 33.7752 }),
    outlet('shop_farmfresh', 'FarmFresh Online', 'Lilongwe', 'Old Town', { lat: -13.9861, lng: 33.7694 }),
    outlet('shop_farmfresh', 'FarmFresh Online', 'Blantyre', 'Limbe', { lat: -15.8101, lng: 35.0552 }),
    outlet('shop_chitenje', 'Chitenje Co.', 'Blantyre', 'Limbe', { lat: -15.8122, lng: 35.0581 }),
    outlet('shop_chitenje', 'Chitenje Co.', 'Lilongwe', 'Old Town', { lat: -13.9877, lng: 33.7671 }),
  ],
  items: [
    item('shop_kwacha', 'itm_rice5', 'Rice, 5 kg', 12500, 'medium'),
    item('shop_kwacha', 'itm_oil2', 'Cooking oil, 2 L', 9800),
    item('shop_kwacha', 'itm_sugar2', 'Sugar, 2 kg', 5600),
    item('shop_kwacha', 'itm_bread', 'Bread, sliced loaf', 1800),
    item('shop_kwacha', 'itm_eggs', 'Eggs, tray of 30', 7500, 'medium'),
    item('shop_kwacha', 'itm_flour', 'Maize flour, 10 kg', 11000, 'medium'),
    item('shop_techhub', 'itm_charger', 'Phone charger, USB-C', 8500),
    item('shop_techhub', 'itm_earphones', 'Earphones', 6000),
    item('shop_techhub', 'itm_powerbank', 'Power bank, 20,000 mAh', 25000),
    item('shop_techhub', 'itm_solar', 'Solar lamp kit', 38000, 'medium'),
    item('shop_techhub', 'itm_tv32', 'TV, 32 inch', 285000, 'large'),
    item('shop_farmfresh', 'itm_tomatoes', 'Tomatoes, 1 kg', 2500),
    item('shop_farmfresh', 'itm_potatoes', 'Irish potatoes, 5 kg', 6000, 'medium'),
    item('shop_farmfresh', 'itm_bananas', 'Bananas, bunch', 3000),
    item('shop_farmfresh', 'itm_chicken', 'Whole chicken', 11000),
    item('shop_farmfresh', 'itm_greens', 'Mustard greens, bundle', 800),
    item('shop_chitenje', 'itm_chitenje', 'Chitenje fabric, 2 m', 9000),
    item('shop_chitenje', 'itm_shirt', 'Print shirt', 15000),
    item('shop_chitenje', 'itm_bag', 'Woven tote bag', 18000),
  ],
};
