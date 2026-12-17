import { supabase, afrodarAuth } from "./data/supabase-client.js";

const statusEl = document.querySelector("#admin-status");
const workspace = document.querySelector("#admin-workspace");
const queueContent = document.querySelector("#queue-content");
const productCount = document.querySelector("#product-count");
const storeCount = document.querySelector("#store-count");
let activeTab = "products";
let queue = { products: [], stores: [] };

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

function render() {
  productCount.textContent = queue.products.length;
  storeCount.textContent = queue.stores.length;
  const items = queue[activeTab];
  if (!items.length) {
    queueContent.innerHTML = '<div class="empty">ما في عناصر بانتظار المراجعة في القسم ده حالياً.</div>';
    return;
  }
  queueContent.innerHTML = `<div class="queue-grid">${items.map((item) => {
    const isProduct = activeTab === "products";
    const title = isProduct ? item.name : item.store_name;
    const image = isProduct ? item.image_urls?.[0] : "";
    const store = isProduct ? item.business_profiles?.store_name : item.store_name;
    const location = [item.city || item.business_profiles?.city, item.country_code || item.business_profiles?.country_code].filter(Boolean).join("، ");
    const description = item.description || "لا يوجد وصف إضافي.";
    const price = isProduct ? `<div class="price">${escapeHtml(item.price)} ${escapeHtml(item.currency_code)}</div>` : "";
    const category = isProduct ? `<div class="meta">التصنيف: ${escapeHtml(item.category || "غير محدد")} · الكمية: ${escapeHtml(item.quantity)}</div>` : `<div class="meta">المستوى: ${escapeHtml(item.merchant_level === "large" ? "تاجر كبير" : "تاجر صغير")}</div>`;
    return `<article class="queue-card">
      <div class="media">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" loading="lazy">` : "لا توجد صورة"}</div>
      <div class="card-body">
        <h2>${escapeHtml(title)}</h2>
        <div class="meta">${isProduct ? `المتجر: ${escapeHtml(store || "غير معروف")} · ` : ""}${escapeHtml(location || "الموقع غير محدد")}</div>
        ${category}${price}
        <p class="description">${escapeHtml(description)}</p>
        <div class="card-actions">
          <button class="action approve" data-decision="approved" data-id="${escapeHtml(item.id)}" type="button">اعتماد ونشر</button>
          <button class="action reject" data-decision="rejected" data-id="${escapeHtml(item.id)}" type="button">رفض</button>
        </div>
      </div>
    </article>`;
  }).join("")}</div>`;
}

async function loadQueue() {
  setStatus("جاري تحميل عناصر المراجعة…");
  try {
    const data = await callAdmin({ action: "list_queue" });
    queue = { products: data.products || [], stores: data.stores || [] };
    statusEl.hidden = true;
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

document.querySelector("#refresh-queue").addEventListener("click", loadQueue);

queueContent.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-decision]");
  if (!button) return;
  const decision = button.dataset.decision;
  let reason = "";
  if (decision === "rejected") {
    reason = window.prompt("اكتب سبب الرفض (اختياري):") || "";
  }
  const id = button.dataset.id;
  const isProduct = activeTab === "products";
  const action = isProduct ? "moderate_product" : "moderate_store";
  const label = decision === "approved" ? "اعتماد ونشر" : "رفض";
  if (!window.confirm(`متأكد من ${label} ${isProduct ? "العنصر" : "المتجر"}؟`)) return;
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
