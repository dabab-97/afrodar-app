# Afrodar frontend design reference

## Source files and preservation rules

- The root `index.html` on `refactor/afrodar-app-structure` is the original Meta AI export (blob SHA `e5f9dc79ec4ac293ebd135ea516f9e6a5797c16c`). It is the primary source for the existing app's wording, fields, workflows, and interaction behavior.
- Keep the root `index.html` and `main` branch unchanged. Implement the maintainable version only in `frontend/`.
- Do not replace the original product with a new marketing landing page. The current starter landing page is only scaffolding and is not a faithful recreation.

## Original Afrodar logo — FOUND

The standalone logo supplied in an earlier conversation was located in the user's Library:

- File: `46489.webp` (uploaded 2026-12-12; standalone 1280 × 1280 image).
- It is the circular navy-and-gold company crest, not a generated monogram.
- Outer ring: Arabic company name and English `AFRODAR FOR MULTI ACTIVITIES CO. LTD`, with gold stars at the sides.
- Center: blue-and-gold compass/star motif crossed by a rising diagonal gold arrow.
- Use this exact artwork as the app/company logo. Do not redraw it, replace it with an A letter, or use a text-only wordmark where the logo is expected.
- The same original logo is visible in the user's earlier app-showcase images.

## Visual reference images found in previous conversations

1. `Afrodar App Ecosystem Showcase(1).png` (2026-12-07): comprehensive Arabic/English presentation board. It shows splash, login/register, home video feed, store, chats, conversation, voice call, video call, contacts/friends, profile, merchant dashboard, wallet, orders, and settings.
2. `Afrodar App Ecosystem Showcase.png` (2026-12-07): related board with the brand panel and detailed feed, store, chats, conversation, voice call, video call, contacts, profile, merchant dashboard, and settings.
3. `Afrodar Blue and Gold App Showcase.png` (2026-12-09): blue/gold board with splash, login, video feed, store, chats, profile, and merchant dashboard.
4. `47043.png` (2026-12-09): another full app showcase image with the same circular company logo and multiple phone screens.

Treat these as visual references, not proof that every pictured function is already implemented in the original HTML or backend. Preserve their visual hierarchy and recognizable layout when building the matching screens.

## Brand identity

- Navy: `#071F45`
- Deep navy: `#0A1A35`
- Blue: `#0A2A5E`
- Gold: `#D4AF37`
- White/light surfaces for forms and catalogue pages.
- Use the supplied circular logo. Gold is an accent; navy is the main brand surface and primary action color.
- Arabic is RTL; English is LTR. Keep language switching available from the entry/login experience and throughout the app.
- Mobile-first sizing and bottom navigation are essential.

## Visual showcase screen inventory

The earlier showcase boards establish these screens and visible patterns:

- Splash: deep navy background, exact circular crest, AFRODAR wordmark, `Connect • Discover • Shop`, city/night imagery or a restrained branded background, loading state.
- Welcome/login: logo, AFRODAR, Arabic welcome text, language selector, sign-in and create-account actions, divider, Google/Apple/Facebook visual entry points, guest browsing link.
- Home/reels feed: brand header, search and notifications, tabs `لك`, `المتابعون`, `الأصدقاء`; vertical video; creator avatar/follow, like, comment, share, gift actions; caption/creator; linked product card and shopping CTA.
- Store: search, cart, promotional banner, category shortcuts (clothing, electronics, home/kitchen, beauty/care), featured/trusted stores, product cards with image, title, price, rating, and cart action.
- Chats list: title, search, filters for all/friends/stores, conversation rows with avatar, preview, time, unread count, compose action.
- Conversation: contact/store header, online state, voice/video call shortcuts, message bubbles, product card sharing, voice-note playback, attachment and composer controls.
- Voice call and video call: participant identity, duration/status, mute, speaker, camera, and end-call controls.
- Contacts/friends: contact search, optional phone-contact sync, friend list and online indicators, friend requests with accept/reject actions.
- Profile: profile photo, verified name/handle, follower/following/likes stats, edit-profile action, posts/products/orders tabs, media grid.
- Merchant dashboard: store identity and verification, sales/follower/rating stats, quick links for products/orders/analytics, recent orders and upgrade/plan actions.
- Wallet: balance, deposit/withdraw/transfer/transactions actions, transaction history.
- Orders: all/in-progress/delivered filters, order number, status, date, product thumbnail, tracking action.
- Settings: language, appearance/theme, privacy/security, notifications, contacts, help/support, about, logout.

