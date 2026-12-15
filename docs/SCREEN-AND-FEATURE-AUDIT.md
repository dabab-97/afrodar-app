# Screen and feature audit

Audit date: 2026-12-15  
Ref: `refactor/afrodar-app-structure`  
Source file: `index.html`  
Source SHA inspected: `e5f9dc79ec4ac293ebd135ea516f9e6a5797c16c`

## Important limitation

This is a static inspection of the bundled source. No browser session, device interaction, API server, or external Meta AI host was available for runtime verification. The findings below distinguish UI/code evidence from features that are actually connected to persistent services.

## Main navigation found

The app defines a fixed five-item bottom navigation:

1. Chats — `chats`
2. Store — `market`
3. Reels — `reels`
4. Invoices — `invoices`
5. Settings — `settings`

The initial selected page state is `reels`. A separate floating store/control entry is present and routes into merchant or warehouse areas depending on the current account state.

## Screen and workflow inventory

| Area | Evidence in source | Current confidence |
| --- | --- | --- |
| Reels/feed | Main navigation item; sample post and promotion copy embedded in the bundle | UI exists; real feed service unverified |
| Store/marketplace | Product search, categories, product details, merchant navigation, product creation/editing | UI exists; product records use the host records API |
| Merchant area | Small/large merchant selection, subscription plans, merchant dashboard/warehouse flows | UI exists; subscription and merchant records use the host records API |
| Chats | Contact/chat UI, text entry, voice-message controls, call screen controls | UI exists; no persistent chat/message collection found |
| Invoices/orders | Invoice labels, sample invoice records, order references and status copy | UI/data examples exist; no invoice or order collection found |
| Settings | Language, notifications, privacy, appearance, dark mode, blocked contacts, personal/business account details | Several settings and account records use the host records API |
| Support | Support message form | Writes to `support_requests` through the host records API |
| Disputes | Merchant dispute form and status list | Uses `merchant_disputes` records |
| Subscription request | Merchant plan form, identity/selfie completion flags, request submission | Uses `subscription_requests` and `registration_profile`; actual identity upload/verification is not established by this audit |

## Persistence map

The source calls the host records API for these collections:

- `merchant_products`: product records are listed, created, and replaced.
- `merchant_settings`: merchant preferences/settings are loaded and saved.
- `personal_account`: personal account details are loaded and saved.
- `business_account`: business account details are loaded and saved.
- `registration_profile`: registration/profile fields and verification flags are saved.
- `merchant_type`: selected merchant category is saved.
- `merchant_disputes`: disputes are created and listed.
- `blocked_contacts`: blocked names are created, listed, and deleted.
- `subscription_requests`: merchant subscription requests are created.
- `support_requests`: support requests are created.

No separate collection operation was found for chats/messages, invoices, or orders. This is not proof those features can never be connected elsewhere; it means the inspected client does not currently show a persistent records integration for them.

## Messaging, voice, and calls: key gap

- Chat messages are added to React component state in the inspected code.
- No `messages` or `chats` records collection was found.
- No `MediaRecorder`, `RTCPeerConnection`, or `WebSocket` implementation was found.
- The visible call controls and call timer do not establish a real audio/video connection.
- A `getUserMedia` reference occurs in a Meta AI host permission wrapper, not as an app-level recording or calling implementation in the inspected bundle.
- The voice-message control currently adds a placeholder voice-message item to client state; a recorded audio blob/file upload path was not found.

Therefore chat persistence, actual voice recording/playback, and live voice/video calling must be treated as unimplemented or unverified until a real service and device test prove otherwise.

## Authentication and identity gap

The source contains account/profile forms and a sign-out label, but no clear login, password authentication, session management, or authorization implementation was identified. A profile record and identity/selfie flags are not equivalent to secure authentication or verified identity.

## Data and product integrity concerns

- Product image/video flags and image counts appear in product data, but a complete media upload/storage pipeline was not established.
- Invoice/order content includes bundled example records; a production order lifecycle and invoice persistence layer were not found.
- Several sample names, product entries, offers, and merchant details are embedded in the bundle.
- Client-side collection names and payloads are not a security model. A production backend must enforce ownership, validation, permissions, and privacy server-side.

## Recommended build order

1. Prove the app can run outside the Meta AI artifact host, without changing the original export.
2. Replace or implement the `actions` service contract and define secure data ownership.
3. Establish authentication and account roles before exposing merchant or customer data.
4. Implement persistent orders and invoices, including order state transitions.
5. Implement persistent messaging, then audio/video calling as a separate real-time service.
6. Implement media upload/storage and identity verification with explicit provider and privacy decisions.
7. Add automated tests and device-level checks before choosing the final mobile packaging configuration.

## Explicit non-claims

This audit does not claim the app has working authentication, production orders/invoices, persistent chats, real audio/video calls, verified identity checks, or a production-ready backend. Those capabilities remain open work.
