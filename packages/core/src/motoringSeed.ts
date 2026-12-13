import { addDays, MotoringService, type MotoringSeed } from './motoring';
import type { PeyaService } from './service';

/**
 * Sample insurers, vehicles, licences and fines for the demo. Insurer names
 * are made up and prices are illustrative, not any insurer's or the road
 * traffic authority's real tariff.
 */
export function sampleMotoring(now: () => Date = () => new Date()): MotoringSeed {
  const today = now().toISOString().slice(0, 10);
  const d = (days: number) => addDays(today, days);
  return {
    insurers: [
      {
        id: 'ins_chitetezo', name: 'Chitetezo General (sample)', claimsLine: '0999 000 101',
        thirdParty: { motorcycle: 1800000, private_car: 4500000, light_goods: 7000000, minibus: 14000000, heavy_goods: 16000000 },
        comprehensiveBps: 450, comprehensiveMin: 15000000, excessBps: 1000, excessMin: 5000000,
        rideMonthly: 250000, rideSumInsured: 100000000, parcelBps: 150, parcelMin: 50000,
      },
      {
        id: 'ins_nyanja', name: 'Nyanja Assurance (sample)', claimsLine: '0888 000 202',
        thirdParty: { motorcycle: 2000000, private_car: 4800000, light_goods: 6800000, minibus: 13500000, heavy_goods: 17000000 },
        comprehensiveBps: 400, comprehensiveMin: 18000000, excessBps: 1000, excessMin: 7500000,
        rideMonthly: 300000, rideSumInsured: 150000000, parcelBps: 120, parcelMin: 80000,
      },
      {
        id: 'ins_mulanje', name: 'Mulanje Mutual (sample)', claimsLine: '0999 000 303',
        thirdParty: { motorcycle: 1650000, private_car: 4300000, light_goods: 7200000, minibus: 14500000, heavy_goods: 15500000 },
        comprehensiveBps: 500, comprehensiveMin: 12000000, excessBps: 750, excessMin: 4000000,
        rideMonthly: 200000, rideSumInsured: 75000000, parcelBps: 200, parcelMin: 30000,
      },
    ],
    fees: {
      roadTax: { motorcycle: 2500000, private_car: 6500000, light_goods: 9500000, minibus: 12000000, heavy_goods: 25000000 },
      termBps: { 3: 3000, 6: 5500, 12: 10000 },
      cofInspection: { motorcycle: 1500000, private_car: 3500000, light_goods: 4500000, minibus: 5000000, heavy_goods: 8000000 },
      cofMonths: { motorcycle: 12, private_car: 12, light_goods: 12, minibus: 6, heavy_goods: 6 },
      driverLicence: 3000000,
      driverLicenceYears: 5,
      inspectionStations: ['Lilongwe, Kanengo testing station', 'Blantyre, Chichiri testing station', 'Mzuzu testing station', 'Zomba testing station'],
    },
    vehicles: [
      { id: 'veh_ll4821', ownerId: 'usr_thandiwe', plate: 'LL 4821', make: 'Toyota', model: 'Corolla', year: 2014, vehicleClass: 'private_car', value: 1200000000, roadTaxExpiry: d(12), cofExpiry: d(-5) },
      { id: 'veh_bt7720', ownerId: 'usr_thandiwe', plate: 'BT 7720', make: 'Honda', model: 'Fit', year: 2012, vehicleClass: 'private_car', value: 750000000, roadTaxExpiry: d(200), cofExpiry: d(95) },
      { id: 'veh_ll1190', ownerId: 'usr_james', plate: 'LL 1190', make: 'Bajaj', model: 'Boxer 150', year: 2021, vehicleClass: 'motorcycle', value: 220000000, roadTaxExpiry: d(40), cofExpiry: d(150) },
      { id: 'veh_ka552', ownerId: 'usr_chisomo', plate: 'KA 552', make: 'Toyota', model: 'Hiace', year: 2010, vehicleClass: 'minibus', value: 1500000000, roadTaxExpiry: d(-3), cofExpiry: d(25) },
    ],
    licences: [
      { ownerId: 'usr_thandiwe', number: 'DL-0482913', classes: ['B'], expiry: d(45) },
      { ownerId: 'usr_james', number: 'DL-0719244', classes: ['A'], expiry: d(700) },
      { ownerId: 'usr_chisomo', number: 'DL-0350067', classes: ['B', 'C1', 'D1'], expiry: d(20) },
    ],
    policies: [
      { ownerId: 'usr_thandiwe', insurerId: 'ins_chitetezo', insurerName: 'Chitetezo General (sample)', cover: 'comprehensive', vehicleId: 'veh_ll4821', plate: 'LL 4821', start: d(-345), end: d(20), premium: 54000000, sumInsured: 1200000000 },
      { ownerId: 'usr_thandiwe', insurerId: 'ins_mulanje', insurerName: 'Mulanje Mutual (sample)', cover: 'third_party', vehicleId: 'veh_bt7720', plate: 'BT 7720', start: d(-84), end: d(6), premium: 1290000 },
      { ownerId: 'usr_james', insurerId: 'ins_nyanja', insurerName: 'Nyanja Assurance (sample)', cover: 'third_party', vehicleId: 'veh_ll1190', plate: 'LL 1190', start: d(-100), end: d(265), premium: 2000000 },
    ],
    fines: [
      { reference: 'TF-26-004512', plate: 'LL 4821', offence: 'Speeding: 72 km/h in a 50 km/h zone', location: 'Kenyatta Drive, Lilongwe', issuedAt: `${d(-9)}T08:14:00Z`, dueDate: d(21), amount: 2000000, status: 'unpaid' },
      { reference: 'TF-26-004877', plate: 'LL 4821', offence: 'No warning triangles in the vehicle', location: 'M1 roadblock, Kanengo', issuedAt: `${d(-3)}T15:40:00Z`, dueDate: d(27), amount: 1000000, status: 'unpaid' },
      { reference: 'TF-26-003301', plate: 'BT 7720', offence: 'Parking in a no-parking zone', location: 'Victoria Avenue, Blantyre', issuedAt: `${d(-60)}T11:02:00Z`, dueDate: d(-30), amount: 500000, status: 'paid' },
      { reference: 'TF-26-005020', plate: 'KA 552', offence: 'Carrying passengers over the licensed number', location: 'Area 25 junction, Lilongwe', issuedAt: `${d(-2)}T07:30:00Z`, dueDate: d(28), amount: 3000000, status: 'unpaid' },
    ],
  };
}

export function createDemoMotoring(svc: PeyaService, now: () => Date = () => new Date()): MotoringService {
  return new MotoringService(svc, sampleMotoring(now), now);
}
