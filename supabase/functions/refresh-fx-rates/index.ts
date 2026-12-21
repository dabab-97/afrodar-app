import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json" },
});
const today = () => new Date().toISOString().slice(0, 10);
const asNumber = (value: unknown) => {
  if (typeof value === "string") value = value.replace(/,/g, "").trim();
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};
const codeOf = (item: any) => String(
  item?.currency_code ?? item?.code ?? item?.currency?.code ?? item?.currencyCode ?? ""
).toUpperCase();

function findUsdRecord(payload: any): any | null {
  const candidates: any[] = [];
  const visit = (value: any, depth = 0) => {
    if (depth > 5 || value == null) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (typeof value !== "object") return;
    if (codeOf(value) === "USD") candidates.push(value);
    for (const [key, child] of Object.entries(value)) {
      if (key.toUpperCase() === "USD" && child && typeof child === "object") {
        candidates.push({ code: "USD", ...(child as object) });
      } else if (child && typeof child === "object") visit(child, depth + 1);
    }
  };
  visit(payload);
  return candidates.find((item) =>
    asNumber(item.buy ?? item.buy_rate ?? item.buying ?? item.purchase) ||
    asNumber(item.sell ?? item.sell_rate ?? item.selling ?? item.sale) ||
    asNumber(item.average ?? item.avg ?? item.rate)
  ) ?? null;
}

async function getSdgRate() {
  const rateSudanUrl = "https://ratesudan.com/api/v1/rates";
  try {
    const response = await fetch(rateSudanUrl, {
      signal: AbortSignal.timeout(12000),
      headers: { Accept: "application/json", "User-Agent": "Afrodar-FX/1.0" },
    });
    if (!response.ok) throw new Error(`Rate Sudan HTTP ${response.status}`);
    const payload = await response.json();
    const item = findUsdRecord(payload);
    if (!item) throw new Error("USD bank rate was not found in Rate Sudan response");
    const buy = asNumber(item.buy ?? item.buy_rate ?? item.buying ?? item.purchase);
    const sell = asNumber(item.sell ?? item.sell_rate ?? item.selling ?? item.sale);
    const direct = asNumber(item.average ?? item.avg ?? item.rate);
    const rate = buy && sell ? (buy + sell) / 2 : direct ?? buy ?? sell;
    const date = String(item.date ?? item.rate_date ?? item.as_of ?? item.updated_at ?? today()).slice(0, 10);
    if (!rate || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        Date.parse(date + "T00:00:00Z") < Date.now() - 3 * 86400000) {
      throw new Error("Rate Sudan USD bank rate is missing, invalid, or older than 3 days");
    }
    return {
      currency_code: "SDG", rate_per_usd: rate, rate_date: date,
      source: "Rate Sudan · Sudanese bank rates (daily)",
      source_url: "https://ratesudan.com/en/data",
      fetched_at: new Date().toISOString(), updated_by: null,
    };
  } catch (primaryError) {
    console.warn("[fx-refresh] Rate Sudan unavailable; trying NBS bank page:", primaryError);
  }

  const nbsUrl = "https://nbs.sd/currency-rate/?lang=en";
  const response = await fetch(nbsUrl, {
    signal: AbortSignal.timeout(12000),
    headers: { Accept: "text/html", "User-Agent": "Afrodar-FX/1.0" },
  });
  if (!response.ok) throw new Error(`Rate Sudan and NBS sources unavailable (NBS HTTP ${response.status})`);
  const html = await response.text();
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
  const match = text.match(/US Dollar\s+([\d,]+(?:\.\d+)?)\s+([\d,]+(?:\.\d+)?)\s+([\d,]+(?:\.\d+)?)/i);
  if (!match) throw new Error("USD average rate not found on National Bank of Sudan page");
  const rate = asNumber(match[2]);
  if (!rate) throw new Error("NBS published average rate is invalid");
  return {
    currency_code: "SDG", rate_per_usd: rate, rate_date: today(),
    source: "National Bank of Sudan · published average rate (retrieval date)",
    source_url: nbsUrl, fetched_at: new Date().toISOString(), updated_by: null,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "FX refresh is not configured" }, 500);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const suppliedSecret = req.headers.get("x-afrodar-refresh-secret") ?? "";
    const { data: authorized, error: authError } = await admin.rpc(
      "verify_afrodar_fx_refresh_secret", { p_secret: suppliedSecret },
    );
    if (authError || authorized !== true) return json({ error: "Unauthorized" }, 401);

    const { data: claimed, error: claimError } = await admin.from("platform_fx_refresh_control")
      .update({ last_attempt_at: new Date().toISOString(), last_status: "running", last_error: null, updated_at: new Date().toISOString() })
      .eq("id", 1)
      .or("last_attempt_at.is.null,last_attempt_at.lt." + new Date(Date.now() - 3.9 * 60 * 60 * 1000).toISOString())
      .select("id");
    if (claimError) throw claimError;
    if (!claimed?.length) return json({ ok: true, skipped: true, reason: "Refresh interval has not elapsed" });

    try {
      const [sdg, worldResponse] = await Promise.all([
        getSdgRate(),
        fetch("https://api.frankfurter.dev/v2/rates?base=USD", {
          signal: AbortSignal.timeout(15000), headers: { Accept: "application/json" },
        }),
      ]);
      if (!worldResponse.ok) throw new Error(`Frankfurter HTTP ${worldResponse.status}`);
      const worldPayload = await worldResponse.json();
      if (!Array.isArray(worldPayload) || worldPayload.length === 0) {
        throw new Error("Frankfurter returned no USD currency rates");
      }
      const fetchedAt = new Date().toISOString();
      const worldRows = worldPayload.flatMap((item: any) => {
        const currency = String(item.quote ?? "").toUpperCase();
        const rate = asNumber(item.rate);
        const date = String(item.date ?? "");
        if (!/^[A-Z]{3}$/.test(currency) || currency === "SDG" || !rate ||
            item.base !== "USD" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
        return [{
          currency_code: currency, rate_per_usd: rate, rate_date: date,
          source: "Frankfurter API v2", source_url: "https://api.frankfurter.dev/v2/rates?base=USD",
          fetched_at: fetchedAt, updated_by: null,
        }];
      });
      const rows = [...worldRows, sdg];
      for (let i = 0; i < rows.length; i += 100) {
        const { error } = await admin.from("platform_fx_rates").upsert(rows.slice(i, i + 100), {
          onConflict: "currency_code",
        });
        if (error) throw error;
      }
      const { error: statusError } = await admin.from("platform_fx_refresh_control").update({
        last_success_at: fetchedAt, last_status: "success", last_error: null,
        last_source_date: sdg.rate_date, updated_at: fetchedAt,
      }).eq("id", 1);
      if (statusError) throw statusError;
      return json({
        ok: true, refreshed: rows.length, worldCurrencies: worldRows.length,
        sdg: { rate: sdg.rate_per_usd, date: sdg.rate_date, source: sdg.source },
        fetchedAt,
      });
    } catch (refreshError) {
      const message = String((refreshError as Error)?.message ?? refreshError).slice(0, 500);
      await admin.from("platform_fx_refresh_control").update({
        last_status: "error", last_error: message, updated_at: new Date().toISOString(),
      }).eq("id", 1);
      throw refreshError;
    }
  } catch (error) {
    console.error("[fx-refresh] Failed:", (error as Error)?.message ?? error);
    return json({ error: String((error as Error)?.message ?? "FX refresh failed") }, 502);
  }
});
