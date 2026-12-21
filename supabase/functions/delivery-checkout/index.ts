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
  const { data: rate, error: rateError } = await admin.from("platform_delivery_rates")
    .select("price_per_km").eq("currency_code", currency).maybeSingle();
  if (rateError) throw rateError;
  if (!rate) throw new Error(`لم يحدد الأدمن سعر التوصيل بعملة ${currency} بعد.`);

  const apiKey = Deno.env.get("GRAPHHOPPER_API_KEY");
  if (!apiKey) throw new Error("خدمة حساب مسار الطريق لم تُجهّز بعد. أضف مفتاح GraphHopper في أسرار Supabase باسم GRAPHHOPPER_API_KEY.");
  const params = new URLSearchParams({
    point: `${store.store_latitude},${store.store_longitude}`,
    profile: "car",
    calc_points: "false",
    points_encoded: "false",
    key: apiKey,
  });
  params.append("point", `${latitude},${longitude}`);
  const response = await fetch(`https://graphhopper.com/api/1/route?${params.toString()}`, {
    signal: AbortSignal.timeout(12000),
    headers: { "Accept": "application/json" },
  });
  if (!response.ok) throw new Error("خدمة حساب مسار الطريق غير متاحة حالياً. حاول بعد شوية.");
  const route = await response.json();
  if (!Number.isFinite(route.paths?.[0]?.distance)) {
    throw new Error(route.message || "ما لقينا طريقاً مناسباً بين المتجر وموقعك. راجع الموقع أو استخدم العنوان المكتوب.");
  }
  const rawKm = route.routes[0].distance / 1000;
  if (!(rawKm > 0) || rawKm > 5000) throw new Error("المسافة المحسوبة خارج النطاق المسموح.");
  const distanceKm = Math.round(rawKm * 1000) / 1000;
  const pricePerKm = Number(rate.price_per_km);
  const fee = Math.round(rawKm * pricePerKm * 100) / 100;
  return { distanceKm, fee, pricePerKm, currencyCode: currency, routeProvider: "GraphHopper" };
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

    if (action === "list_rates" || action === "save_rate") {
      const { data: adminRow, error: adminError } = await admin.from("admin_users")
        .select("user_id").eq("user_id", userData.user.id).eq("is_active", true).maybeSingle();
      if (adminError) throw adminError;
      if (!adminRow) return fail("الحساب غير مخوّل لتعديل أسعار التوصيل.", 403);
      if (action === "list_rates") {
        const { data, error } = await admin.from("platform_delivery_rates")
          .select("currency_code,price_per_km,updated_at").order("currency_code");
        if (error) throw error;
        return json({ rates: data ?? [] });
      }
      const currency = String(body.currency_code ?? "").trim().toUpperCase();
      const price = Number(body.price_per_km);
      if (!/^[A-Z]{3}$/.test(currency) || !Number.isFinite(price) || price < 0 || price > 100000000) {
        return fail("أدخل رمز عملة من 3 أحرف وسعراً صحيحاً غير سالب.");
      }
      const { data, error } = await admin.from("platform_delivery_rates").upsert({
        currency_code: currency, price_per_km: price, updated_at: new Date().toISOString(),
        updated_by: userData.user.id,
      }, { onConflict: "currency_code" }).select("currency_code,price_per_km,updated_at").single();
      if (error) throw error;
      return json({ ok: true, rate: data });
    }

    const businessId = String(body.business_id ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessId)) {
      return fail("معرّف المتجر غير صالح.");
    }
    const hasLocation = body.delivery_latitude != null && body.delivery_longitude != null;
    if ((body.delivery_latitude == null) !== (body.delivery_longitude == null)) return fail("إحداثيات الموقع غير مكتملة.");
    let quote: { distanceKm: number; fee: number; pricePerKm: number; currencyCode: string; routeProvider: string } | null = null;
    if (hasLocation) quote = await roadQuote(admin, businessId, Number(body.delivery_latitude), Number(body.delivery_longitude));

    if (action === "quote") {
      if (!quote) return fail("فعّل مشاركة الموقع أولاً لحساب رسوم التوصيل.");
      return json({ quote });
    }
    if (action !== "create_order") return fail("طلب غير معروف.");
    if (!Array.isArray(body.items) || body.items.length === 0) return fail("السلة فارغة.");
    const items = body.items.map((item: Record<string, unknown>) => ({
      product_id: String(item.product_id ?? ""),
      quantity: Number(item.quantity),
    }));
    if (items.some((item: { product_id: string; quantity: number }) =>
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.product_id) ||
      !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100000)) {
      return fail("بيانات المنتجات أو الكميات غير صحيحة.");
    }
    const { data, error } = await admin.rpc("place_store_order_routed", {
      p_buyer_user_id: userData.user.id,
      p_business_id: businessId,
      p_items: items,
      p_customer_name: String(body.customer_name ?? ""),
      p_customer_phone: String(body.customer_phone ?? ""),
      p_country_code: String(body.country_code ?? "").toUpperCase(),
      p_city: String(body.city ?? ""),
      p_delivery_address: String(body.delivery_address ?? ""),
      p_delivery_notes: String(body.delivery_notes ?? ""),
      p_delivery_latitude: hasLocation ? Number(body.delivery_latitude) : null,
      p_delivery_longitude: hasLocation ? Number(body.delivery_longitude) : null,
      p_delivery_location_accuracy_meters: hasLocation && body.delivery_location_accuracy_meters != null
        ? Number(body.delivery_location_accuracy_meters) : null,
      p_delivery_distance_km: quote?.distanceKm ?? null,
      p_delivery_fee: quote?.fee ?? 0,
    });
    if (error) throw error;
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
