# Initial code audit

Audit date: 2026-12-15  
Audited ref: `refactor/afrodar-app-structure`  
Audited file: `index.html`  
Verified blob SHA: `e5f9dc79ec4ac293ebd135ea516f9e6a5797c16c`

## Scope and method

This is a static source inspection of the repository's existing HTML export. It is not a browser/runtime test, security review, or proof that every visible control works.

## Verified file characteristics

- The repository's main application artifact is a single `index.html` file of approximately 413 KB and 3,246 lines.
- The document title is `React Artifact`.
- The document contains a React root element with id `root`.
- The HTML contains 10 inline script elements; no external script `src` URLs were found.
- The main module script is approximately 326 KB and contains bundled/minified React application code.
- No ES module import specifiers were found in the inspected file.
- No `package.json`, lockfile, test runner, or application source tree was present at the start of this audit.
- The HTML references two local font files under `/fonts/`: `OptimisticAI_VF_Optimized.woff2` and `OptimisticMono_W_TextRegular.woff2`. Those files were not present in the repository tree at audit time.
- A Google Fonts stylesheet URL for Tajawal is referenced in the document.

## Runtime and hosting dependencies

The export includes host-injected scripts marked with Meta AI attributes, including safe-area handling, records-write guarding, device permissions, external-link handling, and app-link handling.

The bundled client has a helper that sends JSON POST requests to the relative path `actions`, using a request shape with an action name and arguments. It expects a JSON response and returns the response's `data` field; it throws when the HTTP response is not successful or contains an error.

This means the export's data operations are not yet a self-contained backend implementation. The relative `actions` endpoint and the Meta AI host scripts/runtime contract must be understood and replaced or implemented before independent hosting can be considered complete.

The inspected code references the following records operations:
- `records.create`
- `records.delete`
- `records.list`
- `records.replace`

The exact payload schemas, persistence guarantees, authorization model, and production hosting behavior have not yet been documented or verified.

## Feature signals found in the bundled code

Static text and symbol inspection found references related to products, merchants/stores, reels/video, messages/chats, orders, invoices, profiles, settings, and support. These are feature signals only; they do not establish that the flows are complete or functional.

No clear login/register/authentication implementation was found by searching the inspected bundle for common auth terms. This is not proof that authentication is absent; it may be handled by the host or implemented without those terms.

## Data collections referenced by the client

Static extraction found these collection names in client-side record operations:

- `blocked_contacts`
- `business_account`
- `merchant_disputes`
- `merchant_products`
- `merchant_settings`
- `merchant_type`
- `personal_account`
- `registration_profile`
- `subscription_requests`
- `support_requests`

These names reveal the data areas expected by the client, but they do not define a complete database schema. Field validation, ownership rules, privacy boundaries, and access control still need to be designed and verified before a production backend is implemented.

## Migration risks

1. The original export is a bundled artifact, not a clean maintainable source tree.
2. Host-provided Meta AI scripts and the relative `actions` endpoint may prevent the export from working when served as a plain static HTML file.
3. Referenced local fonts are missing from the repository.
4. Demo-looking records and UI labels are present; production data behavior has not been verified.
5. The app has not yet been run in a controlled browser outside its original host.

## Recommended next steps

1. Preserve the original `index.html` unchanged.
2. Map each screen, navigation action, and user interaction from the UI.
3. Extract the exact records action payloads and response assumptions from the bundle.
4. Determine which host scripts are essential, which can be replaced, and which are only preview conveniences.
5. Recreate the runtime in a separate source entry point and validate it against the original before switching the app entry point.
6. Select Vite/Capacitor or another build and mobile packaging path only after the standalone runtime has been proven.

## Non-claims

This audit does not claim that a backend exists, that authentication is implemented, that all listed features work, or that the project is ready for mobile packaging.
