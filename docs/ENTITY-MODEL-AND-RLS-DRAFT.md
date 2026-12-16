# Afrodar App — Entity Model and RLS Review Draft

Status: review draft only — **not an approved database schema**  
Prepared: 2026-12-16  
Source: static inspection of `index.html` on `refactor/afrodar-app-structure`  
Original export SHA: `e5f9dc79ec4ac293ebd135ea516f9e6a5797c16c`

## 1. What the current client actually persists

The export calls the host `actions` endpoint for ten collection names. The fields below are observed client payloads, not confirmed production data types or constraints.

| Existing collection | Observed payload fields | Important gap |
| --- | --- | --- |
| `registration_profile` | `name`, `phone`, `country`, `merchant`, `plan`, `idVerified`, `selfieVerified` | No Auth user ID; verification flags do not prove identity verification. |
| `personal_account` | `name`, `phone`, `email`, `birthdate`, `country` | No Auth user ID; sensitive birthdate/contact data. |
| `business_account` | `name`, `phone`, `email`, `country`, `description`, `hidePhone`, `whoSees`, `hideLastSeen`, `whoCanMessage`, `whoCanSeeProducts` | No owner or merchant ID. |
| `merchant_settings` | `name`, `country`, `city`, `language`, `notifications`, `notifOrders`, `notifChats`, `notifOffers`, `hidePhone`, `whoSees`, `hideLastSeen`, `whoCanMessage`, `whoCanSeeProducts`, `paymentMethod`, `darkMode`, `fontSize` | No owner ID; account-vs-device settings are not distinguished. |
| `merchant_type` | `merchant` (`small` or `large`) | No owner ID or relationship to a business profile. |
| `merchant_products` | `merchant`, `merchantName`, `name`, `price`, `description`, `quantity`, `condition`, `country`, `city`, `minOrder`, `category`, `wholesale`, `retail`, `imageCount`, `hasVideo` | No owner/business ID, currency, media paths, publication status, or moderation state. |
| `merchant_disputes` | `orderNumber`, `type`, `description`, `status`, optional `delayDays` or `damageStatus` | No order ID, claimant ID, merchant ID, or evidence attachments. |
| `blocked_contacts` | `name` | Name-only blocking is ambiguous; no blocked user ID or owner ID. |
| `subscription_requests` | `merchant`, `plan`, `name`, `phone`, `country` | No requester ID, merchant ID, payment state, or review actor. |
| `support_requests` | `name`, `message` | No requester ID, ticket state, assignment, or response history. |

The client currently lists several collections without a user filter. This must not be copied into the Supabase implementation: authenticated ownership and server/database policies must scope private records.

## 2. Proposed domain model for review

This is a conceptual target, not SQL. It separates authentication identity from public profile data and merchant ownership.

1. **profiles** — one row per `auth.users.id`; display name, phone, country, preferred language, account state. Arabic (`ar`) is the default application language; English (`en`) is available from the login screen and throughout the app. Persist the user's selected language preference so it remains consistent across sessions and devices.
2. **personal_profiles** — optional one-to-one personal details; birthdate should be optional and collected only if a real product need is confirmed.
3. **business_profiles** — exactly one business/store row per authenticated user (`user_id UNIQUE`); business contact and visibility preferences live here. The same row carries a `merchant_level` value of `small` or `large`. A user may upgrade or downgrade this level without creating another store, changing the store ID, or losing products and history.
4. **merchant_settings** — settings owned by a user or business account; distinguish account-wide preferences from device-local preferences. The app theme follows the phone's system appearance by default (system), with manual light and dark overrides that persist until the user changes them back.
5. **merchant_products** — products owned by the single business profile, not by the client-supplied merchant label. Keep the same products and business relationship when merchant level changes. Add explicit currency and publication/moderation state before public listing.
6. **merchant_disputes** — private case records linked to a real order once the order model exists. Until then, order number is only an unverified external reference.
7. **blocked_users** — private block relationships keyed by owner user ID and blocked user ID. Keep a separate free-text contact block only if legacy compatibility requires it.
8. **subscription_requests** — requester user ID, selected business/merchant type, plan, and review state. Payment must not be inferred from a selected plan.
9. **support_requests** — required requester user ID (`auth.uid()`), message, status, timestamps, and staff assignment. Support and complaints require authentication; anonymous intake is not allowed.
10. **registration_profiles** — retain as a temporary onboarding/application record only if the onboarding workflow needs a separate lifecycle. Otherwise migrate its non-verification fields into `profiles` / `business_profiles`. Identity/selfie verification requires a separately approved provider, retention policy, and private storage design.

### Explicitly not modeled yet

- Orders, invoices, payments, chat messages, reels/feed posts, follows/friendships, notifications, and calls.
- The inspected client shows UI or sample content for some of these, but no authoritative persistent record contract.
- Do not create placeholder production tables for these features until their workflows and ownership rules are specified.


