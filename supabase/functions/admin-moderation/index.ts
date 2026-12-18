import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "سجّل الدخول أولاً." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) {
      console.error("[admin-moderation] Missing Supabase function environment.");
      return json({ error: "خدمة الإدارة غير مهيأة بالكامل." }, 500);
    }

    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !userData.user) return json({ error: "جلسة الدخول غير صالحة." }, 401);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: adminRecord, error: adminError } = await admin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (adminError) {
      console.error("[admin-moderation] Admin lookup failed:", adminError.message);
      return json({ error: "تعذر التحقق من صلاحيات الإدارة." }, 500);
    }
    if (!adminRecord) return json({ error: "الحساب غير مخوّل لدخول لوحة الإدارة." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === "check_access") {
      return json({ ok: true, authorized: true });
    }

    if (action === "list_queue") {
      const [productsResult, storesResult, requestsResult, usersCount, storesCount, productsCount] = await Promise.all([
        admin.from("merchant_products")
          .select("id,business_id,name,description,price,currency_code,quantity,category,country_code,city,image_urls,moderation_status,publication_status,created_at,business_profiles!merchant_products_business_id_fkey(id,store_name,city,country_code,user_id)")
          .eq("moderation_status", "pending").order("created_at", { ascending: true }).limit(100),
        admin.from("business_profiles")
          .select("id,store_name,description,country_code,city,merchant_level,publication_status,created_at")
          .eq("publication_status", "draft").order("created_at", { ascending: true }).limit(100),
        admin.from("subscription_requests")
          .select("id,requester_user_id,business_id,requested_level,plan_code,status,created_at,id_front_path,id_back_path,selfie_path,business_profiles!subscription_requests_business_id_fkey(id,store_name,description,contact_phone,country_code,city,merchant_level,publication_status)")
          .in("status", ["pending", "under_review"]).order("created_at", { ascending: true }).limit(100),
        admin.from("profiles").select("id", { count: "exact", head: true }),
        admin.from("business_profiles").select("id", { count: "exact", head: true }),
        admin.from("merchant_products").select("id", { count: "exact", head: true }).eq("publication_status", "published").eq("moderation_status", "approved"),
      ]);
      for (const result of [productsResult, storesResult, requestsResult, usersCount, storesCount, productsCount]) {
        if (result.error) throw result.error;
      }

      const requests = await Promise.all((requestsResult.data ?? []).map(async (request) => {
        const paths = [
          ["front", request.id_front_path],
          ["back", request.id_back_path],
          ["selfie", request.selfie_path],
        ] as const;
        const images: Record<string, string | null> = {};
        for (const [key, path] of paths) {
          if (!path || !path.startsWith(`${request.requester_user_id}/${request.business_id}/`)) {
            images[key] = null;
            continue;
          }
          const { data, error } = await admin.storage.from("merchant-verification").createSignedUrl(path, 300);
          if (error) {
            console.error("[admin-moderation] Signed document URL failed:", error.message);
            images[key] = null;
          } else {
            images[key] = data.signedUrl;
          }
        }
        const { id_front_path: _front, id_back_path: _back, selfie_path: _selfie, ...safeRequest } = request;
        return { ...safeRequest, verification_images: images };
      }));

      return json({
        products: productsResult.data ?? [],
        stores: storesResult.data ?? [],
        requests,
        summary: {
          users: usersCount.count ?? 0,
          stores: storesCount.count ?? 0,
          products: productsCount.count ?? 0,
          pendingRequests: requests.length,
        },
      });
    }

    if (action === "list_disputes") {
      const { data: disputes, error: disputesError } = await admin
        .from("merchant_disputes")
        .select("id,user_id,order_number,dispute_type,description,status,delay_days,expected_delivery_date,damage_status,evidence_path,created_at,reviewed_by,reviewed_at,review_reason")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (disputesError) throw disputesError;

      const userIds = [...new Set((disputes ?? []).map((item) => item.user_id))];
      const { data: profiles, error: profilesError } = userIds.length
        ? await admin.from("profiles").select("id,display_name").in("id", userIds)
        : { data: [], error: null };
      if (profilesError) throw profilesError;
      const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name]));

      const safeDisputes = await Promise.all((disputes ?? []).map(async (item) => {
        let evidenceUrl: string | null = null;
        if (item.evidence_path && item.evidence_path.startsWith(`${item.user_id}/${item.id}/`)) {
          const { data, error } = await admin.storage.from("dispute-evidence")
            .createSignedUrl(item.evidence_path, 300);
          if (error) {
            console.error("[admin-moderation] Dispute evidence URL failed:", error.message);
          } else {
            evidenceUrl = data.signedUrl;
          }
        }
        const { evidence_path: _evidencePath, ...safeItem } = item;
        return { ...safeItem, requester_name: names.get(item.user_id) || "مستخدم", evidence_url: evidenceUrl };
      }));

      return json({ disputes: safeDisputes });
    }

    if (action === "delete_dispute") {
      const id = body?.id;
      if (typeof id !== "string" || !id.trim()) return json({ error: "معرّف المنازعة غير صالح." }, 400);
      const { data: current, error: readError } = await admin
        .from("merchant_disputes")
        .select("id,user_id,evidence_path")
        .eq("id", id)
        .maybeSingle();
      if (readError) throw readError;
      if (!current) return json({ error: "المنازعة غير موجودة أو تم حذفها مسبقاً." }, 404);

      const { error: deleteError } = await admin
        .from("merchant_disputes")
        .delete()
        .eq("id", id);
      if (deleteError) throw deleteError;

      let evidenceDeleted = true;
      if (current.evidence_path && current.evidence_path.startsWith(`${current.user_id}/${current.id}/`)) {
        const { error: storageError } = await admin.storage.from("dispute-evidence").remove([current.evidence_path]);
        if (storageError) {
          evidenceDeleted = false;
          console.error("[admin-moderation] Dispute evidence cleanup failed:", storageError.message);
        }
      }
      return json({ ok: true, deleted: true, evidenceDeleted });
    }

    if (action === "list_users") {
      const { data: authUsersData, error: authUsersError } = await admin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      if (authUsersError) throw authUsersError;

      const authUsers = authUsersData.users ?? [];
      const userIds = authUsers.map((user) => user.id);
      const { data: profiles, error: profilesError } = userIds.length
        ? await admin.from("profiles")
            .select("id,display_name,country_code,account_status")
            .in("id", userIds)
        : { data: [], error: null };
      if (profilesError) throw profilesError;

      const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
      const users = authUsers.map((user) => {
        const profile = profileById.get(user.id);
        return {
          id: user.id,
          display_name: profile?.display_name || user.user_metadata?.display_name || "",
          email: user.email ?? "",
          country_code: profile?.country_code ?? null,
          account_status: profile?.account_status ?? "unknown",
          email_confirmed: Boolean(user.email_confirmed_at),
          created_at: user.created_at,
        };
      });

      return json({ users });
    }

    if (action === "moderate_dispute") {
      const id = body?.id;
      if (typeof id !== "string") return json({ error: "معرّف المنازعة غير صالح." }, 400);
      const decision = body?.decision;
      if (!["approved", "rejected"].includes(decision)) {
        return json({ error: "قرار المنازعة غير صالح." }, 400);
      }
      const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
      const { data: current, error: readError } = await admin
        .from("merchant_disputes")
        .select("id,status")
        .eq("id", id)
        .maybeSingle();
      if (readError) throw readError;
      if (!current) return json({ error: "المنازعة غير موجودة." }, 404);
      if (current.status !== "قيد المراجعة") {
        return json({ error: "تم اتخاذ قرار في هذه المنازعة مسبقاً." }, 409);
      }

      const reviewedAt = new Date().toISOString();
      const nextStatus = decision === "approved" ? "مقبولة" : "مرفوضة";
      const { data: updated, error: updateError } = await admin
        .from("merchant_disputes")
        .update({
          status: nextStatus,
          reviewed_by: userData.user.id,
          reviewed_at: reviewedAt,
          review_reason: reason || null,
          updated_at: reviewedAt,
        })
        .eq("id", id)
        .eq("status", "قيد المراجعة")
        .select("id,status,reviewed_at,review_reason")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "تغيرت حالة المنازعة قبل إكمال المراجعة. حدّث القائمة." }, 409);

      const { error: auditError } = await admin.from("admin_moderation_events").insert({
        actor_user_id: userData.user.id,
        object_type: "dispute",
        object_id: id,
        decision,
        reason: reason || null,
        previous_state: { status: current.status },
        new_state: { status: nextStatus, reviewed_at: reviewedAt },
      });
      if (auditError) console.error("[admin-moderation] Dispute audit insert failed:", auditError.message);

      return json({ ok: true, dispute: updated });
    }

    const moderationActions = new Set([
      "moderate_subscription_request",
      "moderate_product",
      "moderate_store",
    ]);
    if (!moderationActions.has(action)) {
      return json({ error: "طلب غير معروف." }, 400);
    }

    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    const decision = body?.decision;
    if (!["approved", "rejected"].includes(decision)) {
      return json({ error: "قرار المراجعة غير صالح." }, 400);
    }

    if (action === "moderate_subscription_request") {
      const id = body?.id;
      if (typeof id !== "string") return json({ error: "معرّف الطلب غير صالح." }, 400);
      const { data: current, error: readError } = await admin
        .from("subscription_requests")
        .select("id,business_id,requester_user_id,status,requested_level,plan_code")
        .eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (!current) return json({ error: "طلب التاجر غير موجود." }, 404);
      if (!["pending", "under_review"].includes(current.status)) {
        return json({ error: "تمت مراجعة هذا الطلب مسبقاً." }, 409);
      }

      let storeBefore: Record<string, unknown> | null = null;
      if (current.business_id) {
        const { data: store, error: storeReadError } = await admin
          .from("business_profiles").select("id,store_name,publication_status")
          .eq("id", current.business_id).maybeSingle();
        if (storeReadError) throw storeReadError;
        if (!store) return json({ error: "المتجر المرتبط بالطلب غير موجود." }, 404);
        storeBefore = store;
      }

      const { data: updatedRequest, error: requestUpdateError } = await admin
        .from("subscription_requests")
        .update({ status: decision, updated_at: new Date().toISOString() })
        .eq("id", id).in("status", ["pending", "under_review"])
        .select("id,status,business_id").maybeSingle();
      if (requestUpdateError) throw requestUpdateError;
      if (!updatedRequest) return json({ error: "تغيرت حالة الطلب قبل إكمال المراجعة. حدّث القائمة." }, 409);

      let publishedStore = false;
      if (decision === "approved" && storeBefore?.publication_status === "draft") {
        const { data: updatedStore, error: publishError } = await admin
          .from("business_profiles")
          .update({ publication_status: "published", updated_at: new Date().toISOString() })
          .eq("id", current.business_id).eq("publication_status", "draft")
          .select("id").maybeSingle();
        if (publishError || !updatedStore) {
          await admin.from("subscription_requests").update({ status: current.status, updated_at: new Date().toISOString() }).eq("id", id);
          throw publishError ?? new Error("تعذر نشر المتجر بعد اعتماد الطلب.");
        }
        publishedStore = true;
      }

      const { error: auditError } = await admin.from("admin_moderation_events").insert({
        actor_user_id: userData.user.id,
        object_type: "subscription_request",
        object_id: id,
        decision,
        reason: reason || null,
        previous_state: { status: current.status, store_publication_status: storeBefore?.publication_status ?? null },
        new_state: { status: decision, store_publication_status: decision === "approved" && storeBefore?.publication_status === "draft" ? "published" : storeBefore?.publication_status ?? null },
      });
      if (auditError) throw auditError;
      return json({ ok: true, request: updatedRequest, publishedStore, paymentCharged: false, subscriptionActivated: false });
    }

    if (action === "moderate_product") {
      const id = body?.id;
      if (typeof id !== "string") return json({ error: "معرّف المنتج غير صالح." }, 400);
      const { data: current, error: readError } = await admin.from("merchant_products")
        .select("id,name,moderation_status,publication_status").eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (!current) return json({ error: "المنتج غير موجود." }, 404);
      if (current.moderation_status !== "pending") return json({ error: "تمت مراجعة هذا المنتج مسبقاً." }, 409);
      const next = { moderation_status: decision, publication_status: decision === "approved" ? "published" : "draft", updated_at: new Date().toISOString() };
      const { data: updated, error: updateError } = await admin.from("merchant_products").update(next)
        .eq("id", id).eq("moderation_status", "pending").select("id,name,moderation_status,publication_status").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "تغيرت حالة المنتج قبل إكمال المراجعة. حدّث القائمة." }, 409);
      const { error: auditError } = await admin.from("admin_moderation_events").insert({
        actor_user_id: userData.user.id, object_type: "product", object_id: id, decision, reason: reason || null,
        previous_state: { moderation_status: current.moderation_status, publication_status: current.publication_status }, new_state: next,
      });
      if (auditError) throw auditError;
      return json({ ok: true, item: updated });
    }

    if (action === "moderate_store") {
      const id = body?.id;
      if (typeof id !== "string") return json({ error: "معرّف المتجر غير صالح." }, 400);
      const { data: current, error: readError } = await admin.from("business_profiles")
        .select("id,store_name,publication_status").eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (!current) return json({ error: "المتجر غير موجود." }, 404);
      if (current.publication_status !== "draft") return json({ error: "حالة المتجر لم تعد بانتظار المراجعة." }, 409);
      const nextStatus = decision === "approved" ? "published" : "suspended";
      const { data: updated, error: updateError } = await admin.from("business_profiles")
        .update({ publication_status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", id).eq("publication_status", "draft").select("id,store_name,publication_status").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "تغيرت حالة المتجر قبل إكمال المراجعة. حدّث القائمة." }, 409);
      const { error: auditError } = await admin.from("admin_moderation_events").insert({
        actor_user_id: userData.user.id, object_type: "store", object_id: id, decision, reason: reason || null,
        previous_state: { publication_status: current.publication_status }, new_state: { publication_status: nextStatus },
      });
      if (auditError) throw auditError;
      return json({ ok: true, item: updated });
    }

    return json({ error: "طلب غير معروف." }, 400);
  } catch (error) {
    console.error("[admin-moderation] Request failed:", error?.message ?? error);
    return json({ error: "حصل خطأ أثناء تنفيذ طلب الإدارة. حاول مرة تانية." }, 500);
  }
});
