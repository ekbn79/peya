import { useEffect, useState } from 'react';
import { formatMoney, type WalletView } from '@peya/core';
import { client } from '../../web/src/api';
import { Community } from '../../web/src/Community';
import { t, useLang } from '../../web/src/i18n';
import { LangSwitch } from '../../web/src/i18n/LangSwitch';
import { APK, IS_NATIVE, mobipeyaWeb, openApp, tichezeWeb } from '../../web/src/links';
import { SignIn } from '../../web/src/Mobile';

/**
 * MobiPeya Community Space: its own app, linked to MobiPeya.
 * People sign in with their MobiPeya number and PIN, fees come out of the
 * MobiPeya wallet, and national announcements flow back into MobiPeya and
 * Ticheze Malawi. Car and road and the wallet itself stay in MobiPeya.
 */
export function CommunityApp() {
  useLang();
  const [wallet, setWallet] = useState<WalletView>();
  const [key, setKey] = useState(0);
  useEffect(() => {
    document.title = 'MobiPeya Community Space';
    client.wallet().then(setWallet, () => undefined);
  }, []);
  const refresh = () => client.wallet().then(setWallet).catch(() => setWallet(undefined));
  const icon = `${import.meta.env.BASE_URL}icon.svg`;
  const toMobiPeya = (hash = '') => (IS_NATIVE ? openApp('mobipeya') : location.assign(mobipeyaWeb(hash)));

  if (!wallet) {
    return (
      <SignIn
        onDone={setWallet}
        brand={{
          title: t('MobiPeya Community Space'),
          text: t('Sign in with your MobiPeya number and PIN, or create a MobiPeya account. Updates from where you live, local services, police contacts, and tracking for your children and things.'),
          icon,
          extra: (
            <a className="small" style={{ textAlign: 'center' }} href={IS_NATIVE ? APK.mobipeya : mobipeyaWeb()}>
              {IS_NATIVE ? t('Get the MobiPeya app') : t('Open MobiPeya')} ›
            </a>
          ),
        }}
      />
    );
  }

  const home = wallet.balances.find((b) => b.asset === wallet.homeCurrency);
  return (
    <div className="phone">
      {client.mode === 'demo' && <div className="banner">{t('Demo: sample data on this phone. With the live MobiPeya server, both apps share one account and wallet.')}</div>}
      <header className="between" style={{ padding: '14px 18px 0' }}>
        <button className="row" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }} onClick={() => setKey((k) => k + 1)} aria-label={t('Community Space home')}>
          <img src={icon} width={36} height={36} alt="" style={{ borderRadius: 10 }} />
          <span className="stack" style={{ gap: 0 }}>
            <strong style={{ fontSize: 15 }}>{t('Community Space')}</strong>
            <span className="muted small">{t('by MobiPeya')}</span>
          </span>
        </button>
        <span className="row" style={{ gap: 6 }}>
          <LangSwitch compact />
          <button className="chip" onClick={() => toMobiPeya()} title={t('Your MobiPeya wallet')}>
            {home ? formatMoney(home.balance, wallet.homeCurrency) : 'MobiPeya'} ›
          </button>
        </span>
      </header>
      <Community
        key={key}
        wallet={wallet}
        onPaid={refresh}
        onBack={() => setKey((k) => k + 1)}
        onMotoring={() => toMobiPeya('#/car')}
        standalone
      />
      <div className="stack" style={{ padding: '0 18px 28px', gap: 8, alignItems: 'center' }}>
        <a className="btn quiet" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }} href={tichezeWeb()} target={IS_NATIVE ? '_blank' : undefined} rel="noopener noreferrer">
          <span className="tcz-logo" aria-hidden="true" style={{ marginRight: 8 }}>t</span>{t('Ticheze Malawi')} ›
        </a>
        <button className="link" onClick={() => toMobiPeya()}>{t('Open MobiPeya')} ›</button>
        {IS_NATIVE && <a className="small muted" href={APK.mobipeya}>{t('Get the MobiPeya app')}</a>}
        <button className="link" style={{ color: 'var(--muted)' }} onClick={() => { client.signOut(); setWallet(undefined); }}>{t('Sign out')}</button>
      </div>
    </div>
  );
}
