import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\\s+/i, "").trim();
    if (!token) return json({ error: "سجّل الدخول أولاً." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return json({ error: "خدمة المراجعة غير مهيأة." }, 500);
    const userClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "جلسة الدخول غير صالحة." }, 401);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    const storeId = typeof body?.store_id === "string" ? body.store_id : "";
    if (!storeId) return json({ error: "معرّف المتجر غير صالح." }, 400);
    const { data: store, error: storeError } = await admin.from("business_profiles")
      .select("id,user_id,store_name,publication_status").eq("id", storeId).eq("user_id", authData.user.id).maybeSingle();
    if (storeError) throw storeError;
    if (!store) return json({ error: "المتجر غير موجود أو لا تملك صلاحية الوصول إليه." }, 404);

    const { data: requests, error: requestError } = await admin.from("subscription_requests")
      .select("id,status,created_at").eq("business_id", storeId).order("created_at", { ascending: false }).limit(1);
    if (requestError) throw requestError;
    const latestRequest = requests?.[0] ?? null;

    if (action === "status") {
      const { data: products, error: productsError } = await admin.from("merchant_products")
        .select("id,moderation_status").eq("business_id", storeId);
      if (productsError) throw productsError;
      const productIds = (products ?? []).map((item) => item.id);
      const [storeEvents, requestEvents, productEvents] = await Promise.all([
        admin.from("admin_moderation_events").select("decision,reason,created_at")
          .eq("object_type", "store").eq("object_id", storeId).order("created_at", { ascending: false }).limit(1),
        latestRequest ? admin.from("admin_moderation_events").select("decision,reason,created_at")
          .eq("object_type", "subscription_request").eq("object_id", latestRequest.id).order("created_at", { ascending: false }).limit(1)
          : Promise.resolve({ data: [], error: null }),
        productIds.length ? admin.from("admin_moderation_events").select("object_id,decision,reason,created_at")
          .eq("object_type", "product").in("object_id", productIds).order("created_at", { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);
      for (const result of [storeEvents, requestEvents, productEvents]) if (result.error) throw result.error;
      const storeEvent = storeEvents.data?.[0] ?? null;
      const requestEvent = requestEvents.data?.[0] ?? null;
      let storeStatus = "pending";
      let storeReason = null;
      if (store.publication_status === "published") storeStatus = "approved";
      else if (store.publication_status === "suspended" || latestRequest?.status === "rejected") {
        storeStatus = "rejected";
        storeReason = store.publication_status === "suspended" ? storeEvent?.reason ?? null : requestEvent?.reason ?? null;
      } else if (latestRequest?.status === "pending" || latestRequest?.status === "under_review") storeStatus = "pending";
      const reasons = new Map<string, string>();
      for (const event of productEvents.data ?? []) {
        if (event.decision === "rejected" && event.reason && !reasons.has(event.object_id)) reasons.set(event.object_id, event.reason);
      }
      return json({
        ok: true,
        store: { status: storeStatus, reason: storeReason, request_status: latestRequest?.status ?? null },
        products: Object.fromEntries((products ?? []).map((item) => [item.id, {
          status: item.moderation_status,
          reason: item.moderation_status === "rejected" ? reasons.get(item.id) ?? null : null,
        }])),
      });
    }

    if (action === "resubmit_store") {
      if (store.publication_status === "published") return json({ error: "المتجر منشور بالفعل." }, 409);
      if (!latestRequest || !["pending", "rejected"].includes(latestRequest.status)) {
        return json({ error: "لا يوجد طلب مرفوض قابل لإعادة الإرسال." }, 409);
      }
      if (latestRequest.status === "rejected") {
        const { error } = await admin.from("subscription_requests").update({ status: "pending", updated_at: new Date().toISOString() })
          .eq("id", latestRequest.id).eq("status", "rejected");
        if (error) throw error;
      }
      if (store.publication_status === "suspended") {
        const { error } = await admin.from("business_profiles").update({ publication_status: "draft", updated_at: new Date().toISOString() })
          .eq("id", storeId).eq("user_id", authData.user.id).eq("publication_status", "suspended");
        if (error) throw error;
      }
      return json({ ok: true, status: "pending" });
    }

    if (action === "resubmit_product") {
      const productId = typeof body?.product_id === "string" ? body.product_id : "";
      if (!productId) return json({ error: "معرّف المنتج غير صالح." }, 400);
      const { data: product, error } = await admin.from("merchant_products")
        .select("id,moderation_status").eq("id", productId).eq("business_id", storeId).maybeSingle();
      if (error) throw error;
      if (!product) return json({ error: "المنتج غير موجود في متجرك." }, 404);
      if (product.moderation_status !== "rejected") return json({ error: "إعادة الإرسال متاحة للمنتجات المرفوضة فقط." }, 409);
      const { data: updated, error: updateError } = await admin.from("merchant_products")
        .update({ moderation_status: "pending", publication_status: "draft", updated_at: new Date().toISOString() })
        .eq("id", productId).eq("business_id", storeId).eq("moderation_status", "rejected")
        .select("id,moderation_status,publication_status").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "تغيرت حالة المنتج. حدّث القائمة وحاول مرة تانية." }, 409);
      return json({ ok: true, product: updated });
    }
    return json({ error: "طلب غير معروف." }, 400);
  } catch (error) {
    console.error("[merchant-review] Request failed:", error?.message ?? error);
    return json({ error: "حصل خطأ أثناء تحميل حالة المراجعة. حاول مرة تانية." }, 500);
  }
});
