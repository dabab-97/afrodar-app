import test from "node:test";
import assert from "node:assert/strict";
import { FxService, MemoryFxCache, FxError, FrankfurterProvider } from "../backend/fx/service.mjs";

test("fetches, validates and caches a Frankfurter rate", async () => {
  let calls = 0;
  const provider = {
    async getRate(base, quote) {
      calls++;
      return { base, quote, rate: 0.92, rateDate: "2026-12-16", provider: "Frankfurter API v2", source: null };
    },
  };
  const now = () => new Date("2026-12-16T12:00:00.000Z");
  const service = new FxService({ provider, cache: new MemoryFxCache(), now });
  const first = await service.convert(100, "USD", "EUR");
  const second = await service.getRate("USD", "EUR");
  assert.equal(first.convertedAmount, 92);
  assert.equal(first.stale, false);
  assert.equal(second.rate, 0.92);
  assert.equal(calls, 1);
});

test("serves stale cached rates when provider is unavailable", async () => {
  const cache = new MemoryFxCache();
  await cache.set({
    base: "USD", quote: "EUR", rate: 0.9, rateDate: "2026-12-15",
    provider: "Frankfurter API v2", source: null, fetchedAt: "2026-12-15T00:00:00.000Z",
  });
  const service = new FxService({
    provider: { async getRate() { throw new Error("offline"); } },
    cache,
    now: () => new Date("2026-12-16T12:00:00.000Z"),
  });
  const result = await service.getRate("USD", "EUR");
  assert.equal(result.rate, 0.9);
  assert.equal(result.stale, true);
  assert.match(result.warning, /not current/i);
});

test("blocks SDG conversions pending market suitability review", async () => {
  const service = new FxService();
  await assert.rejects(service.getRate("USD", "SDG"), (error) =>
    error instanceof FxError && error.code === "CURRENCY_DISABLED");
});

test("rejects malformed currency codes and negative amounts", async () => {
  const service = new FxService();
  await assert.rejects(service.getRate("US", "EUR"), { code: "INVALID_CURRENCY" });
  await assert.rejects(service.convert(-1, "USD", "EUR"), { code: "INVALID_AMOUNT" });
});

test("Frankfurter adapter validates provider payload", async () => {
  const provider = new FrankfurterProvider({
    fetchImpl: async (url) => ({
      ok: true,
      async json() {
        assert.match(url, /\/v2\/rate\/USD\/EUR\?expand=providers$/);
        return { base: "USD", quote: "EUR", rate: 0.92, date: "2026-12-16" };
      },
    }),
  });
  const result = await provider.getRate("USD", "EUR");
  assert.equal(result.rate, 0.92);
  assert.equal(result.rateDate, "2026-12-16");
});