## Confirmed product decision — single store with two levels (2026-12-16)

- Each user account may own **one store only**. Enforce this with a unique owner relationship (one `business_profiles` row per `user_id`).
- That same store can change between `small` and `large` merchant levels. This is a level change on the existing store, not creation of a second store.
- Preserve the store's stable ID, products, profile, and history across upgrades/downgrades.
- Small and large merchants have different permissions/capabilities and different dashboards. The app should show the appropriate dashboard and controls for the current level; the backend must also enforce the level-based permissions (hiding a button is not security).
- The exact permission matrix and any approval/payment requirements for changing level remain to be specified. Do not assume a paid upgrade or auto-approve a request until that workflow is decided.


## Confirmed appearance and theme decision — 2026-12-16

- Support both light and dark themes throughout the app.
- Default to the device's system appearance setting (system) when the user has not selected a manual preference.
- Provide a manual choice for Light or Dark in app settings.
- Persist a manual theme choice so it remains active across app launches; changing the phone's appearance should affect the app again when the preference is set back to System.
- Apply theme consistently across all screens, including login and onboarding. Keep theme preference separate from language preference.

## Confirmed application language decision — 2026-12-16

- Arabic is the default language when the app first opens, including the login screen.
- English is available as an immediate language switch on the login screen and remains switchable throughout all app pages.
- Persist the user's chosen language preference and apply it consistently across the app after login and on later visits.
- Keep language selection independent from phone country, account type, and merchant level; do not infer language from country or phone prefix.

## Confirmed authentication identifiers — 2026-12-16

- Users may sign in using either their phone number or their email address.
- Phone number is the primary/preferred identifier in the product experience; email is also supported as an alternative login method.
- Treat phone and email as separate verified authentication identifiers. Do not treat an unverified phone/email value in a profile row as proof of identity or allow duplicate verified identifiers across accounts.
- Initial phone-login coverage: all Arab countries. Treat this as a configurable country allowlist based on ISO country codes, not a hard-coded single-country rule.
- Future scope: expand phone login to countries worldwide without changing user identity, account ownership, or the authentication data model. Expansion should primarily update country eligibility/configuration and confirm SMS/OTP delivery coverage, sender requirements, and costs for each region.
- The SMS/OTP delivery provider and its country coverage remain to be selected. Keep the provider integration replaceable and do not hard-code a vendor.
- Authentication must use Supabase Auth; profile ownership continues to derive from `auth.uid()`, not from a client-supplied phone or email.

## 3. Initial ownership and access matrix

| Data | Anonymous | Authenticated owner | Other user | Merchant staff/admin |
| --- | --- | --- | --- | --- |
| `profiles` | No private read | Read/update own row | Only explicitly public fields through a safe public view | No blanket access |
| `personal_profiles` | No | Read/update own row | No | No by default |
| `business_profiles` | Public fields only, if published | Manage owned business | Public fields only, subject to visibility | Explicit support/moderation role only |
| `merchant_settings` | No | Manage own settings | No | No |
| `merchant_products` | Published products only, if marketplace is public | Manage products for owned business | Published fields only | Explicit moderation role |
| `merchant_disputes` | No | Read/create own case; limited updates | No | Assigned case access only |
| `blocked_users` | No | Manage own block list | No | No |
| `subscription_requests` | No | Create/read own request | No | Explicit subscription-review role |
| `support_requests` | No | Create/read own tickets | No | Explicit support role, limited to assigned/authorized cases |
| `registration_profiles` | No | Read/update own onboarding record | No | Narrow, audited verification role only |

All exposed tables must have RLS enabled. Start from deny-by-default and add operation-specific policies. Never accept an owner ID from request JSON as proof of ownership; use `auth.uid()` in database policies and verified server identity.

## 4. Required client/API changes before secure persistence

- Establish Supabase Auth and a real authenticated session before creating personal/business records.
- Add server-derived `user_id` ownership and a stable `business_id` to merchant-owned records.
- Replace unfiltered collection listing with owner-scoped queries. Anonymous visitors may browse published products and public store fields only; expose a deliberately limited public view/policy that excludes phone numbers, private profile data, account settings, orders, disputes, and other private records. Interactions such as following, messaging, purchasing, and listing products require authentication.
- Change block records from display-name-only to a stable target user ID.
- Add idempotency records/constraints scoped to the authenticated actor; the current client keys alone are not a security or uniqueness guarantee.
- Define validation, pagination, sorting, rate limits, and error semantics in the new API contract.
- Store product media in private or deliberately public buckets with explicit object ownership policies. Do not treat `imageCount` / `hasVideo` as media storage.
- Do not collect or store identity documents/selfies until provider, purpose, reviewer access, retention, deletion, and legal requirements are approved.

## 5. Questions that block a safe first SQL migration

