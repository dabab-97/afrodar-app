# Afrodar FX service

Framework-independent exchange-rate service for marketplace display only.

## Current implementation

- Frankfurter API v2 adapter at `https://api.frankfurter.dev`.
- Three-letter currency-code validation and positive-rate validation.
- Injectable cache contract, with an in-memory adapter for local tests only.
- Fresh-cache reuse, explicit force refresh, and clearly marked stale-cache fallback.
- Rate provenance: base/quote, rate, provider/source metadata, observation date, and fetch timestamp.
- SDG conversions are blocked by default until the USD/SDG quote and suitability for Sudan are reviewed.
- No payment, checkout, invoice, or settlement conversion behavior.

## Important deployment requirement

The included `MemoryFxCache` is process-local and is **not production persistence**. Before deployment, inject a Supabase/PostgreSQL-backed implementation of the documented `get(base, quote)` / `set(record)` cache contract. Do not deploy multiple API instances with only the memory cache: each instance would have a different cache and a restart would clear it.

The repository has not selected an API framework/runtime yet, so this module deliberately does not invent an HTTP route or framework dependency. Mount it behind an authenticated/validated Afrodar API route when that decision is made. Marketplace read-only rate lookup may be public if the route has strict currency validation and rate limiting.

## Run tests

From the repository root with Node.js 18+:

```sh
node --test tests/fx-service.test.mjs
```

Frankfurter rates are indicative reference rates, not executable market quotes. Never use them for payment settlement.
