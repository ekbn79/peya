# MobiPeya

A mobile money gateway: pay and get paid by QR code, see every charge before you confirm, check the day's forex rates, find shops and cash agents nearby, and hold, buy, sell and send crypto on a test network. It ships as a mobile web app (installable PWA), a merchant web dashboard and a REST API.

> **Prototype.** Balances, rates, people, shops and places are sample data. Crypto runs on a built-in **test network only**: coins have no value and no real keys or public chains are involved. Mobile operator and bank links are simulated. See [Going to production](#going-to-production) before handling real money.

## What's inside

| Path | What it is |
| --- | --- |
| `packages/core` | The business logic, shared by the API and the browser: integer-money ledger, tariff and fee quotes, EMVCo QR encode/decode with CRC, forex sheet and conversion, nearby places, crypto desk and a hash-linked test chain. |
| `apps/api` | Express REST API over the core: sessions, wallet, QR payments, sends, quotes, rates, places, crypto, merchant dashboard. Dockerfile included. |
| `apps/web` | React app. `/#/` is the mobile wallet, `/#/dashboard` is the merchant dashboard, `/#/fleet` is fleet tracking and `/#/track/<id>` is a public delivery tracking page. Talks to the API, or runs the core in the browser in demo mode. |
| `apps/web/android` | Capacitor Android project that packages the web app as an APK, with camera and location permissions. |
| `apps/community` | **MobiPeya Community Space**, a separate app (own name, icon, web address and APK, Android id `mw.mobipeya.community`) built from the same community screens. It signs in with the MobiPeya account, pays through the MobiPeya wallet and opens MobiPeya for Car and road, Ticheze and fleet tracking. |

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

Anyone with a Malawian number (+265 Airtel or TNM) can tap **Create account** on the sign-in screen, choose a 4 to 6 digit PIN and start with MWK 50,000 of sample money. In demo mode the account is kept on that phone or browser only (name, number and a hash of the PIN); with the live API it is kept on the server until it restarts. Demo sign-in: phone `0991234567` (also `0881234567`, `0997654321`), PIN `1234`. Merchant dashboard: `mch_freshmart` or `mch_techhub`, PIN `1234` (set `MERCHANT_PIN` on the API to change it). Demo driver: `0999111222`, PIN `1234`. Fleet dashboard: `flt_kwacha` (car hire, Blantyre) or `flt_lakeshore` (health organisation, Lilongwe), PIN `1234` (set `FLEET_PIN` to change it).

## Features

- **QR payments.** Scan a merchant, agent or person QR with the camera (native `BarcodeDetector` where available, otherwise a built-in decoder) or paste the code. Static codes ask for an amount; dynamic codes fix it. Codes follow the EMVCo merchant-presented format with a CRC-16 check, so a tampered amount is rejected.
- **Charges up front.** Every confirm screen shows the amount, each fee line, the total you pay and what the receiver gets. Fees depend on the route: wallet, linked Airtel Money or TNM Mpamba, card, cross-network send, or cash out. Merchants pay a capped merchant discount rate.
- **Forex for the day.** Buy and sell rates with daily change and 7-day sparklines, plus a converter. The rate source is pluggable (`RateProvider`).
- **Shops and places.** Nearby shopping centres, merchants and cash agents sorted by distance from your location (or Lilongwe if you don't share it), with map links, and tiles for local online shops.
- **Crypto (test network).** USDC, USDT and ETH balances; buy with or sell for MWK at a quoted price with a visible conversion fee; send to any test address with a visible network fee; receive by QR; and an explorer showing hash-linked blocks. `GET /api/chain/verify` re-checks the whole chain.
- **Car and road (concept).** Under *Car and road* on the home screen: reminders for road tax, certificate of fitness (COF), insurance, driver's licence and unpaid fines; side-by-side motor quotes (third party or comprehensive, 1 to 12 months, renewals start when current cover ends) plus ride cover and parcel cover; premiums paid from the wallet, a linked account or test-network USDC, USDT or ETH, with every charge shown first; claims with up to three photos (shrunk on the phone) and a simulated assessor decision that pays into the wallet; road tax, COF inspection booking, driver's licence renewal and fines paid by ticket reference. Every certificate and receipt carries a signed QR that opens `#/verify/<code>`, where a traffic officer or garage sees whether it is genuine and in force. `GET /api/motoring/compliance/:plate` says whether a vehicle is insured, licensed and fit, for the fleet view and car hire. Insurers (Chitetezo General, Nyanja Assurance, Mulanje Mutual, all marked "sample") and the Road Traffic Authority are simulated, and every price is illustrative.
- **Ticheze Malawi (concept).** A social space inside the app (home screen card, or `#/ticheze`) mixing a news feed with photo posts, 24-hour stories, comments, follows and business pages. Only Malawian accounts join: a person needs a +265 Airtel or TNM number on their wallet and every handle ends in `.mw`; a business page must confirm a code sent to an email on a `.mw` domain (such as `info@shop.co.mw`) before it can post. Posts carry a district and a topic, and market price posts carry the item, unit and price. Local content earns a bonus paid into the MobiPeya wallet: a post earns once 2 different members like or comment on it, with extra for photos and for farming, market price and job posts, plus points per like and comment (1 point = MWK 5, claim from 100 points). Anti-abuse: own likes never count, only members older than 24 hours count, one person counts at most 3 times a day towards the same author, up to 5 rewarded posts a day, copies earn nothing, daily and monthly caps (higher for businesses), posts reported by 3 people are held and their unclaimed points frozen, and payouts stop when the sponsor pool is empty. *Malawi pulse* turns posts into anonymised counts by district, topic and tag, plus median market prices, and only shows a group once 3 or more different people (2 for prices) posted it. Sample members, pages, posts and stories are made up; photos are built-in drawings. All words are in one `T` object in `apps/web/src/Social.tsx` for translation.
- **Community spaces (concept).** Under *My community* on the home screen. A demarcated area (a village, an area of a town, a township, a trading centre or an estate, drawn as a centre and a radius on the map) registers with a named village head, chief or committee chair, and waits for a check by the district council and the Ticheze Malawi desk (simulated) before people can join. Residents whose home is inside the area join at once; others wait for a leader or moderator. Members get an updates feed (security, health, schools, events, market, fuel, disease outbreaks, water and power, lost and found) where others can say "I can confirm this"; nearby hospitals, clinics, pharmacies and schools from OpenStreetMap; events and market posts from Ticheze for their district or the whole country; their police office and community policing forum (sample contacts, marked "do not call") and the national emergency numbers (police 997 or 990, ambulance 998, fire 999, child helpline 116). Updates on security, health, outbreaks, fuel, water and power or schools can be put forward for the whole country: a leader or moderator (or 3 members confirming) checks it, then the Ticheze Malawi desk approves it (`POST /api/community/desk/updates/:id/review` with the `X-Desk-Key` header; health and outbreak notices must name the office they were confirmed with). Approved updates become announcements on the MobiPeya home screen and the Ticheze Malawi website (`GET /api/community/public/announcements`, no sign-in) for 3, 7 or 14 days by urgency. **Children and assets:** a parent or legal guardian registers a child (up to 17, free) after a declaration, then pairs the child's phone with a 6-digit code; the child's phone always shows that its location is shared. Only the person who registered a tracker can see it. Vehicles and assets (car, minibus, truck or pickup, tractor, motorbike, bicycle, livestock, phone) get a MobiPeya registration number for MWK 2,000 a year, shown before paying. Vehicles carry their number plate: pick one from *Car and road* in one tap, and the tracker then shows its insurance, road tax, COF and unpaid fines with a link back to *Car and road*. A plate can only be registered by one person, and a stolen-vehicle alert names the plate. Businesses with several vehicles are pointed to fleet tracking. "Report missing" or "Report stolen" posts a critical alert with where it was last seen to the community and its police office (a missing child also goes straight to the desk); members never see the live location. Locations are simulated like fleet tracking. Communities, people, updates and police numbers in the demo are made up.
- **Merchant dashboard.** Today's sales, fees, net and balance to settle, sales by hour, a printable static QR, a dynamic QR per sale, recent transactions, one-click settlement and today's rates.
- **Rides and kabaza.** Book a Kabaza bicycle, Kabaza motorbike, Go car, Comfort car or Van in Lilongwe or Blantyre. Pick A and B from local places, your location or a tap on the map; see nearby drivers moving on the map, every fare line (base, distance, time, booking fee) and the payment charge before booking. The fare is fixed and held in escrow: the driver is paid at drop-off less a 15% commission, and a cancel before the trip starts refunds in full. Pay from the wallet, a linked Airtel Money, TNM Mpamba or card, or USDC/USDT on the test network. Live driver tracking with ETA, a 4-digit trip code to check you're in the right car.
- **Parcel delivery.** Send a small, medium or large parcel by kabaza, car or van with the receiver's name and phone. The sender gets a delivery code and a public tracking link (`#/track/<id>`, no phone numbers or codes shown); the courier must enter the receiver's code to finish, which is the proof of delivery. (In demo mode everything runs in one browser, so a tracking link only works there; with the live API it works on any phone.)
- **Order and deliver.** Order from the local shops in the app (sample catalogues), pin your house on the map or use your location, choose a courier and pay goods and delivery in one go, then track the rider to your door. Cancelling the delivery refunds the goods too.
- **Driver app.** In the same app, a driver goes online, gets requests with what they'll earn, accepts or declines (offers move on after 45 seconds), marks arrived, starts and completes trips, and sees today's earnings, paid straight into their MobiPeya wallet.
- **Fleet tracking.** For car hire companies and organisations: live map of every vehicle (moving, idle, parked, offline), today's distance, trip history with the route drawn on the map, speeding alerts per vehicle limit, geofences that alert on leaving an area or entering a zone, driver assignment, and a monthly per-vehicle plan paid from the organisation's MobiPeya account. Sample fleets drive on simulated GPS around Blantyre, Zomba and Lilongwe.
- **Maps.** OpenStreetMap through Leaflet by default, no key needed. Set `VITE_GOOGLE_MAPS_KEY` at build time to draw the same maps with Google Maps instead.
- **English and Chichewa.** Every screen, including the merchant and fleet dashboards, the tracking page and the verify page, can switch between English and Chichewa with the EN / NY buttons; the choice is saved on the device. Fee lines, reminders and error messages from the server are translated too. Brand names, MWK and terms such as QR, PIN and COF stay as they are. See `apps/web/src/i18n/README.md` to add text; `npm run i18n:check` (part of `npm test`) flags any text with no Chichewa yet.
- **Language detection by region and district.** Every Ticheze post and comment is tagged with the language it is written in: Chichewa, English, Tumbuka, Yao, Lomwe, Sena or Tonga, or "not sure" for very short text, and posts that mix English with a Malawian language are marked as mixed. It runs offline on the phone (and on the API at `POST /api/social/language`) with a small model in `packages/core/src/language.ts`: character trigram counts (naive Bayes) plus a list of common words per language. *Malawi pulse* shows the share of each language across Malawi, per region (Northern, Central, Southern) and per district, with the same rule of 3 or more different writers before a language shows, and has a box to try the detector. The composer shows the language as you type, and people who mostly write in Chichewa (or English) are offered the app in that language. Accuracy: Chichewa and English are good; Tumbuka and Yao fair; Lomwe, Sena and Tonga are rough and marked experimental, because there was little written text to learn from (Lomwe borrows from Makhuwa). The model learns from `scripts/language-samples/*.txt` and the UDHR; add real sentences from native speakers there and run `node scripts/build-language-model.mjs` to improve it.
- **Safety basics.** Double-entry ledger that refuses unbalanced or overdrawn postings, idempotency keys on every money-moving call, session tokens with expiry, PIN attempt lockout, input validation and size limits, user and merchant sessions kept separate.

## API

All amounts are whole numbers of minor units (tambala for MWK; 6 decimals for USDC and USDT; 8 for ETH). Send `Authorization: Bearer <token>` where noted, and an `Idempotency-Key` header on payments so a retry never charges twice. Errors are `{ "error": { "code", "message" } }`.

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | | Liveness and chain check |
| `GET /api/rates`, `/api/tariff`, `/api/shops` | | Today's rates, the fee table, online shops |
| `GET /api/places?lat=&lng=&kind=` | | Nearby places by distance |
| `POST /api/quote` | | Fee quote `{kind, amount, source?, crossNetwork?}` |
| `POST /api/register` | | New wallet for a Malawian number `{name, phone, pin}`; returns a session like sign in. 5 per address per 5 minutes |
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
| `GET /api/verify/:code` | | Check a certificate or receipt QR code |
| `GET /api/motoring` | user | Vehicles with compliance, licence, policies, claims, fines, receipts, reminders, fee table |
| `POST /api/motoring/fees` | user | Charges for a bill `{amount, method}`; method is a funding source or USDC, USDT, ETH |
| `POST /api/motoring/insurance/quotes` | user | `{cover: third_party, comprehensive, ride or parcel, vehicleId?, termMonths?, declaredValue?, parcel?}` |
| `POST /api/motoring/insurance/buy` | user | `{quoteId, method?}` |
| `POST /api/motoring/claims` | user | `{policyId, incidentDate, description, amountClaimed, photos?}` (photos as image data URLs, body up to 2 MB) |
| `POST /api/motoring/claims/:id/simulate-review` | user | Demo: the insurer decides and pays |
| `POST /api/motoring/road-tax` | user | `{vehicleId, termMonths: 3, 6 or 12, method?}` |
| `POST /api/motoring/cof`, `/api/motoring/cof/:id/simulate-pass` | user | Book an inspection `{vehicleId, station, date, method?}`; demo pass |
| `POST /api/motoring/driver-licence` | user | Renew within 90 days of expiry `{method?}` |
| `GET /api/motoring/fines/:reference`, `POST /api/motoring/fines/pay` | user | Find a fine; pay it `{reference, method?}` |
| `GET /api/motoring/compliance/:plate` | user | Insured, road tax, COF and unpaid fines for a plate |
| `GET /api/social/me` | user | Ticheze account, pages, bonus per account, rules, pool left |
| `POST /api/social/join` | user | Join with a Malawian wallet `{handle, district, bio?}`; handle gets `.mw` |
| `GET /api/social/feed?tab=&tag=&category=` | user | `tab`: `for_you`, `following` or `district` |
| `POST /api/social/posts` | user | `{text, photos?, district, category, asPageId?, price?: {item, unit, amount}}` (photos as data URLs, body up to 2 MB) |
| `POST /api/social/posts/:id/like`, `/comments`, `/report` | user | Like (toggle), comment `{text}`, report |
| `POST /api/social/posts/:id/simulate-engagement` | user | Demo: sample members react to your post |
| `GET /api/social/stories`, `POST /api/social/stories`, `POST /api/social/stories/:id/view` | user | Stories from the last 24 hours; add one `{photo, caption?, asPageId?}` |
| `GET /api/social/profiles/:handle`, `POST /api/social/follow` | user | A profile with its posts; follow or unfollow `{targetId}` |
| `POST /api/social/pages`, `/api/social/pages/:id/confirm` | user | Start a business page `{name, handle, district, category, email}` (`.mw` email); confirm `{code}` |
| `POST /api/social/bonus/claim` | user | Pay an account's points into the wallet `{accountId}` |
| `GET /api/social/pulse` | user | Anonymised activity by district, topic and tag, and median market prices, and languages by region and district |
| `POST /api/social/language` | user | Which language a piece of text is in (`{ text }`) |
| `POST /api/merchant/session` | | Merchant sign in `{merchantId, pin}` |
| `GET /api/merchant/summary` | merchant | Dashboard figures |
| `POST /api/merchant/qr` | merchant | Dynamic QR `{amount?, reference?}` |
| `POST /api/merchant/settle` | merchant | Pay out the balance |
| `GET /api/rides/places`, `/api/rides/classes` | | Pickup places, ride types and parcel sizes |
| `GET /api/rides/drivers?lat=&lng=&class=` | | Free drivers nearby with position and ETA |
| `POST /api/rides/estimate` | | Fares per ride type `{pickup, dropoff, parcelSize?}` |
| `POST /api/rides/pay-quote` | | Payment charge for a fare `{amount, method}` |
| `POST /api/rides` | user | Book a ride or delivery `{pickup, dropoff, rideClass, method, parcel?}` |
| `GET /api/rides/current`, `/api/rides/:id`, `/api/me/rides` | user | Live ride with driver position, history |
| `POST /api/rides/:id/cancel` | user | Cancel with refund before the trip starts |
| `GET /api/track/:trackingId` | | Public delivery tracking |
| `GET /api/shop/catalog`, `POST /api/shop/quote` | | Shop items and an order quote |
| `POST /api/shop/orders`, `GET /api/me/orders` | user | Order with home delivery `{shopId, items, home, rideClass, method}` |
| `GET /api/driver/me`, `POST /api/driver/online` | user (driver) | Driver dashboard, go online or offline |
| `POST /api/driver/rides/:id/:action` | user (driver) | `accept`, `decline`, `arrived`, `start`, `complete` (`{code}` for deliveries) |
| `POST /api/driver/location` | user (driver) | Report the driver's GPS position |
| `POST /api/fleet/session` | | Fleet sign in `{orgId, pin}` |
| `GET /api/fleet/overview` | fleet | Vehicles, drivers, geofences, alerts, invoice |
| `GET /api/fleet/vehicles/:id/trips` | fleet | Trip history with routes |
| `POST /api/fleet/vehicles/:id/assign`, `/speed-limit` | fleet | `{driverId or null}`, `{kph}` |
| `POST /api/fleet/alerts/:id/ack`, `/api/fleet/alerts/ack-all` | fleet | Acknowledge alerts |
| `POST /api/fleet/geofences`, `/api/fleet/geofences/:id/delete` | fleet | `{name, center, radiusM, rule: stay_inside or keep_out}` |
| `POST /api/fleet/billing/pay` | fleet | Pay this month's plan |
| `POST /api/fleet/telemetry` | `X-Device-Key` | GPS tracker pings: one ping or `{pings: [...]}` up to 100 |

## Deploy

**Web app (GitHub Pages).** `.github/workflows/pages.yml` builds and publishes `apps/web` on every push to `main`. Turn it on once under **Settings > Pages > Source: GitHub Actions**. With no `VITE_API_URL` repository variable the site runs in demo mode; set that variable to your API's address to make it live.

**Android apps (APK).** `.github/workflows/android.yml` wraps each web app with [Capacitor](https://capacitorjs.com) and builds two APKs on every change to `main`, published as a GitHub Release. The newest ones are always at:

`https://github.com/ekbn79/peya/releases/latest/download/MobiPeya.apk`

`https://github.com/ekbn79/peya/releases/latest/download/MobiPeya-Community.apk` (MobiPeya Community Space)

The Community Space website is at `https://ekbn79.github.io/peya/community/`. The two apps open each other with the `mobipeya://` and `mobipeyacommunity://` links (if the other app isn't installed, a download link is shown). `VITE_SITE_URL` and `VITE_REPO` set where the apps point to for websites and downloads. In demo mode each app keeps its own sample data on the phone; with a live API (`VITE_API_URL`) both share one account and wallet.

To install: open that link on the Android phone, open the downloaded file, and allow installs from your browser when Android asks ("Install unknown apps"). The APK is debug-signed for sideloading; the Play Store needs a release signing key. It carries its own copy of the app, so it opens offline in demo mode unless the `VITE_API_URL` repository variable was set at build time. To build locally (Node 24, JDK 21, Android SDK): `npm run build:android -w @peya/web`, then `./gradlew assembleDebug` in `apps/web/android` (or `npm run build:android -w @peya/community` and `apps/community/android` for Community Space).

**API (any Docker host).** Build from the repository root:

```bash
docker build -f apps/api/Dockerfile -t peya-api .
docker run -p 8080:8080 -e CORS_ORIGIN=https://ekbn79.github.io -e MERCHANT_PIN=change-me peya-api
```

`render.yaml` describes the same service for Render; Fly.io, Railway, Azure Container Apps or a VM work the same way. Environment: `PORT` (default 8080), `CORS_ORIGIN` (comma-separated, default `*`), `MERCHANT_PIN`, `FLEET_PIN`, `DEVICE_KEY` (shared secret for GPS trackers), `VERIFY_SECRET` (signs certificate and receipt QR codes), `SIGNUP_CREDIT_TAMBALA` (sample money for each new sign-up, default `5000000` = MWK 50,000; set `0` for real money), `SHOW_EMAIL_CODES` (default `true`: business page codes show in the app until an email sender is connected; set `false` once codes go out by email), `DESK_KEY` (lets the Ticheze Malawi desk approve national announcements; without it the desk route is closed), `COMMUNITY_DEMO_REVIEW` (default `true`: members see "simulate" buttons for checks; set `false` once councils and the desk check things for real).

**Google Maps (optional).** Maps use OpenStreetMap unless the `VITE_GOOGLE_MAPS_KEY` repository variable is set, in which case the web app and APK are built with Google Maps. Create the key in Google Cloud Console (a billing account is required; Google gives a monthly free allowance), enable the Maps JavaScript API, and restrict the key to your site (for example `https://ekbn79.github.io/*`).

**Connecting real GPS trackers.** Point any tracker or phone app that can make HTTPS calls at `POST /api/fleet/telemetry` with the `X-Device-Key` header and `{deviceId, at, lat, lng, speedKph, heading?, ignition?}`; register each tracker's id (usually its IMEI) on the vehicle. Hardware trackers that use their own binary protocols (Teltonika, Concox, Queclink and others) connect through a protocol gateway such as Traccar, which forwards positions to that endpoint. Pings are de-duplicated by time, so trackers can safely resend after losing signal.

## Going to production

This prototype keeps state in memory and resets on restart. Before real money:

- **Licensing first.** Operate under a payment or e-money licence, or a licensed bank or operator sponsor, in each market. Crypto buy, sell, custody and transfer is a virtual asset service in most markets and needs its own authorisation; several central banks restrict it.
- **Storage.** Move the ledger to PostgreSQL with one transaction per posting, unique idempotency keys and an outbox for operator callbacks.
- **Identity.** Real KYC tiers, PINs hashed with argon2id, device binding, OTP on new devices, merchant users with roles.
- **Integrations.** Replace the simulated funding sources with operator APIs (Airtel Money, TNM Mpamba, M-Pesa, MTN MoMo), a card processor and the national switch; replace `SampleRateProvider` with central bank and dealer feeds; replace `SimulatedTestnet` with a public testnet adapter, then a regulated custodian for mainnet.
- **Rides, delivery and fleet.** Driver onboarding with licence, vehicle and police checks; road traffic and insurance requirements for taxis and motorcycle taxis in each city; a routing engine (such as OSRM or Google Directions) instead of the straight-line street approximation; real driver GPS from the phone; SMS of the delivery code to the receiver; per-city fare tables in the back office; data protection rules for storing location history.
- **Insurance and road traffic.** Selling or arranging insurance in Malawi needs registration as an insurance agent or broker with the Registrar of Insurance (the Reserve Bank of Malawi) under the Insurance Act, and a written agency agreement with each insurer; premiums collected for an insurer are usually held in trust. Road tax, COF, licence and fine payments need an integration agreement with the Directorate of Road Traffic and Safety Services and its MalTIS system, so that a payment updates the official record and a MobiPeya receipt is accepted at roadblocks. Set `VERIFY_SECRET` and keep claim photos in object storage, not in memory.
- **Ticheze Malawi.** Send business codes by email (and set `SHOW_EMAIL_CODES=false`); store photos in object storage behind a CDN, scanned for harmful content; a moderation queue for held posts with appeals; terms of use, community rules and age limits; registration with the Malawi Communications Regulatory Authority where it applies and compliance with the Data Protection Act 2024 (consent for the anonymised pulse, data access and deletion requests); treat bonus payouts as promotional payments with their own budget and tax treatment; and tune the caps and fraud rules on real data (SIM-swap and device checks for new accounts).
- **Community spaces.** Agreements with district councils and the Malawi Police Service so that registrations are checked and each community shows its real police office and community policing forum numbers; a staffed Ticheze Malawi desk with a written policy for national announcements (health and outbreak notices only with the Ministry of Health or a district health office); child tracking only with a published privacy notice and a data protection impact assessment under the Data Protection Act 2024, real pairing on the child's own phone with a visible notice the child cannot hide, and no location history kept longer than needed; real GPS from phones or tags instead of simulated paths.
- **Controls.** AML monitoring, sanctions screening, limits per KYC tier, reconciliation against the trust account, audit logging.

## Ticheze Malawi website

The full Ticheze Malawi social space in a browser (feed, photo posts, stories, likes, comments, business pages, Malawi pulse and bonus points paid into the MobiPeya wallet, after signing in or creating an account), with exploring Malawi beside it. "Share on Ticheze" on any event or place starts a post, and "Help me write" suggests captions in English or Chichewa. Anyone can browse without signing in:
`https://ekbn79.github.io/peya/ticheze/` (or `#/malawi` on the app). It shows:

- **Events** found automatically in Ticheze posts (English and Chichewa): what, when, where and the price, with how sure the detector is.
- **Places to visit, hospitals and clinics, schools** near the reader, live from OpenStreetMap (Overpass API, no key). If that can't be reached, a built-in list of well-known places with rough positions is used.
- **Smart search** in English or Chichewa ("hospital open now", "chipatala ku Zomba", "zochitika sabata ino") and a ranking that explains itself (distance, match, open now, talked about on Ticheze, what you tend to open).
- **Pay with MobiPeya**: anything with a price opens a payment request, as a link into the MobiPeya pay screen (`#/pay/<QR text>`) and as a QR code to scan with the app. Merchant and amount are fixed by the code.

All of the "AI" runs in the browser (`packages/core/src/discover.ts`): no outside AI service. The public feed and events are also on the API at `GET /api/social/public/feed` and `GET /api/social/public/events` (no sign-in).
