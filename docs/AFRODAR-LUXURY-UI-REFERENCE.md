# AFRODAR Luxury UI — Approved Visual Direction

**Status:** Approved visual direction, 2026-12-20  
**Reference name:** AFRODAR Luxury UI  
**Reference image:** Generated six-screen concept shown in the 2026-12-20 conversation (splash/brand, home, marketplace, reels, chat, profile). The visual target is royal navy + clean white + restrained champagne gold.

## Non-negotiable scope
- Visual redesign only. Do not change app behavior, features, routes, data models, Supabase queries, RLS, permissions, authentication, checkout, messaging, calls, notifications, admin decisions, or merchant workflows.
- Preserve all current functionality and existing content. Do not remove or rename navigation items or features.
- Work only on `refactor/afrodar-app-structure`; never push this visual work to `main` directly.
- Verify build and preview deployment before telling the user it is live.

## Design system
- Navy: `#10284F` (primary identity, headers, primary actions, navigation).
- Deep navy: `#07162D` (dark surfaces / dark-mode canvas).
- White: `#FFFFFF` (main light-mode canvas and cards).
- Champagne gold: `#C6A45C` (small premium accents, selected states, ratings, highlights; never heavy borders everywhere).
- Pale neutral: `#F7F8FA` and border `#E7EAF0`.
- Typography: preserve Arabic readability and existing font-size preferences; keep current Tajawal/system fallbacks.
- Components: refined rounded cards, subtle shadows, thin neutral dividers, clear icon hierarchy, consistent spacing, strong product photography.

## Screen coverage
Apply the same visual language across login/onboarding, home, marketplace, product listing/detail, cart/checkout, merchant storefront and management, reels, chat and attachments, voice/video call surfaces, profile, settings, invoices, disputes, and admin control center. Reels/video content should retain its full-screen media-first behavior. Chat should retain its current composer, attachment actions, and navigation behavior.

## Acceptance checks
1. No functional JavaScript or Supabase changes in a pure theme pass.
2. Existing routes, buttons, navigation, forms, and user flows remain intact.
3. Light mode is white/navy/gold; dark mode is deep navy/white/gold and user-selected theme persists as before.
4. Gold is used sparingly; avoid thick gold borders around every input/card.
5. Arabic/English layout and RTL/LTR remain supported.
6. Build passes; preview deploy completes successfully before sharing the preview.
