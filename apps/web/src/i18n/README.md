# Languages (English and Chichewa)

The app speaks English and Chichewa. People switch with the EN / NY buttons on
the sign-in screens, the wallet home, the merchant and fleet dashboards, the
tracking page and the verify page. The choice is saved on the device.

## Adding text

1. Write the English in the code through `t()`:

   ```tsx
   import { t } from './i18n';
   <h1>{t('Send money')}</h1>
   <button>{t('Pay {amount}', { amount: formatMoney(total) })}</button>
   ```

   Use `{name}` placeholders for values, never string concatenation, so the
   Chichewa can put words in its own order.

2. Add the Chichewa to a JSON file in `ny/`, one file per feature
   (`app.json`, `mobility.json`, `motoring.json`, `fleet.json`, `merchant.json`,
   `core.json` for text that comes from the server). A new feature can bring its
   own file, for example `ny/ticheze.json`, and import it in `index.ts`.

3. Run `npm run i18n:check`. It lists any `t()` text with no Chichewa, and any
   entry whose `{placeholders}` differ from the English. CI runs it in `npm test`.

Text the server builds from parts (fee lines, reminders, receipt lines, errors)
is matched by the regular expressions in `ny/patterns.ts`.

## Style

Natural Malawian Chichewa. Keep brand and product names (MobiPeya, Airtel Money,
TNM Mpamba, Kabaza, Go, Comfort), currency codes (MWK, USD), QR, PIN, COF and
km/h as they are. Common words: chikwama (wallet), ndalama yolipiritsa (fee or
charge), chindapusa (traffic fine), lisiti (receipt), dalaivala (driver),
wonyamula katundu (courier), phukusi (parcel), pokwerera / potsikira (pickup /
drop-off), netiweki yoyesera (test network).
