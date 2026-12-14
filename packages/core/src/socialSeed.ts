import type { PeyaService } from './service';
import { SocialService, type SocialProfile, type SocialSeed } from './social';

/**
 * Sample Ticheze Malawi members, business pages, posts and stories. Every
 * name is made up, and prices are illustrative only. Photos are built-in
 * drawings ("scene:<name>") rather than real pictures.
 */
export function sampleSocial(now: () => Date = () => new Date()): SocialSeed {
  const t = now().getTime();
  const ago = (days: number) => new Date(t - days * 24 * 3600_000).toISOString();
  const person = (id: string, handle: string, name: string, district: SocialProfile['district'], bio: string, days: number, hue: number, userId?: string): SocialProfile => ({
    id, kind: 'person', handle, name, district, bio, userId, verifiedBy: 'Malawian mobile number', verified: true, joinedAt: ago(days), hue,
  });
  const business = (id: string, handle: string, name: string, district: SocialProfile['district'], category: string, bio: string, domain: string, days: number, hue: number): SocialProfile => ({
    id, kind: 'business', handle, name, district, bio, businessCategory: category, verifiedBy: `Email at ${domain}`, verified: true, joinedAt: ago(days), hue,
  });

  // An event date about a week out, written the way people write it ("20 December").
  const soon = new Date(t + 6 * 24 * 3600_000);
  const soonText = `${soon.getDate()} ${soon.toLocaleString('en-GB', { month: 'long' })}`;

  return {
    poolBudget: 500_000_000, // MWK 5,000,000 a month in the demo
    poolSponsor: 'MobiPeya and partner businesses (sample)',
    revealCodes: true,
    profiles: [
      person('prf_thandiwe', 'thandiwe.mw', 'Thandiwe M.', 'Lilongwe', 'Lilongwe life, food and good deals.', 40, 168, 'usr_thandiwe'),
      person('prf_chikondi', 'chikondi.mw', 'Chikondi P.', 'Mzimba', 'Maize and soya farmer. Sharing what works on my plot.', 120, 95),
      person('prf_kondwani', 'kondwani.mw', 'Kondwani B.', 'Mangochi', 'Lake shore photos and boat trips.', 90, 200),
      person('prf_tamanda', 'tamanda.mw', 'Tamanda K.', 'Blantyre', 'Market prices every morning from Limbe.', 75, 30),
      person('prf_mphatso', 'mphatso.mw', 'Mphatso N.', 'Zomba', 'Teacher. Exam tips and school news.', 60, 260),
      person('prf_yamikani', 'yamikani.mw', 'Yamikani C.', 'Lilongwe', 'Football on weekends, prices on weekdays.', 50, 320),
      person('prf_alinafe', 'alinafe.mw', 'Alinafe J.', 'Blantyre', 'Nurse. Health reminders for families.', 33, 140),
      // Sample writers in Tumbuka (north) and Yao (south), so the language view in Malawi pulse has data.
      person('prf_wezi', 'wezi.mw', 'Wezi G.', 'Mzimba', 'Mzuzu born and raised. Farming and football.', 80, 20),
      person('prf_mwiza', 'mwiza.mw', 'Mwiza N.', 'Rumphi', 'Tour guide at Nyika and Vwaza.', 70, 60),
      person('prf_tawonga', 'tawonga.mw', 'Tawonga M.', 'Karonga', 'Rice and fish from Karonga.', 65, 80),
      person('prf_aisha', 'aisha.mw', 'Aisha S.', 'Mangochi', 'Tailor in Mangochi town.', 85, 290),
      person('prf_hassan', 'hassan.mw', 'Hassan B.', 'Mangochi', 'Fisherman on the lake.', 95, 230),
      person('prf_zainab', 'zainab.mw', 'Zainab A.', 'Machinga', 'Small shop in Liwonde.', 55, 340),
      business('biz_kwacha', 'kwachamarket.mw', 'Kwacha Market (sample)', 'Lilongwe', 'Groceries', 'Fresh groceries delivered with MobiPeya.', 'kwachamarket.co.mw', 200, 150),
      business('biz_lakeshore', 'lakeshorelodge.mw', 'Lakeshore Lodge (sample)', 'Salima', 'Tourism', 'Rooms and boat trips on the lake.', 'lakeshorelodge.mw', 150, 190),
      business('biz_lilongwelive', 'lilongwelive.mw', 'Lilongwe Live Events (sample)', 'Lilongwe', 'Events', 'Concerts, festivals and shows. Tickets with MobiPeya.', 'lilongwelive.mw', 140, 10),
      business('biz_trails', 'malawitrails.mw', 'Malawi Trails Tours (sample)', 'Zomba', 'Tourism', 'Guided walks on Zomba Plateau and trips to Liwonde.', 'malawitrails.co.mw', 160, 130),
      business('biz_farmfresh', 'farmfresh.mw', 'FarmFresh Online (sample)', 'Dedza', 'Farming', 'Produce straight from farms in Dedza and Ntcheu.', 'farmfresh.co.mw', 180, 110),
    ],
    posts: [
      { authorId: 'prf_chikondi', hoursAgo: 52, district: 'Mzimba', category: 'farming', photos: ['scene:maize'], text: 'Rains came early this week in Mzimba. Planted the first soya rows today, spacing 45 cm. #rainyseason #soya', likes: ['prf_tamanda', 'prf_mphatso', 'prf_yamikani'], comments: [{ authorId: 'prf_mphatso', text: 'Same here in Zomba, the ground is ready.' }] },
      // Chichewa, Tumbuka, Yao and mixed posts (sample text, see scripts/language-samples).
      { authorId: 'prf_thandiwe', hoursAgo: 40, district: 'Lilongwe', category: 'everyday', photos: [], text: 'Moni nonse! Lero ku Lilongwe kukutentha kwambiri, musaiwale kumwa madzi ambiri.', likes: ['prf_yamikani', 'prf_alinafe'], comments: [{ authorId: 'prf_yamikani', text: 'Zoona kwambiri, kuno ku Area 25 kukutentha.' }] },
      { authorId: 'prf_yamikani', hoursAgo: 36, district: 'Lilongwe', category: 'sport', photos: [], text: 'Tiyeni tonse ku Bingu stadium Loweruka, timu yathu ikufuna thandizo lanu.', likes: ['prf_thandiwe'] },
      { authorId: 'biz_kwacha', hoursAgo: 34, district: 'Lilongwe', category: 'business', photos: [], text: 'Zakudya zatsopano zafika ku sitolo yathu. Mutha kulipira ndi MobiPeya QR, zikomo kwambiri.', likes: ['prf_thandiwe', 'prf_yamikani'] },
      { authorId: 'prf_wezi', hoursAgo: 48, district: 'Mzimba', category: 'farming', photos: [], text: 'Vula yamba kuwa ku Mzimba, sono tikunozga minda yithu. Yewo chomene Chiuta!', likes: ['prf_chikondi', 'prf_mwiza'], comments: [{ authorId: 'prf_chikondi', text: 'Enya, ise nase tikulima soya sabata iyi.' }] },
      { authorId: 'prf_mwiza', hoursAgo: 44, district: 'Rumphi', category: 'tourism', photos: [], text: 'Ŵabali, zani muwone Nyika mwezi uno. Ŵanthu ŵanandi ŵakwiza kuwona zebra. #visitmalawi', likes: ['prf_wezi', 'prf_tawonga'] },
      { authorId: 'prf_tawonga', hoursAgo: 42, district: 'Karonga', category: 'everyday', photos: [], text: 'Mpunga ku msika wa Karonga ni ndalama 1500 pa kilo mazuŵa ghano. Vinthu vyadura chomene.', likes: ['prf_wezi'], comments: [{ authorId: 'prf_mwiza', text: 'Nadi, ku Rumphi nako vinthu vyadura chomene.' }] },
      { authorId: 'prf_aisha', hoursAgo: 38, district: 'Mangochi', category: 'business', photos: [], text: 'Moni achinjangu, ngusosa wandu wakusoka nane masengo ga Eid. Tukutogolela mnope.', likes: ['prf_hassan', 'prf_zainab'], comments: [{ authorId: 'prf_hassan', text: 'Elo, wandu wosope akusosa nguwo syambone.' }] },
      { authorId: 'prf_hassan', hoursAgo: 33, district: 'Mangochi', category: 'everyday', photos: [], text: 'Lelo nyanja jili chenene mnope, wandu wosope tukwawula kukuwamba somba.', likes: ['prf_aisha', 'prf_kondwani'], comments: [{ authorId: 'prf_kondwani', text: 'Tukutogolela mnope, chilambo chetu chili chambone.' }] },
      { authorId: 'prf_zainab', hoursAgo: 31, district: 'Machinga', category: 'business', photos: [], text: 'Moni wandu wosope, sitolo jangu ku Liwonde jili jiwugule lelo. Nambo soni tukwete yindu yasambano.', likes: ['prf_aisha'] },
      { authorId: 'prf_tamanda', hoursAgo: 12, district: 'Blantyre', category: 'everyday', photos: [], text: 'Guys lero ku Limbe kuli traffic jam yaikulu kwambiri, please gwiritsani ntchito Chileka road this afternoon.', likes: ['prf_alinafe'], comments: [{ authorId: 'prf_alinafe', text: 'Zikomo kwambiri chifukwa cha uthengawu, ndikupita ku Limbe tsopano.' }, { authorId: 'prf_mphatso', text: 'Zoona, ndachokera kumeneko ndipo zinthu sizili bwino.' }] },
      { authorId: 'prf_tamanda', hoursAgo: 30, district: 'Blantyre', category: 'prices', photos: ['scene:market'], price: { item: 'tomatoes', unit: 'pail', amount: 450000 }, text: 'Limbe market this morning: tomatoes MWK 4,500 a pail. #prices', likes: ['prf_alinafe', 'prf_yamikani'] },
      { authorId: 'prf_alinafe', hoursAgo: 28, district: 'Blantyre', category: 'prices', photos: [], price: { item: 'tomatoes', unit: 'pail', amount: 500000 }, text: 'Ndirande market tomatoes are MWK 5,000 a pail today, a bit higher than last week. #prices', likes: ['prf_tamanda'] },
      { authorId: 'prf_yamikani', hoursAgo: 26, district: 'Lilongwe', category: 'prices', photos: [], price: { item: 'maize', unit: 'kg', amount: 90000 }, text: 'Maize at Area 2 market is MWK 900 a kg this morning. #prices #maize', likes: ['prf_chikondi', 'prf_thandiwe'] },
      { authorId: 'prf_thandiwe', hoursAgo: 25, district: 'Lilongwe', category: 'prices', photos: [], price: { item: 'maize', unit: 'kg', amount: 95000 }, text: 'Area 25 market maize is MWK 950 a kg today. Bring your own bags. #prices #maize', likes: ['prf_yamikani', 'prf_chikondi'] },
      { authorId: 'biz_lakeshore', hoursAgo: 22, district: 'Salima', category: 'tourism', photos: ['scene:lake'], text: 'Calm water and clear skies at Senga Bay this weekend. Boat trips leave at 8 and 3, pay by QR at the jetty. #lakemalawi #visitmalawi', likes: ['prf_kondwani', 'prf_thandiwe', 'prf_alinafe', 'prf_mphatso'], comments: [{ authorId: 'prf_kondwani', text: 'Beautiful! Coming over from Mangochi next month.' }] },
      { authorId: 'prf_kondwani', hoursAgo: 20, district: 'Mangochi', category: 'tourism', photos: ['scene:sunset'], text: 'Sunset at Cape Maclear. Nothing beats it. #lakemalawi #visitmalawi', likes: ['prf_thandiwe', 'prf_tamanda', 'prf_chikondi'] },
      { authorId: 'prf_chikondi', hoursAgo: 70, district: 'Rumphi', category: 'tourism', photos: ['scene:mountain'], text: 'Took my family up to Nyika plateau for the long weekend. Zebra right by the road! #visitmalawi', likes: ['prf_kondwani', 'prf_mphatso'] },
      { authorId: 'prf_mphatso', hoursAgo: 18, district: 'Blantyre', category: 'news', photos: [], text: 'Road works on the Chileka road in Blantyre this week, so leave early if you are heading to the airport. #roads', likes: ['prf_alinafe', 'prf_tamanda'] },
      { authorId: 'prf_mphatso', hoursAgo: 14, district: 'Zomba', category: 'education', photos: ['scene:school'], text: 'Form 4 revision classes at our school start Monday at 7. Open to students from nearby schools too, bring a notebook. #education', likes: ['prf_alinafe', 'prf_chikondi'] },
      { authorId: 'biz_farmfresh', hoursAgo: 10, district: 'Dedza', category: 'jobs', photos: ['scene:tea'], text: 'Hiring 6 seasonal pickers in Dedza for December. Paid weekly into MobiPeya. Message this page to apply. #jobs', likes: ['prf_chikondi', 'prf_yamikani'] },
      { authorId: 'prf_yamikani', hoursAgo: 8, district: 'Lilongwe', category: 'sport', photos: ['scene:football'], text: 'Great match at Civo stadium today! The crowd was loud from start to finish. #football', likes: ['prf_thandiwe', 'prf_tamanda'] },
      { authorId: 'prf_alinafe', hoursAgo: 6, district: 'Blantyre', category: 'health', photos: [], text: 'Reminder: under-five clinic at the health centre is on Thursdays from 8. Bring the health passport. #health', likes: ['prf_mphatso', 'prf_tamanda', 'prf_thandiwe'] },
      // Event posts: the Ticheze Malawi website finds these and lets people pay for tickets with MobiPeya.
      { authorId: 'biz_lakeshore', hoursAgo: 5, district: 'Salima', category: 'tourism', photos: ['scene:lake'], text: 'Beach music night at Senga Bay this Saturday from 6pm. Tickets MWK 10,000 at the gate or pay with MobiPeya. #events #lakemalawi', likes: ['prf_kondwani', 'prf_thandiwe'] },
      { authorId: 'biz_lilongwelive', hoursAgo: 4, district: 'Lilongwe', category: 'culture', photos: [], text: `Gospel concert at Civo Stadium on ${soonText} at 2pm. Tickets K5,000, pay with MobiPeya. #events`, likes: ['prf_yamikani', 'prf_thandiwe', 'prf_alinafe'] },
      { authorId: 'biz_lilongwelive', hoursAgo: 2, district: 'Lilongwe', category: 'culture', photos: [], text: "Chikondwerero cha chikhalidwe ku Lilongwe Loweruka lino nthawi ya 9 m'mawa. Matikiti ndi K3,000, lipirani ndi MobiPeya. #zochitika", likes: ['prf_wezi', 'prf_chikondi'] },
      { authorId: 'biz_trails', hoursAgo: 7, district: 'Zomba', category: 'tourism', photos: ['scene:mountain'], text: 'Guided walk on Zomba Plateau this Sunday at 7am, MWK 15,000 per person with transport from Zomba town. Book with MobiPeya. #visitmalawi', likes: ['prf_mphatso', 'prf_alinafe'] },
      // Quick updates and opinions: what is happening right now, in people's own words.
      { authorId: 'prf_yamikani', hoursAgo: 1, district: 'Lilongwe', category: 'happening', place: 'M1 near Kanengo', photos: [], text: 'Heavy rain on the M1 near Kanengo right now, drive slowly and keep your lights on.', likes: ['prf_thandiwe'] },
      { authorId: 'prf_tamanda', hoursAgo: 2, district: 'Blantyre', category: 'happening', place: 'Limbe market', photos: [], text: 'Magetsi abwera ku Limbe tsopano, ma shopu ayamba kutsegula.', likes: ['prf_alinafe'] },
      { authorId: 'prf_mphatso', hoursAgo: 5, district: 'Zomba', category: 'opinion', photos: [], text: 'My view: every secondary school should have a library open on Saturdays. Students in Zomba would use it. What do you think?', likes: ['prf_alinafe', 'prf_chikondi'], comments: [{ authorId: 'prf_alinafe', text: 'Agreed, and with good lights for evening reading.' }] },
      { authorId: 'biz_kwacha', hoursAgo: 3, district: 'Lilongwe', category: 'business', photos: ['scene:city'], text: 'Free delivery in Area 47 and Area 49 this weekend on orders over MWK 20,000. Pay with MobiPeya QR. #deals', likes: ['prf_thandiwe', 'prf_yamikani'] },
    ],
    stories: [
      { authorId: 'prf_kondwani', hoursAgo: 2, photo: 'scene:fish', caption: 'Fresh chambo just landed' },
      { authorId: 'biz_lakeshore', hoursAgo: 5, photo: 'scene:lake', caption: 'Morning swim, anyone?' },
      { authorId: 'prf_tamanda', hoursAgo: 4, photo: 'scene:market', caption: 'Limbe market is busy today' },
      { authorId: 'prf_chikondi', hoursAgo: 9, photo: 'scene:maize', caption: 'Week 1 after planting' },
      { authorId: 'prf_mphatso', hoursAgo: 30, photo: 'scene:school', caption: 'This one has expired' },
    ],
    history: [
      { accountId: 'prf_thandiwe', points: 40, reason: 'Local market prices post confirmed by the community', daysAgo: 6 },
      { accountId: 'prf_thandiwe', points: 32, reason: 'Likes and comments on your posts', daysAgo: 4 },
      { accountId: 'prf_thandiwe', points: 25, reason: 'Local post confirmed by the community', daysAgo: 2 },
    ],
  };
}

export function createDemoSocial(svc: PeyaService, now: () => Date = () => new Date()): SocialService {
  return new SocialService(svc, sampleSocial(now), now);
}
