# Afrodar frontend design reference

## Source of truth

The root `index.html` is the original Meta AI export and remains unchanged. The new `frontend/` application is a separate implementation. Use the original export as the reference for product structure and interaction patterns; do not redesign the product independently.

## Brand palette

The original interface contains these explicit brand color tokens:

- Navy: `#071F45`
- Deep navy: `#0A1A35`
- Blue: `#0A2A5E`
- Gold: `#D4AF37`

The new frontend theme has been moved from the provisional green palette to these navy/gold brand colors. Keep gold as an accent, not the dominant surface color. Prefer the original navy for primary actions, selected states, and navigation.

## Original product navigation and elements

The original interface labels these primary areas:

- Chats / الدردشات
- Store / المتجر
- Reels / الريلز
- Invoices / الفواتير
- Settings / الضبط

Other original UI concepts visible in the export include account registration and verification, personal and business account details, merchant type and subscription plans, store settings, product inventory and editing, product images/video, disputes, blocked contacts, notifications, privacy, appearance, help and support, and logout.

Retain these concepts and their established wording and hierarchy when implementing the new frontend. Do not invent a different information architecture without an explicit product decision.

## Logo asset

No standalone logo image file was found in the repository's `public/` directory during this inspection. Do not fabricate a replacement logo or claim the lettermark in the starter is the official logo. Use the verified brand palette until the original logo asset is located or supplied.

## Implementation boundary

- Keep root `index.html` unchanged.
- Continue implementing only inside `frontend/` and supporting documentation.
- Rebuild components in maintainable React modules, preserving original product behavior and mobile-first layout.
- Do not claim pixel-perfect parity until screens have been compared visually against the original export.