## Existing original-export information architecture

The current Meta AI export's primary app tabs are exactly:

- `الدردشات`
- `المتجر`
- `الريلز`
- `الفواتير`
- `الضبط`

Keep this existing hierarchy and wording when reconstructing the exported app. The separate showcase boards include a different bottom-navigation concept (`الرئيسية`, `المتجر`, `نشر`, `الرسائل`, `حسابي`). Do not silently combine the two navigation models: preserve the exported app's actual structure and use the showcase as a visual/product reference unless a deliberate navigation decision is made.

## Original-export workflows and exact field concepts

### Merchant plans and store setup
- Merchant levels: `التاجر الصغير` and `التاجر الكبير`.
- Small merchant plan: monthly or yearly; monthly flexibility; product image allowance shown as 50.
- Large merchant plan: monthly or yearly; product image allowance shown as 150; bulk/retail controls and inventory options.
- Store profile: store logo/photo, store name, business contact phone/email, description, visibility, phone visibility.
- Merchant type change and plan selection are separate flows; preserve their prompts and plan details.

### Product creation, editing, and catalogue
- Product name, price, description, available quantity, country, city, category, condition (new/used/refurbished), minimum order, retail/wholesale sale type.
- Product media: multiple photos and video presentation; preserve previous/next controls and image count.
- Inventory quantity and stock states: available, low, nearly out, out of stock.
- Catalogue search/filter concepts include price, country, city, category, and retail/wholesale.
- Product details include merchant, location, stock, category, minimum order, condition, and sale type.
- Preserve the original export's validation messages and edit/save/cancel actions.

### Chat and communication
- Chat search by merchant or customer; conversation status and last-seen information.
- Message types shown in the export: text, voice note, image, video, location, contact, and document attachment affordances.
- Voice note recording, playback, stop/send, cancel, and duration.
- Message delivery states: sent, received, read.
- Voice/video call entry points and call controls.
- Some upload and map affordances in the original export explicitly report unavailable functionality; do not falsely present these as working backend features.

### Invoices and disputes
- Invoice detail fields: invoice number, product type, purchase date, purchase price, merchant name, country, item count, estimated delivery time.
- Dispute form: order/invoice number, dispute type, delay days, damage state, evidence photo, description; previous disputes and statuses.
- Dispute types include delivery delay and damaged product; preserve status such as under review/resolved.

### Account, privacy, settings, and support
- Personal account and business account are distinct.
- Personal fields include name, personal phone, email, date of birth, and password.
- Privacy controls include store visibility, phone visibility, last-seen visibility, who can message, and who can see products.
- Blocked names/shops list with unblock action.
- Notification preferences for orders, chats, and offers.
- Appearance: dark/light mode and font size (small/medium/large).
- Help FAQ and support contact form.
- Logout confirmation.

## Current implementation boundary

- `frontend/` is currently an early React/Vite starter with OTP wiring and a marketing-style landing page; it is not yet a recreation of the screens above.
- Replace that invented landing-page structure with the actual app shell and screen components, using the original HTML for behavior/text and the showcase images for visual arrangement.
- Do not claim pixel-perfect parity until the React screens have been visually compared against the reference images.
- Do not claim every feature is live merely because a visual screen exists. Backend/API integration must be tested separately.
