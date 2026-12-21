import { supabase, afrodarAuth } from "./data/supabase-client.js";

const statusEl = document.querySelector("#admin-status");
const workspace = document.querySelector("#admin-workspace");
const queueContent = document.querySelector("#queue-content");
const counters = {
  users: document.querySelector("#user-count"),
  stores: document.querySelector("#store-total"),
  products: document.querySelector("#product-total"),
  requests: document.querySelector("#request-total"),
};
const badges = {
  requests: document.querySelector("#request-badge"),
  products: document.querySelector("#product-badge"),
  stores: document.querySelector("#store-badge"),
};
let activeTab = "requests";
let queue = { requests: [], products: [], stores: [], disputes: [] };

const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));

function setStatus(message, type = "") {
  statusEl.hidden = false;
  statusEl.className = `status-card ${type}`;
  statusEl.textContent = message;
}

async function callAdmin(body) {
  const { data, error } = await supabase.functions.invoke("admin-moderation", { body });
  if (error) {
    let message = error.message || "تعذر الاتصال بخدمة الإدارة.";
    try {
      const detail = await error.context?.json?.();
      if (detail?.error) message = detail.error;
    } catch {}
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

function renderRequest(item) {
  const store = item.business_profiles || {};
  const level = item.requested_level === "large" ? "تاجر كبير" : "تاجر صغير";
  const plan = String(item.plan_code || "").includes("yearly") ? "سنوية" : "شهرية";
  const images = item.verification_images || {};
  const docs = [
    ["front", "الهوية — الوجه الأمامي"],
    ["back", "الهوية — الوجه الخلفي"],
    ["selfie", "صورة السيلفي"],
  ];
  return `<article class="queue-card">
    <div class="card-body">
      <h2>${escapeHtml(store.store_name || "متجر بدون اسم")}</h2>
      <div class="meta">طلب تسجيل تاجر · ${escapeHtml(level)} · باقة ${escapeHtml(plan)}</div>
      <div class="request-details">
        <div class="meta">رقم التواصل: ${escapeHtml(store.contact_phone || "غير متوفر")}<br>الموقع: ${escapeHtml([store.city, store.country_code].filter(Boolean).join("، ") || "غير محدد")}<br>تاريخ الطلب: ${escapeHtml(new Date(item.created_at).toLocaleString("ar"))}</div>
        <p class="description">${escapeHtml(store.description || "لا يوجد وصف للمتجر.")}</p>
        <div class="verification-grid">${docs.map(([key, label]) => {
          const url = images[key];
          return `<div class="verification-item"><span>${label}</span>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(url)}" alt="${label}" loading="lazy"><span>فتح المستند</span></a>` : '<div class="verification-missing">المستند غير متاح حالياً</div>'}</div>`;
        }).join("")}</div>
      </div>
      <div class="card-actions">
        <button class="action approve" data-decision="approved" data-kind="request" data-id="${escapeHtml(item.id)}" type="button">قبول الطلب ونشر المتجر</button>
        <button class="action reject" data-decision="rejected" data-kind="request" data-id="${escapeHtml(item.id)}" type="button">رفض الطلب</button>
      </div>
    </div>
  </article>`;
}

function renderModerationItem(item, isProduct) {
  const title = isProduct ? item.name : item.store_name;
  const image = isProduct ? item.image_urls?.[0] : "";
  const store = isProduct ? item.business_profiles?.store_name : item.store_name;
  const location = [item.city || item.business_profiles?.city, item.country_code || item.business_profiles?.country_code].filter(Boolean).join("، ");
  const description = item.description || "لا يوجد وصف إضافي.";
  const price = isProduct ? `<div class="price">${escapeHtml(item.price)} ${escapeHtml(item.currency_code)}</div>` : "";
  const category = isProduct ? `<div class="meta">التصنيف: ${escapeHtml(item.category || "غير محدد")} · الكمية: ${escapeHtml(item.quantity)}</div>` : `<div class="meta">المستوى: ${escapeHtml(item.merchant_level === "large" ? "تاجر كبير" : "تاجر صغير")}</div>`;
  return `<article class="queue-card">
    <div class="media">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" loading="lazy">` : "لا توجد صورة"}</div>
    <div class="card-body"><h2>${escapeHtml(title)}</h2>
      <div class="meta">${isProduct ? `المتجر: ${escapeHtml(store || "غير معروف")} · ` : ""}${escapeHtml(location || "الموقع غير محدد")}</div>
      ${category}${price}<p class="description">${escapeHtml(description)}</p>
      <div class="card-actions">
        <button class="action approve" data-decision="approved" data-kind="${isProduct ? "product" : "store"}" data-id="${escapeHtml(item.id)}" type="button">اعتماد ونشر</button>
        <button class="action reject" data-decision="rejected" data-kind="${isProduct ? "product" : "store"}" data-id="${escapeHtml(item.id)}" type="button">رفض</button>
      </div>
    </div>
  </article>`;
}

function renderDispute(item) {
  const details = item.dispute_type === "تأخير توصيل المنتج"
    ? `<div class="meta">عدد أيام التأخير: ${escapeHtml(item.delay_days ?? "غير محدد")}<br>تاريخ التسليم المتوقع: ${escapeHtml(item.expected_delivery_date || "غير محدد")}</div>`
    : `<div class="meta">حالة التلف: ${escapeHtml(item.damage_status || "غير محددة")}</div>`;
  const evidence = item.evidence_url
    ? `<div class="dispute-evidence"><a href="${escapeHtml(item.evidence_url)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(item.evidence_url)}" alt="صورة إثبات المنازعة" loading="lazy"><span>فتح صورة الإثبات</span></a></div>`
    : '<div class="verification-missing">لا توجد صورة إثبات مرفقة</div>';
  const pending = item.status === "قيد المراجعة";
  const reviewMeta = item.reviewed_at
    ? `<div class="meta">تاريخ القرار: ${escapeHtml(new Date(item.reviewed_at).toLocaleString("ar"))}${item.review_reason ? `<br>سبب القرار: ${escapeHtml(item.review_reason)}` : ""}</div>`
    : "";
  const actions = pending
    ? `<div class="card-actions">
        <button class="action approve" data-decision="approved" data-kind="dispute" data-id="${escapeHtml(item.id)}" type="button">قبول المنازعة</button>
        <button class="action reject" data-decision="rejected" data-kind="dispute" data-id="${escapeHtml(item.id)}" type="button">رفض المنازعة</button>
      </div>`
    : "";
  return `<article class="queue-card"><div class="card-body">
    <h2>${escapeHtml(item.order_number || "منازعة بدون رقم")}</h2>
    <div class="meta">${escapeHtml(item.dispute_type)} · مقدم الطلب: ${escapeHtml(item.requester_name || "مستخدم")}<br>تاريخ التقديم: ${escapeHtml(item.created_at ? new Date(item.created_at).toLocaleString("ar") : "غير متوفر")}</div>
    <div class="meta dispute-status ${pending ? "pending" : item.status === "مقبولة" ? "accepted" : "rejected"}">${escapeHtml(item.status || "قيد المراجعة")}</div>
    ${details}
    <p class="description">${escapeHtml(item.description || "")}</p>
    ${evidence}
    ${reviewMeta}
    ${actions}
  </div></article>`;
}

function renderDisputeManagement(disputes) {
  if (!disputes.length) {
    queueContent.innerHTML = '<div class="empty">ما في أي منازعات مسجلة حالياً.</div>';
    return;
  }
  queueContent.innerHTML = `<section class="dispute-manager">
    <div class="users-heading"><div><h2>سجل جميع المنازعات</h2><p class="meta">المنازعات المقبولة والمرفوضة وقيد المراجعة. الحذف نهائي لسجل المنازعة فقط.</p></div><button class="refresh-button" id="refresh-disputes" type="button">تحديث السجل ↻</button></div>
    <div class="table-wrap"><table class="dispute-table">
      <thead><tr><th>رقم الطلب</th><th>مقدم المنازعة</th><th>النوع والتفاصيل</th><th>تاريخ التقديم</th><th>الحالة</th><th>إجراء</th></tr></thead>
      <tbody>${disputes.map((item) => {
        const detail = item.dispute_type === "تأخير توصيل المنتج"
          ? `تأخير: ${escapeHtml(item.delay_days ?? "—")} يوم`
          : `حالة التلف: ${escapeHtml(item.damage_status || "—")}`;
        const evidence = item.evidence_url
          ? `<a href="${escapeHtml(item.evidence_url)}" target="_blank" rel="noopener noreferrer">عرض الإثبات</a>`
          : "";
        const statusClass = item.status === "مقبولة" ? "accepted" : item.status === "مرفوضة" ? "rejected" : "pending";
        return `<tr>
          <td>${escapeHtml(item.order_number || "—")}</td>
          <td>${escapeHtml(item.requester_name || "مستخدم")}</td>
          <td>${escapeHtml(item.dispute_type || "—")}<small>${detail}</small>${evidence}</td>
          <td>${escapeHtml(item.created_at ? new Date(item.created_at).toLocaleString("ar") : "—")}</td>
          <td><span class="dispute-status ${statusClass}">${escapeHtml(item.status || "قيد المراجعة")}</span></td>
          <td><button class="action reject delete-dispute" data-action="delete-dispute" data-id="${escapeHtml(item.id)}" type="button">حذف</button></td>
        </tr>`;
      }).join("")}</tbody>
    </table></div>
  </section>`;
  queueContent.querySelector("#refresh-disputes")?.addEventListener("click", loadQueue);
}

function renderUsers(users) {
  queueContent.innerHTML = `<div class="users-heading"><div><h2>مستخدمو أفرو دار</h2><p class="meta">إجمالي الحسابات: ${users.length}</p></div><button class="refresh-button" id="back-to-queues" type="button">رجوع للمراجعة</button></div>
    <div class="queue-grid">${users.map((user) => `<article class="queue-card user-card"><div class="card-body">
      <h2>${escapeHtml(user.display_name || "مستخدم بدون اسم")} ${user.is_admin ? '<span class="admin-role-tag">أدمن</span>' : ""}</h2>
      <div class="user-email">${escapeHtml(user.email || "لا يوجد بريد إلكتروني")}</div>
      <div class="meta">الدولة: ${escapeHtml(user.country_code || "غير محددة")}<br>الحساب: ${escapeHtml(user.account_status || "غير معروف")}<br>تأكيد البريد: ${user.email_confirmed ? "مؤكد" : "غير مؤكد"}<br>تاريخ التسجيل: ${escapeHtml(user.created_at ? new Date(user.created_at).toLocaleString("ar") : "غير متوفر")}</div>
      <div class="card-actions"><button class="action reject delete-user" data-action="delete-user" data-id="${escapeHtml(user.id)}" data-email="${escapeHtml(user.email || "")}" data-name="${escapeHtml(user.display_name || "مستخدم بدون اسم")}" type="button">حذف الحساب</button></div>
    </div></article>`).join("")}</div>`;
  queueContent.querySelector("#back-to-queues").addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === "requests"));
    activeTab = "requests";
    render();
  });
}

async function loadUsers() {
  setStatus("جاري تحميل حسابات المستخدمين…");
  try {
    const data = await callAdmin({ action: "list_users" });
    counters.users.textContent = (data.users || []).length;
    statusEl.hidden = true;
    statusEl.textContent = "";
    statusEl.className = "status-card";
    workspace.hidden = false;
    renderUsers(data.users || []);
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function loadDeliveryRates() {
  setStatus("جاري تحميل إعدادات التوصيل والتحويل…");
  try {
    const { data, error } = await supabase.functions.invoke("delivery-checkout", { body: { action: "list_delivery_config" } });
    if (error) {
      let message = error.message || "تعذر تحميل إعدادات التوصيل.";
      try { const detail = await error.context?.json?.(); if (detail?.error) message = detail.error; } catch {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    statusEl.hidden = true;
    workspace.hidden = false;
    const pricing = data.pricing || {};
    const sdg = data.sdgRate || {};
    const dateLabel = sdg.rate_date ? new Date(sdg.rate_date + "T00:00:00").toLocaleDateString("ar") : "لم يُضف بعد";
    const ageDays = sdg.rate_date ? Math.floor((Date.now() - Date.parse(sdg.rate_date + "T00:00:00Z")) / 86400000) : null;
    const stale = ageDays == null || ageDays > 120;
    queueContent.innerHTML = `<section class="delivery-rates">
      <div><h2>تسعير التوصيل والتحويل</h2><p class="delivery-help">أدخل سعر الكيلومتر بالدولار مرة واحدة. العملات الأخرى تتحول تلقائياً يومياً من مصدر أسعار عالمي. الجنيه السوداني يعتمد على أحدث بيانات مرجعية منشورة من بنك السودان المركزي، ويُحدّث هنا عند صدور نشرة أحدث.</p></div>
      <form id="delivery-rate-form" class="delivery-rate-form">
        <label>سعر التوصيل لكل كيلومتر (USD)<input name="usd_price_per_km" required type="number" min="0" max="100000" step="0.0001" value="${Number(pricing.usd_price_per_km ?? 0)}" placeholder="0.50"></label>
        <div class="delivery-help" style="grid-column:1/-1;margin:0">سعر الجنيه السوداني الرسمي المرجعي (SDG لكل 1 USD) — حدّثه عند نشر بيانات جديدة من البنك المركزي.</div>
        <label>سعر الدولار مقابل الجنيه السوداني<input name="sdg_rate_per_usd" type="number" min="0.000001" max="100000000" step="0.01" placeholder="${sdg.rate_per_usd ? Number(sdg.rate_per_usd) : "مثال: 4582.09"}"></label>
        <label>تاريخ بيانات البنك المركزي<input name="sdg_rate_date" type="date" value="${sdg.rate_date || ""}"></label>
        <button type="submit">حفظ الإعدادات</button>
      </form>
      <div class="table-wrap"><table class="delivery-rates-table"><thead><tr><th>مصدر التحويل</th><th>السعر</th><th>تاريخ البيانات</th><th>الحالة</th></tr></thead>
      <tbody><tr><td>الدولار الأمريكي (عملة الأساس)</td><td>1 USD</td><td>—</td><td>نشط</td></tr>
      <tr><td>الجنيه السوداني · بنك السودان المركزي</td><td>${sdg.rate_per_usd ? Number(sdg.rate_per_usd).toLocaleString("en-US") + " SDG" : "غير متوفر"}</td><td>${dateLabel}</td><td>${stale ? "يحتاج تحديث" : "متاح"}</td></tr>
      <tr><td>باقي العملات</td><td>تحويل تلقائي</td><td>تحديث يومي</td><td>حسب توفر المصدر</td></tr></tbody></table></div>
      <p class="delivery-help">مصدر بيانات السودان: <a href="${escapeHtml(data.cbosUrl || "https://cbos.gov.sd")}" target="_blank" rel="noopener noreferrer">بنك السودان المركزي</a>. آخر تحديث محفوظ: ${sdg.fetched_at ? escapeHtml(new Date(sdg.fetched_at).toLocaleString("ar")) : "لا يوجد"}.</p>
    </section>`;
  } catch (error) { setStatus(error.message, "error"); }
}

function render() {
  if (activeTab === "delivery") { loadDeliveryRates(); return; }
  const items = queue[activeTab] || [];
  badges.requests.textContent = queue.requests.length;
  badges.products.textContent = queue.products.length;
  badges.stores.textContent = queue.stores.length;
  const disputesBadge = document.querySelector("#dispute-badge");
  if (disputesBadge) disputesBadge.textContent = queue.disputes.filter((item) => item.status === "قيد المراجعة").length;
  const manageBadge = document.querySelector("#dispute-manage-badge");
  if (manageBadge) manageBadge.textContent = queue.disputes.length;
  if (activeTab === "disputes-manage") {
    renderDisputeManagement(queue.disputes);
    return;
  }
  if (!items.length) {
    queueContent.innerHTML = '<div class="empty">ما في عناصر بانتظار المراجعة في القسم ده حالياً.</div>';
    return;
  }
  queueContent.innerHTML = `<div class="queue-grid">${items.map((item) =>
    activeTab === "requests" ? renderRequest(item) : activeTab === "disputes" ? renderDispute(item) : renderModerationItem(item, activeTab === "products")
  ).join("")}</div>`;
}

async function loadQueue() {
  setStatus("جاري تحميل بيانات لوحة الإدارة…");
  try {
    const [data, disputesData] = await Promise.all([
      callAdmin({ action: "list_queue" }),
      callAdmin({ action: "list_disputes" }),
    ]);
    queue = { requests: data.requests || [], products: data.products || [], stores: data.stores || [], disputes: disputesData.disputes || [] };
    const summary = data.summary || {};
    counters.users.textContent = summary.users ?? "—";
    counters.stores.textContent = summary.stores ?? "—";
    counters.products.textContent = summary.products ?? "—";
    counters.requests.textContent = summary.pendingRequests ?? queue.requests.length;
    statusEl.hidden = true;
    statusEl.textContent = "";
    statusEl.className = "status-card";
    workspace.hidden = false;
    render();
  } catch (error) {
    workspace.hidden = true;
    setStatus(error.message, "error");
  }
}

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    activeTab = button.dataset.tab;
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
    render();
  });
});

document.querySelector("#refresh-queue").addEventListener("click", () => activeTab === "delivery" ? loadDeliveryRates() : loadQueue());
document.querySelector("#users-card").addEventListener("click", loadUsers);

queueContent.addEventListener("submit", async (event) => {
  if (event.target.id !== "delivery-rate-form") return;
  event.preventDefault();
  const form = event.target;
  const submit = form.querySelector('button[type="submit"]');
  const values = new FormData(form);
  const body = {
    action: "save_delivery_config",
    usd_price_per_km: Number(values.get("usd_price_per_km")),
  };
  const sdgRate = String(values.get("sdg_rate_per_usd") || "").trim();
  const sdgDate = String(values.get("sdg_rate_date") || "").trim();
  if (sdgRate) {
    body.sdg_rate_per_usd = Number(sdgRate);
    body.sdg_rate_date = sdgDate;
    body.sdg_source_url = "https://cbos.gov.sd";
  }
  submit.disabled = true;
  try {
    const { data, error } = await supabase.functions.invoke("delivery-checkout", { body });
    if (error) {
      let message = error.message || "تعذر حفظ الإعدادات.";
      try { const detail = await error.context?.json?.(); if (detail?.error) message = detail.error; } catch {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    await loadDeliveryRates();
    setStatus(data?.sdgSaved ? "تم حفظ سعر الكيلومتر بالدولار وتحديث سعر الجنيه السوداني." : "تم حفظ سعر الكيلومتر بالدولار. لم يتم تغيير سعر الجنيه السوداني.", "success");
  } catch (error) { submit.disabled = false; setStatus(error.message, "error"); }
});

queueContent.addEventListener("click", async (event) => {
  const deleteUserButton = event.target.closest('button[data-action="delete-user"]');
  if (deleteUserButton) {
    const id = deleteUserButton.dataset.id;
    const email = deleteUserButton.dataset.email || "بدون بريد";
    const displayName = deleteUserButton.dataset.name || "مستخدم";
    const confirmed = window.confirm(
      `تأكيد حذف حساب المستخدم؟\n\nالاسم: ${displayName}\nالبريد: ${email}\n\nسيتم حذف الحساب نهائياً من تسجيل الدخول. يمكن لصاحبه التسجيل من جديد بنفس البريد، وقد تُحذف البيانات المرتبطة بالحساب.`
    );
    if (!confirmed) return;
    deleteUserButton.disabled = true;
    try {
      await callAdmin({ action: "delete_user", id });
      await loadUsers();
      setStatus(`تم حذف حساب ${displayName}. يمكن لصاحبه التسجيل من جديد بنفس البريد الإلكتروني.`, "success");
    } catch (error) {
      deleteUserButton.disabled = false;
      setStatus(error.message, "error");
    }
    return;
  }
  const deleteButton = event.target.closest('button[data-action="delete-dispute"]');
  if (deleteButton) {
    const id = deleteButton.dataset.id;
    if (!window.confirm("متأكد من حذف سجل المنازعة نهائياً؟ لن يتم حذف حساب المستخدم أو طلباته الأخرى.")) return;
    deleteButton.disabled = true;
    try {
      const result = await callAdmin({ action: "delete_dispute", id });
      await loadQueue();
      activeTab = "disputes-manage";
      document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === activeTab));
      render();
      setStatus(result.evidenceDeleted === false ? "تم حذف سجل المنازعة، لكن تعذر حذف صورة الإثبات من التخزين." : "تم حذف المنازعة وسجلها من قاعدة البيانات.", result.evidenceDeleted === false ? "error" : "success");
    } catch (error) {
      deleteButton.disabled = false;
      setStatus(error.message, "error");
    }
    return;
  }
  const button = event.target.closest("button[data-decision]");
  if (!button) return;
  const decision = button.dataset.decision;
  const kind = button.dataset.kind;
  let reason = "";
  if (decision === "rejected") reason = window.prompt("اكتب سبب الرفض (اختياري):") || "";
  const id = button.dataset.id;
  const action = kind === "dispute" ? "moderate_dispute" : kind === "request" ? "moderate_subscription_request" : kind === "product" ? "moderate_product" : "moderate_store";
  const label = decision === "approved" ? "الموافقة على" : "رفض";
  const itemLabel = kind === "dispute" ? "المنازعة" : kind === "request" ? "طلب التاجر" : kind === "product" ? "المنتج" : "المتجر";
  if (!window.confirm(`متأكد من ${label} ${itemLabel}؟`)) return;
  button.disabled = true;
  try {
    await callAdmin({ action, id, decision, reason });
    await loadQueue();
    setStatus("تم حفظ قرار المراجعة بنجاح.", "success");
  } catch (error) {
    button.disabled = false;
    setStatus(error.message, "error");
  }
});

(async () => {
  if (!supabase || !afrodarAuth.isConfigured) {
    setStatus("تعذر الاتصال بقاعدة البيانات. افتح التطبيق من جديد بعد التأكد من الاتصال.");
    return;
  }
  try {
    const session = await afrodarAuth.getSession();
    if (!session) {
      setStatus("سجّل الدخول أولاً من التطبيق، وبعدها افتح لوحة الإدارة بنفس المتصفح.");
      return;
    }
    await loadQueue();
  } catch (error) {
    setStatus(error.message, "error");
  }
})();