1. Which SMS/OTP delivery provider will be used, and does it cover all initially supported Arab countries?
2. Is the existing `registration_profile` a separate application workflow, or should its fields be merged into the main profile?
3. Who can review subscription requests and identity verification, and what exact data may those roles see?
4. For cross-country browsing, should Afrodar convert product prices into the viewer's selected-country currency using live exchange rates, or show each product in its original listing currency? This remains undecided; do not perform currency conversion until approved.

## Confirmed support and complaints access — 2026-12-16

- A user must be signed in to submit a support request or complaint. Anonymous/visitor submissions are not allowed.
- Every ticket must be associated with the authenticated requester using `auth.uid()`; never trust a requester ID supplied by the client.
- A user may create tickets and read only their own tickets. Other users must not be able to read or modify them.
- Support staff access must be granted through a separate, explicit role/assignment policy; do not grant broad staff access to ordinary users.
- Apply RLS with deny-by-default and test that anonymous users cannot create or read tickets and that cross-user ticket access is denied.

## 6. Safe next implementation milestone

After the remaining questions above are answered:
1. Approve the entity relationships and ownership rules.
2. Convert this matrix into executable RLS policies and negative security tests, including anonymous access tests proving only published public store/product fields are readable.
3. Create the first versioned SQL migration on this development branch.
4. Configure Auth and implement one vertical slice: signup/login → profile create/read/update → prove cross-user access is denied.
5. Implement public marketplace browsing with a strict field allowlist, then authenticated marketplace interactions and media storage.

## 7. Preservation and credential notes

- Keep the root `index.html` unchanged until a separately verified replacement is ready.
- Keep Supabase URL and publishable key in local environment configuration; do not commit actual values.
- Never put a Supabase secret/service-role key or database password in browser/mobile code, GitHub, screenshots, or chat.
- This draft does not create tables, policies, buckets, or live Supabase data.


## Confirmed currency decision — 2026-12-16

- Use the currency associated with the country the user has selected in Afrodar as the default marketplace currency context; do not infer it from GPS/device location.
- Represent currencies with ISO 4217 currency codes in stored data and APIs; do not rely on a symbol alone because symbols can be ambiguous.
- Keep the selected country and its currency mapping configurable so new countries/currencies can be added without changing the account identity model.
- This decision sets the default currency context only. Automatic foreign-exchange conversion for products listed in other countries has not been approved; keep cross-country conversion/display behavior open until specified.


## Confirmed dual-currency marketplace display — 2026-12-16

- On marketplace product cards/details, display **both** the equivalent price in the viewer's selected-country currency and the equivalent price in **USD** at the same time.
- The seller's canonical listing price remains stored in the store's original currency (ISO 4217 code). Display conversion must never overwrite or mutate that original price.
- Convert displayed values using a replaceable exchange-rate provider. Retain the rate, provider/source, and timestamp (`updated_at`) used for each conversion so the displayed equivalence is traceable.
- Show when the exchange rate was last updated. If offline, the app may use its last cached rate but must clearly label the rate as cached/stale rather than current.
- This decision approves dual-currency display only. Currency conversion and settlement behavior in cart, checkout, invoices, and actual payments remains a separate decision and must not be inferred from the display feature.


## Confirmed exchange-rate provider decision — 2026-12-16

- Select **Frankfurter API v2** as Afrodar's initial exchange-rate provider for indicative marketplace display conversions. Public API base: `https://api.frankfurter.dev`; use v2 endpoints, not the deprecated v1 interface.
- Rationale: no API key or signup, no fixed daily/monthly quota (abuse-prevention rate limiting still applies), free commercial use for Frankfurter's blended rates, open-source/self-hosting option, and broad currency coverage. This is appropriate for the early product stage and avoids introducing a paid dependency before usage is known.
- Treat the values as reference/mid-market display estimates, not executable market quotes or payment/settlement rates. Frankfurter states that its rates are published once or a few times per day by sources and that it provides no public-service SLA.
- Cache rates on Afrodar's backend; do not call the provider separately for every product card or directly expose the provider as a critical client dependency. Store the currency pair, rate, observation date, provider/source metadata (use `expand=providers` where useful), and retrieval/update timestamp. Label stale cached data clearly and never represent it as live.
- Frankfurter's currency catalogue includes `SDG` (Sudanese Pound), but catalogue presence alone does not establish a current usable USD/SDG quote or that the published reference rate reflects Sudan's market conditions. Before enabling SDG conversions, verify the live pair/coverage and assess whether the reference rate is suitable. If not, leave the SDG converted display unavailable or use a separately reviewed, explicitly labelled source; never silently substitute an assumed or unofficial rate.
- Keep the provider behind an internal exchange-rate adapter so it can be replaced or supplemented if Afrodar later needs intraday rates, stronger service guarantees, or market-specific coverage. Actual checkout, invoices, and payment settlement remain outside this decision.
