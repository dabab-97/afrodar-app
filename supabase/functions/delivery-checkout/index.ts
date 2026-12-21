import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const fail = (message: string, status = 400) => json({ error: message }, status);
const CBOS_URL = "https://cbos.gov.sd/ar/content/سعر-الصرف";

async function roadQuote(admin: ReturnType<typeof createClient>, businessId: string, latitude: number, longitude: number) {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error("إحداثيات موقع التوصيل غير صحيحة.");
  }
  const { data: store, error: storeError } = await admin.from("business_profiles")
    .select("id,store_latitude,store_longitude,publication_status")
    .eq("id", businessId).eq("publication_status", "published").maybeSingle();
  if (storeError) throw storeError;
  if (!store || store.store_latitude == null || store.store_longitude == null) {
    throw new Error("موقع المتجر غير متوفر. على التاجر تحديث موقعه أولاً.");
  }
  const { data: product, error: productError } = await admin.from("merchant_products")
    .select("currency_code").eq("business_id", businessId)
    .eq("publication_status", "published").eq("moderation_status", "approved")
    .order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (productError) throw productError;
  if (!product?.currency_code) throw new Error("لا توجد منتجات متاحة في هذا المتجر.");
  const currency = String(product.currency_code).trim().toUpperCase();

  const { data: pricing, error: pricingError } = await admin.from("platform_delivery_pricing")
    .select("usd_price_per_km,updated_at").eq("id", 1).maybeSingle();
  if (pricingError) throw pricingError;
  if (!pricing) throw new Error("لم يحدد الأدمن سعر التوصيل بالدولار بعد.");
  const usdPricePerKm = Number(pricing.usd_price_per_km);

  let fxRate = 1;
  let fxRateDate = new Date().toISOString().slice(0, 10);
  let fxSource = "USD base";
  if (currency !== "USD") {
    if (currency === "SDG") {
      const { data: fx, error } = await admin.from("platform_fx_rates")
        .select("rate_per_usd,rate_date,source,fetched_at")
        .eq("currency_code", "SDG").maybeSingle();
      if (error) throw error;
      if (!fx) throw new Error("سعر الجنيه السوداني الرسمي غير مضاف في لوحة الإدارة بعد.");
      const ageDays = (Date.now() - Date.parse(String(fx.rate_date) + "T00:00:00Z")) / 86400000;
      if (!Number.isFinite(ageDays) || ageDays > 120) {
        throw new Error("سعر الجنيه السوداني الرسمي قديم. حدّث بيانات بنك السودان من لوحة الإدارة أولاً.");
      }
      fxRate = Number(fx.rate_per_usd);
      fxRateDate = fx.rate_date;
      fxSource = fx.source;
    } else {
      const { data: cached, error: cacheError } = await admin.from("platform_fx_rates")
        .select("rate_per_usd,rate_date,source,fetched_at")
        .eq("currency_code", currency).maybeSingle();
      if (cacheError) throw cacheError;
      const cacheAge = cached?.fetched_at ? Date.now() - Date.parse(cached.fetched_at) : Infinity;
      if (cached && Number.isFinite(cacheAge) && cacheAge < 24 * 60 * 60 * 1000) {
        fxRate = Number(cached.rate_per_usd);
        fxRateDate = cached.rate_date;
        fxSource = cached.source;
      } else {
        const fxResponse = await fetch(`https://api.frankfurter.dev/v2/rate/USD/${encodeURIComponent(currency)}`, {
          signal: AbortSignal.timeout(10000), headers: { Accept: "application/json" },
        });
        if (!fxResponse.ok) throw new Error(`تعذّر تحديث سعر عملة ${currency} حالياً.`);
        const payload = await fxResponse.json();
        const item = Array.isArray(payload) ? payload[0] : payload;
        if (!item || item.base !== "USD" || item.quote !== currency ||
            !Number.isFinite(Number(item.rate)) || Number(item.rate) <= 0 || typeof item.date !== "string") {
          throw new Error(`سعر الصرف لعملة ${currency} غير متاح من مصدر التحويل.`);
        }
        fxRate = Number(item.rate);
        fxRateDate = item.date;
        fxSource = "Frankfurter API";
        const { error: saveError } = await admin.from("platform_fx_rates").upsert({
          currency_code: currency, rate_per_usd: fxRate, rate_date: fxRateDate,
          source: fxSource, source_url: "https://api.frankfurter.dev",
          fetched_at: new Date().toISOString(), updated_by: null,
        }, { onConflict: "currency_code" });
        if (saveError) throw saveError;
      }
    }
  }

  if (!Number.isFinite(fxRate) || fxRate <= 0) throw new Error("سعر تحويل العملة غير صالح.");
  const routeUrl = `https://router.project-osrm.org/route/v1/driving/${store.store_longitude},${store.store_latitude};${longitude},${latitude}?overview=false&alternatives=false&steps=false`;
  const response = await fetch(routeUrl, {
    signal: AbortSignal.timeout(12000), headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("تعذّر حساب مسار الطريق حالياً. حاول مرة تانية.");
  const route = await response.json();
  if (route.code !== "Ok" || !Number.isFinite(route.routes?.[0]?.distance)) {
    throw new Error("ما لقينا طريقاً مناسباً بين المتجر وموقعك. راجع الموقع أو استخدم العنوان المكتوب.");
  }
  const rawKm = route.routes[0].distance / 1000;
  if (!(rawKm > 0) || rawKm > 5000) throw new Error("المسافة المحسوبة خارج النطاق المسموح.");
  const distanceKm = Math.round(rawKm * 1000) / 1000;
  const fee = Math.round(rawKm * usdPricePerKm * fxRate * 100) / 100;
  return {
    distanceKm, fee, currencyCode: currency, usdPricePerKm, fxRate,
    fxRateDate, fxSource, routeProvider: "OSRM",
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return fail("Method not allowed.", 405);
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\\s+/i, "").trim();
    if (!token) return fail("سجّل الدخول أولاً.", 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return fail("خدمة التوصيل غير مهيأة بالكامل.", 500);

    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !userData.user) return fail("جلسة الدخول غير صالحة.", 401);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === "list_delivery_config" || action === "save_delivery_config") {
      const { data: adminRow, error: adminError } = await admin.from("admin_users")
        .select("user_id").eq("user_id", userData.user.id).eq("is_active", true).maybeSingle();
      if (adminError) throw adminError;
      if (!adminRow) return fail("الحساب غير مخوّل لتعديل أسعار التوصيل.", 403);
      if (action === "list_delivery_config") {
        const [{ data: pricing, error: pError }, { data: sdg, error: fError }] = await Promise.all([
          admin.from("platform_delivery_pricing").select("usd_price_per_km,updated_at").eq("id", 1).maybeSingle(),
          admin.from("platform_fx_rates").select("currency_code,rate_per_usd,rate_date,source,source_url,fetched_at").eq("currency_code", "SDG").maybeSingle(),
        ]);
        if (pError) throw pError;
        if (fError) throw fError;
        return json({ pricing, sdgRate: sdg, cbosUrl: CBOS_URL });
      }
      const usdPrice = Number(body.usd_price_per_km);
      if (!Number.isFinite(usdPrice) || usdPrice < 0 || usdPrice > 100000) {
        return fail("أدخل سعر كيلومتر صحيحاً بالدولار.");
      }
      const { error: pError } = await admin.from("platform_delivery_pricing").upsert({
        id: 1, usd_price_per_km: usdPrice, updated_at: new Date().toISOString(),
        updated_by: userData.user.id,
      }, { onConflict: "id" });
      if (pError) throw pError;

      let sdgSaved = false;
      if (body.sdg_rate_per_usd != null && String(body.sdg_rate_per_usd).trim() !== "") {
        const sdgRate = Number(body.sdg_rate_per_usd);
        const rateDate = String(body.sdg_rate_date ?? "");
        if (!Number.isFinite(sdgRate) || sdgRate <= 0 || sdgRate > 100000000 ||
            !/^\\d{4}-\\d{2}-\\d{2}$/.test(rateDate) || Number.isNaN(Date.parse(rateDate))) {
          return fail("أدخل سعر الجنيه السوداني وتاريخ النشرة الرسمية بصورة صحيحة.");
        }
        const { error: fxError } = await admin.from("platform_fx_rates").upsert({
          currency_code: "SDG", rate_per_usd: sdgRate, rate_date: rateDate,
          source: "CBOS weighted bank/exchange reference", source_url: String(body.sdg_source_url || CBOS_URL),
          fetched_at: new Date().toISOString(), updated_by: userData.user.id,
        }, { onConflict: "currency_code" });
        if (fxError) throw fxError;
        sdgSaved = true;
      }
      return json({ ok: true, sdgSaved });
    }

    const businessId = String(body.business_id ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessId)) {
      return fail("معرّف المتجر غير صالح.");
    }
    const hasLocation = body.delivery_latitude != null && body.delivery_longitude != null;
    if ((body.delivery_latitude == null) !== (body.delivery_longitude == null)) return fail("إحداثيات الموقع غير مكتملة.");
    let quote: { distanceKm: number; fee: number; currencyCode: string; usdPricePerKm: number; fxRate: number; fxRateDate: string; fxSource: string; routeProvider: string } | null = null;
    if (hasLocation) quote = await roadQuote(admin, businessId, Number(body.delivery_latitude), Number(body.delivery_longitude));

    if (action === "quote") {
      if (!quote) return fail("فعّل مشاركة الموقع أولاً لحساب رسوم التوصيل.");
      return json({ quote });
    }
    if (action !== "create_order") return fail("طلب غير معروف.");
    if (!Array.isArray(body.items) || body.items.length === 0) return fail("السلة فارغة.");
    const items = body.items.map((item: Record<string, unknown>) => ({
      product_id: String(item.product_id ?? ""), quantity: Number(item.quantity),
    }));
    if (items.some((item: { product_id: string; quantity: number }) =>
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.product_id) ||
      !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100000)) {
      return fail("بيانات المنتجات أو الكميات غير صحيحة.");
    }
    // Backward-compatible marker for the existing database RPC guard; the actual fee is calculated from USD + FX above.
    if (quote) {
      const { error: legacyRateError } = await admin.from("platform_delivery_rates").upsert({
        currency_code: quote.currencyCode, price_per_km: 0,
      }, { onConflict: "currency_code", ignoreDuplicates: true });
      if (legacyRateError) throw legacyRateError;
    }
    const { data, error } = await admin.rpc("place_store_order_routed", {
      p_buyer_user_id: userData.user.id, p_business_id: businessId, p_items: items,
      p_customer_name: String(body.customer_name ?? ""), p_customer_phone: String(body.customer_phone ?? ""),
      p_country_code: String(body.country_code ?? "").toUpperCase(), p_city: String(body.city ?? ""),
      p_delivery_address: String(body.delivery_address ?? ""), p_delivery_notes: String(body.delivery_notes ?? ""),
      p_delivery_latitude: hasLocation ? Number(body.delivery_latitude) : null,
      p_delivery_longitude: hasLocation ? Number(body.delivery_longitude) : null,
      p_delivery_location_accuracy_meters: hasLocation && body.delivery_location_accuracy_meters != null
        ? Number(body.delivery_location_accuracy_meters) : null,
      p_delivery_distance_km: quote?.distanceKm ?? null,
      p_delivery_fee: quote?.fee ?? 0,
    });
    if (error) throw error;
    if (quote?.fxRate && data?.order_id) {
      const { error: snapshotError } = await admin.from("orders").update({
        delivery_fx_rate: quote.fxRate,
        delivery_fx_source: quote.fxSource,
        delivery_fx_rate_date: quote.fxRateDate,
      }).eq("id", data.order_id);
      if (snapshotError) throw snapshotError;
    }
    return json(data);
  } catch (error) {
    console.error("[delivery-checkout] Request failed:", error?.message ?? error);
    const message = String(error?.message ?? "");
    if (message.includes("AbortError") || message.includes("Timeout")) {
      return fail("انتهت مهلة حساب مسار الطريق. حاول مرة تانية أو أكمل بالعنوان المكتوب.", 503);
    }
    return fail(message || "تعذّر حساب رسوم التوصيل أو تسجيل الطلب.", 400);
  }
});
