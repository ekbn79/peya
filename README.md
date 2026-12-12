# MobiPeya

A mobile money gateway: pay and get paid by QR code, see every charge before you confirm, check the day's forex rates, find shops and cash agents nearby, and hold, buy, sell and send crypto on a test network. It ships as a mobile web app (installable PWA), a merchant web dashboard and a REST API.

> **Prototype.** Balances, rates, people, shops and places are sample data. Crypto runs on a built-in **test network only**: coins have no value and no real keys or public chains are involved. Mobile operator and bank links are simulated. See [Going to production](#going-to-production) before handling real money.

## What's inside

| Path | What it is |
| --- | --- |
| `packages/core` | The business logic, shared by the API and the browser: integer-money ledger, tariff and fee quotes, EMVCo QR encode/decode with CRC, forex sheet and conversion, nearby places, crypto desk and a hash-linked test chain. |
| `apps/api` | Express REST API over the core: sessions, wallet, QR payments, sends, quotes, rates, places, crypto, merchant dashboard. Dockerfile included. |
| `apps/web` | React app. `/#/` is the mobile wallet, `/#/dashboard` is the merchant dashboard. Talks to the API, or runs the core in the browser in demo mode. |
| `apps/web/android` | Capacitor Android project that packages the web app as an APK, with camera and location permissions. |

## Run it

Needs Node 20 or later.

```bash
npm install
npm test            # core and API tests
npm run dev:web     # http://localhost:5173, demo mode (no API needed)
```

To use the real API instead of demo mode:

```bash
npm run dev:api                                  # http://localhost:8080
echo "VITE_API_URL=http://localhost:8080" > apps/web/.env.local
npm run dev:web
```

Demo sign-in: phone `0991234567` (also `0881234567`, `0997654321`), PIN `1234`. Merchant dashboard: `mch_freshmart` or `mch_techhub`, PIN `1234` (set `MERCHANT_PIN` on the API to change it).

## Features

- **QR payments.** Scan a merchant, agent or person QR with the camera (native `BarcodeDetector` where available, otherwise a built-in decoder) or paste the code. Static codes ask for an amount; dynamic codes fix it. Codes follow the EMVCo merchant-presented format with a CRC-16 check, so a tampered amount is rejected.
- **Charges up front.** Every confirm screen shows the amount, each fee line, the total you pay and what the receiver gets. Fees depend on the route: wallet, linked Airtel Money or TNM Mpamba, card, cross-network send, or cash out. Merchants pay a capped merchant discount rate.
- **Forex for the day.** Buy and sell rates with daily change and 7-day sparklines, plus a converter. The rate source is pluggable (`RateProvider`).
- **Shops and places.** Nearby shopping centres, merchants and cash agents sorted by distance from your location (or Lilongwe if you don't share it), with map links, and tiles for local online shops.
- **Crypto (test network).** USDC, USDT and ETH balances; buy with or sell for MWK at a quoted price with a visible conversion fee; send to any test address with a visible network fee; receive by QR; and an explorer showing hash-linked blocks. `GET /api/chain/verify` re-checks the whole chain.
- **Merchant dashboard.** Today's sales, fees, net and balance to settle, sales by hour, a printable static QR, a dynamic QR per sale, recent transactions, one-click settlement and today's rates.
- **Safety basics.** Double-entry ledger that refuses unbalanced or overdrawn postings, idempotency keys on every money-moving call, session tokens with expiry, PIN attempt lockout, input validation and size limits, user and merchant sessions kept separate.

## API

All amounts are whole numbers of minor units (tambala for MWK; 6 decimals for USDC and USDT; 8 for ETH). Send `Authorization: Bearer <token>` where noted, and an `Idempotency-Key` header on payments so a retry never charges twice. Errors are `{ "error": { "code", "message" } }`.

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | | Liveness and chain check |
| `GET /api/rates`, `/api/tariff`, `/api/shops` | | Today's rates, the fee table, online shops |
| `GET /api/places?lat=&lng=&kind=` | | Nearby places by distance |
| `POST /api/quote` | | Fee quote `{kind, amount, source?, crossNetwork?}` |
| `POST /api/session` | | Sign in `{phone, pin}` |
| `GET /api/me/wallet`, `/api/me/transactions` | user | Balances and history |
| `GET /api/me/qr?amount=` | user | My receive QR payload |
| `POST /api/qr/read` | user | Decode and check a QR |
| `POST /api/payments/qr` | user | Pay a QR `{payload, amount?, source?}` |
| `POST /api/payments/send` | user | Send to a phone `{phone, amount, source?}` |
| `POST /api/crypto/quote` | | `{side: buy or sell, asset, amount}` |
| `POST /api/crypto/buy`, `/api/crypto/sell` | user | `{asset, amount}` |
| `POST /api/crypto/send` | user | `{to, asset, amount, memo?}` |
| `GET /api/me/crypto/request?asset=&amount=` | user | Crypto receive URI for a QR |
| `GET /api/chain/blocks`, `/api/chain/tx/:hash`, `/api/chain/verify` | | Test chain explorer |
| `POST /api/merchant/session` | | Merchant sign in `{merchantId, pin}` |
| `GET /api/merchant/summary` | merchant | Dashboard figures |
| `POST /api/merchant/qr` | merchant | Dynamic QR `{amount?, reference?}` |
| `POST /api/merchant/settle` | merchant | Pay out the balance |

## Deploy

**Web app (GitHub Pages).** `.github/workflows/pages.yml` builds and publishes `apps/web` on every push to `main`. Turn it on once under **Settings > Pages > Source: GitHub Actions**. With no `VITE_API_URL` repository variable the site runs in demo mode; set that variable to your API's address to make it live.

**Android app (APK).** `.github/workflows/android.yml` wraps the web app with [Capacitor](https://capacitorjs.com) and builds an APK on every change to `main`, published as a GitHub Release. The newest one is always at:

`https://github.com/ekbn79/peya/releases/latest/download/MobiPeya.apk`

To install: open that link on the Android phone, open the downloaded file, and allow installs from your browser when Android asks ("Install unknown apps"). The APK is debug-signed for sideloading; the Play Store needs a release signing key. It carries its own copy of the app, so it opens offline in demo mode unless the `VITE_API_URL` repository variable was set at build time. To build locally (Node 24, JDK 21, Android SDK): `npm run build:android -w @peya/web`, then `./gradlew assembleDebug` in `apps/web/android`.

**API (any Docker host).** Build from the repository root:

```bash
docker build -f apps/api/Dockerfile -t peya-api .
docker run -p 8080:8080 -e CORS_ORIGIN=https://ekbn79.github.io -e MERCHANT_PIN=change-me peya-api
```

`render.yaml` describes the same service for Render; Fly.io, Railway, Azure Container Apps or a VM work the same way. Environment: `PORT` (default 8080), `CORS_ORIGIN` (comma-separated, default `*`), `MERCHANT_PIN`.

## Going to production

This prototype keeps state in memory and resets on restart. Before real money:

- **Licensing first.** Operate under a payment or e-money licence, or a licensed bank or operator sponsor, in each market. Crypto buy, sell, custody and transfer is a virtual asset service in most markets and needs its own authorisation; several central banks restrict it.
- **Storage.** Move the ledger to PostgreSQL with one transaction per posting, unique idempotency keys and an outbox for operator callbacks.
- **Identity.** Real KYC tiers, PINs hashed with argon2id, device binding, OTP on new devices, merchant users with roles.
- **Integrations.** Replace the simulated funding sources with operator APIs (Airtel Money, TNM Mpamba, M-Pesa, MTN MoMo), a card processor and the national switch; replace `SampleRateProvider` with central bank and dealer feeds; replace `SimulatedTestnet` with a public testnet adapter, then a regulated custodian for mainnet.
- **Controls.** AML monitoring, sanctions screening, limits per KYC tier, reconciliation against the trust account, audit logging.
