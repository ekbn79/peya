import { describe, expect, it } from 'vitest';
import { createDemoService, createDemoSocial, detectLanguage, regionOf } from '../src';

// Sentences written for this test, not taken from the training samples.
const HELD_OUT: Array<[string, string]> = [
  ['ny', 'Mtengo wa tomato ku Limbe lero ndi 4500 pa beseni'],
  ['ny', 'Kodi mwamva kuti magetsi azima mpaka mawa?'],
  ['ny', 'Ndikugulitsa galimoto yanga, ngati mukufuna ndiyimbireni'],
  ['ny', 'Tiyeni tonse tikasangalale ku Civo loweruka'],
  ['en', 'The road to Zomba is closed this morning because of the rain'],
  ['en', 'Selling fresh chambo at Senga Bay, call me if you want some'],
  ['tum', 'Ŵabali, muli makora? Ise tili makora chomene kuno ku Rumphi'],
  ['tum', 'Nkhukhumba kuluta ku Mzuzu namachero kweni ndalama yayi'],
  ['yao', 'Moni wandu wosope, lelo tuli chenene mnope ku Mangochi'],
  ['yao', 'Mundu jwalijose akwete ufulu wakusala nambo soni masengo'],
  ['seh', 'Mwadzuka tani? Ife tiri bwino kakamwe'],
  ['tog', 'Tili makola ukongwa kuno ku Nkhata Bay'],
];

describe('language detection', () => {
  it.each(HELD_OUT)('reads %s', (lang, text) => {
    expect(detectLanguage(text).lang).toBe(lang);
  });

  it('treats ŵ and w the same', () => {
    expect(detectLanguage('Ŵanthu ŵanandi ŵakwiza').lang).toBe(detectLanguage('Wanthu wanandi wakwiza').lang);
  });

  it('is not sure about very short text, links and tags', () => {
    expect(detectLanguage('Moni').lang).toBe('und');
    expect(detectLanguage('#visitmalawi https://example.mw 2025').lang).toBe('und');
    expect(detectLanguage('').lang).toBe('und');
  });

  it('spots English mixed into Chichewa', () => {
    const g = detectLanguage('Guys lero ku Area 47 kuli free delivery, ndikufuna kugula zinthu zambiri this weekend');
    expect(g.lang).toBe('ny');
    expect(g.mixedWith).toBe('en');
  });
});

describe('languages in Malawi pulse', () => {
  const social = async () => createDemoSocial(await createDemoService());

  it('maps districts to regions', () => {
    expect(regionOf('Mzimba')).toBe('Northern');
    expect(regionOf('Lilongwe')).toBe('Central');
    expect(regionOf('Mangochi')).toBe('Southern');
  });

  it('shows languages by region and district, only where 3 or more people wrote', async () => {
    const lp = (await social()).pulse().languages;
    expect(lp.items).toBeGreaterThan(0);
    const north = lp.regions.find((r) => r.region === 'Northern');
    expect(north?.langs[0]?.lang).toBe('tum');
    const mangochi = lp.districts.find((d) => d.district === 'Mangochi');
    expect(mangochi?.langs.map((l) => l.lang)).toContain('yao');
    // Rumphi has only one or two writers, so it never appears on its own.
    expect(lp.districts.find((d) => d.district === 'Rumphi')).toBeUndefined();
    expect(lp.hidden).toBeGreaterThan(0);
    expect(JSON.stringify(lp)).not.toMatch(/prf_|\.mw/);
  });

  it('tags new posts and comments with their language', async () => {
    const s = await social();
    const me = s.me('usr_thandiwe');
    expect(me.profile).toBeDefined();
    const post = s.createPost('usr_thandiwe', { text: 'Ndikufuna kugula chimanga chambiri lero, ndani akugulitsa ku Lilongwe?', district: 'Lilongwe', category: 'farming' });
    expect(post.lang).toBe('ny');
    const c = s.comment('usr_thandiwe', post.id, 'Yewo chomene, nkhukhumba kugula nane');
    expect(c.comments.at(-1)?.lang).toBe('tum');
  });

  it('says which language you write in, once you have written a few times', async () => {
    const s = await social();
    s.createPost('usr_thandiwe', { text: 'Moni nonse, lero ndikupita ku msika kukagula zinthu zambiri.', district: 'Lilongwe', category: 'everyday' });
    s.createPost('usr_thandiwe', { text: 'Zikomo kwambiri anzanga chifukwa cha thandizo lanu lonse.', district: 'Lilongwe', category: 'everyday' });
    s.createPost('usr_thandiwe', { text: 'Tiyeni tikumane mawa ku sitolo ya Kwacha nthawi ya 9.', district: 'Lilongwe', category: 'everyday' });
    expect(s.me('usr_thandiwe').writesIn).toBe('ny');
  });
});
