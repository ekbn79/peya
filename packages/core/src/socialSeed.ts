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
      business('biz_kwacha', 'kwachamarket.mw', 'Kwacha Market (sample)', 'Lilongwe', 'Groceries', 'Fresh groceries delivered with MobiPeya.', 'kwachamarket.co.mw', 200, 150),
      business('biz_lakeshore', 'lakeshorelodge.mw', 'Lakeshore Lodge (sample)', 'Salima', 'Tourism', 'Rooms and boat trips on the lake.', 'lakeshorelodge.mw', 150, 190),
      business('biz_farmfresh', 'farmfresh.mw', 'FarmFresh Online (sample)', 'Dedza', 'Farming', 'Produce straight from farms in Dedza and Ntcheu.', 'farmfresh.co.mw', 180, 110),
    ],
    posts: [
      { authorId: 'prf_chikondi', hoursAgo: 52, district: 'Mzimba', category: 'farming', photos: ['scene:maize'], text: 'Rains came early this week in Mzimba. Planted the first soya rows today, spacing 45 cm. #rainyseason #soya', likes: ['prf_tamanda', 'prf_mphatso', 'prf_yamikani'], comments: [{ authorId: 'prf_mphatso', text: 'Same here in Zomba, the ground is ready.' }] },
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
