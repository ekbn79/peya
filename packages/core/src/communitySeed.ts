import { CommunityService, offset, samplePolice, type Announcement, type Community, type CommunityUpdate, type Member, type Tracker } from './community';
import type { PeyaService } from './service';

/** Sample communities, updates and announcements. Everything here is made up for the demo. */
export function sampleCommunities(now: () => Date = () => new Date()) {
  const t0 = now().getTime();
  const ago = (hours: number) => new Date(t0 - hours * 3_600_000).toISOString();
  const ahead = (days: number) => new Date(t0 + days * 86_400_000).toISOString();

  const forum = (name: string) => ({ name: `${name} Community Policing Forum (sample)`, phone: '0888 000 000', sample: true, note: 'Sample contact for the demo.' });
  const base = { status: 'registered' as const, createdAt: ago(24 * 60), approvedAt: ago(24 * 58) };
  const communities: Community[] = [
    {
      ...base,
      id: 'com_citycentre',
      name: 'City Centre and Area 3',
      kind: 'area',
      district: 'Lilongwe',
      area: 'Lilongwe City, Ward 3',
      center: { lat: -13.9655, lng: 33.7705 },
      radiusKm: 2,
      registeredBy: 'usr_chisomo',
      leaderName: 'Residents committee chair (sample)',
      police: samplePolice('Lilongwe'),
      communityPolicing: forum('City Centre'),
    },
    {
      ...base,
      id: 'com_area25',
      name: 'Area 25 Sector 3',
      kind: 'area',
      district: 'Lilongwe',
      area: 'Lilongwe City, Area 25',
      center: { lat: -13.905, lng: 33.786 },
      radiusKm: 1.5,
      registeredBy: 'smp_grace',
      leaderName: 'Block leader (sample)',
      police: samplePolice('Lilongwe'),
      communityPolicing: forum('Area 25'),
    },
    {
      ...base,
      id: 'com_ndirande',
      name: 'Ndirande Township',
      kind: 'township',
      district: 'Blantyre',
      area: 'Blantyre City, Ndirande',
      center: { lat: -15.768, lng: 35.032 },
      radiusKm: 2.5,
      registeredBy: 'smp_yohane',
      leaderName: 'Township committee chair (sample)',
      police: samplePolice('Blantyre'),
      communityPolicing: forum('Ndirande'),
    },
    {
      ...base,
      id: 'com_katoto',
      name: 'Katoto',
      kind: 'area',
      district: 'Mzimba',
      area: 'Mzuzu City, Katoto',
      center: { lat: -11.452, lng: 34.016 },
      radiusKm: 1.8,
      registeredBy: 'smp_mphatso',
      leaderName: 'Ward councillor (sample)',
      police: samplePolice('Mzimba'),
      communityPolicing: forum('Katoto'),
    },
    {
      ...base,
      id: 'com_mtakataka',
      name: 'Mtakataka Village',
      kind: 'village',
      district: 'Dedza',
      area: 'TA Kachindamoto',
      center: { lat: -14.226, lng: 34.523 },
      radiusKm: 3,
      registeredBy: 'smp_alinafe',
      leaderName: 'Group village head (sample)',
      police: samplePolice('Dedza'),
      communityPolicing: forum('Mtakataka'),
    },
  ];

  const m = (communityId: string, userId: string, name: string, role: Member['role'] = 'member', hours = 24 * 50): Member => ({ communityId, userId, name, role, status: 'active', joinedAt: ago(hours) });
  const members: Member[] = [
    m('com_citycentre', 'usr_chisomo', 'Chisomo B.', 'leader'),
    m('com_citycentre', 'usr_james', 'James P.', 'moderator'),
    m('com_citycentre', 'usr_thandiwe', 'Thandiwe M.', 'member', 24 * 30),
    ...['Kondwani', 'Tamara', 'Mercy', 'Blessings', 'Limbani', 'Esther', 'Yamikani'].map((n, i) => m('com_citycentre', `smp_cc${i}`, `${n} (sample)`)),
    m('com_area25', 'smp_grace', 'Grace (sample)', 'leader'),
    ...['Chikondi', 'Precious', 'Wongani', 'Fatsani'].map((n, i) => m('com_area25', `smp_a25${i}`, `${n} (sample)`)),
    m('com_ndirande', 'smp_yohane', 'Yohane (sample)', 'leader'),
    ...['Madalitso', 'Ruth', 'Gift', 'Tionge', 'Innocent', 'Agness'].map((n, i) => m('com_ndirande', `smp_nd${i}`, `${n} (sample)`)),
    m('com_katoto', 'smp_mphatso', 'Mphatso (sample)', 'leader'),
    ...['Zondiwe', 'Thokozani', 'Luka'].map((n, i) => m('com_katoto', `smp_kt${i}`, `${n} (sample)`)),
    m('com_mtakataka', 'smp_alinafe', 'Alinafe (sample)', 'leader'),
    ...['Dalitso', 'Chimwemwe'].map((n, i) => m('com_mtakataka', `smp_mt${i}`, `${n} (sample)`)),
  ];

  let n = 0;
  const u = (
    communityId: string,
    authorId: string,
    authorName: string,
    hours: number,
    p: Pick<CommunityUpdate, 'category' | 'severity' | 'title' | 'text'> & Partial<CommunityUpdate>,
  ): CommunityUpdate => ({ id: `upd_s${++n}`, communityId, authorId, authorName, createdAt: ago(hours), confirmations: [], national: 'none', ...p });

  const updates: CommunityUpdate[] = [
    u('com_citycentre', 'smp_cc0', 'Kondwani (sample)', 1.5, {
      category: 'fuel', severity: 'important', place: 'City Centre filling station (sample)',
      title: 'Petrol and diesel at the City Centre station',
      text: 'A tanker arrived this morning. Queue is about 30 cars now. They say there is enough until evening.',
      confirmations: ['smp_cc1', 'smp_cc3'],
    }),
    u('com_citycentre', 'smp_cc2', 'Mercy (sample)', 5, {
      category: 'outbreak', severity: 'critical', place: 'Area 3 market',
      title: 'Cholera cases reported near Area 3 market',
      text: 'The health centre says some people were treated for cholera this week. Boil or chlorinate drinking water and wash hands with soap.',
      confirmations: ['smp_cc4', 'smp_cc5'], national: 'proposed',
    }),
    u('com_citycentre', 'usr_james', 'James P.', 9, {
      category: 'security', severity: 'important', place: 'Bus depot',
      title: 'Phone snatching near the bus depot after dark',
      text: 'Two phones were snatched this week after 7 pm. Community policing will patrol from Friday. Walk in groups and keep phones away.',
      confirmations: ['smp_cc0', 'smp_cc6', 'usr_chisomo'],
    }),
    u('com_citycentre', 'usr_chisomo', 'Chisomo B.', 20, {
      category: 'utilities', severity: 'info',
      title: 'Water off on Tuesday, 8:00 to 14:00',
      text: 'The water board is repairing a pipe on the main road. Fill containers on Monday night.',
    }),
    u('com_citycentre', 'smp_cc5', 'Esther (sample)', 26, {
      category: 'education', severity: 'info', place: 'Area 3 Primary School (sample)',
      title: 'Parents meeting on Saturday at 9:00',
      text: 'The school committee will talk about the feeding programme and exam dates. All parents welcome.',
    }),
    u('com_citycentre', 'smp_cc1', 'Tamara (sample)', 30, {
      category: 'event', severity: 'info', place: 'Community hall',
      title: 'Clean-up day on Saturday from 7:00',
      text: 'Bring hoes and sacks. The committee gives water and lunch. Let us clear the drains before the rains.',
    }),
    u('com_citycentre', 'smp_cc3', 'Blessings (sample)', 40, {
      category: 'market', severity: 'info', place: 'Area 3 market',
      title: 'Tomatoes MWK 1,500 a pail this week',
      text: 'Prices went down at the market. Maize flour still MWK 1,200 a kilo. Fish from Salima on Thursday.',
    }),
    u('com_citycentre', 'smp_cc6', 'Esther (sample)', 50, {
      category: 'lost_found', severity: 'info',
      title: 'Found: a school bag with books',
      text: 'Found near the church gate. Name inside is Chikumbutso. Collect at the community hall office.',
    }),
    u('com_area25', 'smp_a250', 'Chikondi (sample)', 3, {
      category: 'utilities', severity: 'important',
      title: 'Power out in Sector 3 since 6:00',
      text: 'ESCOM team is on site, they said a transformer is being replaced. Expected back after lunch.',
    }),
    u('com_area25', 'smp_grace', 'Grace (sample)', 28, {
      category: 'security', severity: 'info',
      title: 'Neighbourhood watch meeting on Thursday',
      text: 'We are adding two more night patrol teams. Volunteers please come to the meeting at 17:00.',
    }),
    u('com_ndirande', 'smp_nd0', 'Madalitso (sample)', 2, {
      category: 'fuel', severity: 'important',
      title: 'No fuel at the two stations on the main road',
      text: 'Both stations are dry since yesterday. Minibus fares went up. Check before you queue.',
    }),
    u('com_katoto', 'smp_kt0', 'Zondiwe (sample)', 6, {
      category: 'event', severity: 'info',
      title: 'Football tournament final on Sunday',
      text: 'Katoto United plays the final at the school ground at 14:00. Entry MWK 500.',
    }),
  ];

  const announcements: Announcement[] = [
    {
      id: 'ann_s1',
      title: 'Fuel: check before you queue',
      text: 'Several communities report filling stations without fuel while others have supply. Check your community updates before you travel to queue.',
      category: 'fuel', severity: 'important', districts: [],
      source: 'Ticheze Malawi desk, from community updates', publishedAt: ago(4), expiresAt: ahead(5), sample: true,
    },
    {
      id: 'ann_s2',
      title: 'Rainy season: treat drinking water',
      text: 'Boil or chlorinate drinking water, wash hands with soap and go to the nearest health facility early if someone has diarrhoea. Call 998 for an ambulance.',
      category: 'health', severity: 'important', districts: [],
      source: 'Ticheze Malawi desk', confirmedWith: 'District Health Office (sample)', publishedAt: ago(30), expiresAt: ahead(10), sample: true,
    },
    {
      id: 'ann_s3',
      title: 'Power cut in Area 25 Sector 3',
      text: 'Power is out while a transformer is replaced. Expected back this afternoon.',
      category: 'utilities', severity: 'info', districts: ['Lilongwe'],
      source: 'Area 25 Sector 3 community, Lilongwe', publishedAt: ago(2.5), expiresAt: ahead(1), updateId: 'upd_s9', sample: true,
    },
  ];
  updates.find((x) => x.id === 'upd_s9')!.national = 'approved';
  updates.find((x) => x.id === 'upd_s9')!.announcementId = 'ann_s3';

  const home = { lat: -13.9632, lng: 33.7731 };
  const school = { lat: -13.9576, lng: 33.7792 };
  const trackers: Tracker[] = [
    {
      id: 'trk_s1', regNumber: 'MPT-04101', ownerId: 'usr_thandiwe', kind: 'child', label: 'Tiwonge', childAge: 9,
      consent: { relation: 'parent', declaredAt: ago(24 * 20), pairedAt: ago(24 * 20), childNoticeShown: true },
      communityId: 'com_citycentre', status: 'active', pairingCode: '000000',
      safeZones: [{ name: 'Home', center: home, radiusM: 250 }, { name: 'Area 3 Primary School (sample)', center: school, radiusM: 300 }],
      registeredAt: ago(24 * 20),
      sim: { waypoints: [home, offset(home, 0.35, 0.25), school, offset(school, -0.25, 0.3), offset(home, 0.15, -0.1)], kph: 4, restMin: 30 },
    },
    {
      id: 'trk_s2', regNumber: 'MPT-04102', ownerId: 'usr_thandiwe', kind: 'asset', label: 'Red motorbike, MW 4521 (sample)', assetType: 'motorbike',
      communityId: 'com_citycentre', status: 'active', pairingCode: '000000',
      safeZones: [{ name: 'Home', center: home, radiusM: 150 }],
      registeredAt: ago(24 * 12),
      sim: { waypoints: [home, offset(home, 2, 0.6), offset(home, 1.3, -1.8), offset(home, -0.9, -1)], kph: 28, restMin: 90 },
    },
    {
      id: 'trk_s3', regNumber: 'MPT-04103', ownerId: 'usr_thandiwe', kind: 'asset', label: 'Silver Toyota Corolla', assetType: 'car', plate: 'LL 4821',
      communityId: 'com_citycentre', status: 'active', pairingCode: '000000',
      safeZones: [{ name: 'Home', center: home, radiusM: 150 }],
      registeredAt: ago(24 * 6),
      sim: { waypoints: [home, offset(home, -1.6, 1.2), offset(home, -3.2, 0.4), offset(home, -1.4, -1.4)], kph: 32, restMin: 150 },
    },
  ];

  return { communities, members, updates, announcements, trackers };
}

export function createDemoCommunity(svc: PeyaService, now: () => Date = () => new Date()): CommunityService {
  return new CommunityService(svc, sampleCommunities(now), now);
}
