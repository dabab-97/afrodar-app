/**
 * Afrodar FX service — provider-neutral, framework-independent.
 * Frankfurter values are indicative reference rates, never settlement quotes.
 */
const DEFAULT_PROVIDER = "Frankfurter API v2";
const DEFAULT_BASE_URL = "https://api.frankfurter.dev";
const CODE = /^[A-Z]{3}$/;

export class FxError extends Error {
  constructor(message, code = "FX_ERROR") {
    super(message);
    this.name = "FxError";
    this.code = code;
  }
}

export class MemoryFxCache {
  #entries = new Map();

  async get(base, quote) {
    return this.#entries.get(`${base}:${quote}`) ?? null;
  }

  async set(record) {
    this.#entries.set(`${record.base}:${record.quote}`, record);
  }
}

export class FrankfurterProvider {
  constructor({ baseUrl = DEFAULT_BASE_URL, fetchImpl = globalThis.fetch } = {}) {
    if (typeof fetchImpl !== "function") {
      throw new FxError("A fetch implementation is required.", "CONFIG_ERROR");
    }
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.fetchImpl = fetchImpl;
  }

  async getRate(base, quote) {
    const url = `${this.baseUrl}/v2/rate/${base}/${quote}?expand=providers`;
    const response = await this.fetchImpl(url, {
      headers: { accept: "application/json" },
    });

    if (!response.ok) {
      throw new FxError(`Frankfurter request failed (HTTP ${response.status}).`, "PROVIDER_ERROR");
    }

    const payload = await response.json();
    const item = Array.isArray(payload) ? payload[0] : payload;
    if (!item || item.base !== base || item.quote !== quote ||
        !Number.isFinite(Number(item.rate)) || Number(item.rate) <= 0 ||
        typeof item.date !== "string") {
      throw new FxError("Frankfurter returned an invalid rate payload.", "INVALID_PROVIDER_RESPONSE");
    }

    return {
      base,
      quote,
      rate: Number(item.rate),
      rateDate: item.date,
      provider: DEFAULT_PROVIDER,
      source: item.providers ?? item.provider ?? null,
    };
  }
}

/**
 * cache contract:
 *   get(base, quote) -> record|null
 *   set(record) -> void
 * Supply a persistent Supabase-backed adapter in the server composition root.
 */
export class FxService {
  constructor({
    provider = new FrankfurterProvider(),
    cache = new MemoryFxCache(),
    cacheTtlMs = 6 * 60 * 60 * 1000,
    now = () => new Date(),
    blockedCurrencies = ["SDG"],
  } = {}) {
    if (!cache || typeof cache.get !== "function" || typeof cache.set !== "function") {
      throw new FxError("Cache must implement async get() and set().", "CONFIG_ERROR");
    }
    this.provider = provider;
    this.cache = cache;
    this.cacheTtlMs = cacheTtlMs;
    this.now = now;
    this.blockedCurrencies = new Set(blockedCurrencies.map((code) => String(code).toUpperCase()));
  }

  async getRate(baseInput, quoteInput, { forceRefresh = false, allowStale = true } = {}) {
    const base = String(baseInput ?? "").toUpperCase();
    const quote = String(quoteInput ?? "").toUpperCase();
    if (!CODE.test(base) || !CODE.test(quote)) {
      throw new FxError("Currency codes must be three-letter ISO-style codes.", "INVALID_CURRENCY");
    }
    if (this.blockedCurrencies.has(base) || this.blockedCurrencies.has(quote)) {
      throw new FxError("Conversion involving this currency is not enabled pending rate suitability review.", "CURRENCY_DISABLED");
    }

    const fetchedAtNow = this.now().toISOString();
    if (base === quote) {
      return {
        base, quote, rate: 1, rateDate: fetchedAtNow.slice(0, 10),
        provider: "Afrodar identity rate", source: null,
        fetchedAt: fetchedAtNow, stale: false,
      };
    }

    const cached = await this.cache.get(base, quote);
    const cachedAt = cached?.fetchedAt ? Date.parse(cached.fetchedAt) : NaN;
    const cacheIsFresh = Number.isFinite(cachedAt) &&
      this.now().getTime() - cachedAt < this.cacheTtlMs;

    if (!forceRefresh && cached && cacheIsFresh) {
      return { ...cached, stale: false };
    }

    try {
      const current = await this.provider.getRate(base, quote);
      const record = { ...current, fetchedAt: this.now().toISOString() };
      await this.cache.set(record);
      return { ...record, stale: false };
    } catch (error) {
      if (allowStale && cached && Number.isFinite(Number(cached.rate)) && Number(cached.rate) > 0) {
        return { ...cached, stale: true, warning: "Cached exchange rate; not current." };
      }
      throw error instanceof FxError
        ? error
        : new FxError("Unable to retrieve an exchange rate.", "PROVIDER_ERROR");
    }
  }

  async convert(amountInput, from, to, options) {
    const amount = Number(amountInput);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new FxError("Amount must be a non-negative number.", "INVALID_AMOUNT");
    }
    const fx = await this.getRate(from, to, options);
    return {
      amount,
      convertedAmount: amount * fx.rate,
      base: fx.base,
      quote: fx.quote,
      rate: fx.rate,
      rateDate: fx.rateDate,
      provider: fx.provider,
      source: fx.source,
      fetchedAt: fx.fetchedAt,
      stale: fx.stale,
      ...(fx.warning ? { warning: fx.warning } : {}),
    };
  }
}
