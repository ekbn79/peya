import { describe, expect, it } from 'vitest';
import { createDemoService, createDemoSocial } from '../src';

describe('sign-up', () => {
  it('opens a wallet for a Malawian number with the person’s own PIN', async () => {
    const svc = await createDemoService();
    const u = svc.register({ name: '  Grace  Banda ', phone: '+265 882 000 111', pin: '4826' }, { welcomeCredit: 5_000_000 });
    expect(u).toMatchObject({ name: 'Grace Banda', phone: '0882000111', network: 'tnm', linked: ['tnm'] });
    expect(svc.authenticate('0882000111', '4826').id).toBe(u.id);
    expect(() => svc.authenticate('0882000111', '1234')).toThrow(/wrong/);
    expect(svc.balance(u.id, 'MWK')).toBe(5_000_000);
    expect(svc.history(u.id)[0]!.kind).toBe('welcome_credit');
    // Ticheze sees a Malawian number and lets them join.
    expect(createDemoSocial(svc).me(u.id).eligible).toBe(true);
  });

  it('refuses other numbers, duplicates, weak PINs and empty names', async () => {
    const svc = await createDemoService();
    expect(() => svc.register({ name: 'A Person', phone: '+27 82 123 4567', pin: '4826' })).toThrow(/Malawian/);
    expect(() => svc.register({ name: 'A Person', phone: '0991234567', pin: '4826' })).toThrow(/already/);
    expect(() => svc.register({ name: 'A Person', phone: '0995550001', pin: '1111' })).toThrow(/harder/);
    expect(() => svc.register({ name: 'A Person', phone: '0995550001', pin: '2345' })).toThrow(/harder/);
    expect(() => svc.register({ name: 'A Person', phone: '0995550001', pin: '12' })).toThrow(/4 to 6/);
    expect(() => svc.register({ name: ' ', phone: '0995550001', pin: '4826' })).toThrow(/name/);
  });

  it('restores a saved account once', async () => {
    const a = await createDemoService();
    const u = a.register({ name: 'Grace', phone: '0995550001', pin: '4826' });
    const b = await createDemoService();
    b.restoreUser(u, { welcomeCredit: 100 });
    b.restoreUser(u, { welcomeCredit: 100 });
    expect(b.authenticate('0995550001', '4826').id).toBe(u.id);
    expect(b.balance(u.id, 'MWK')).toBe(100);
  });
});
