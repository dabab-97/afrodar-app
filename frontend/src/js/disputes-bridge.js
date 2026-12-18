import { supabase } from "./data/supabase-client.js";

const BUCKET = "dispute-evidence";
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MIME_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function requireClient() {
  if (!supabase) throw new Error("خدمة المنازعات غير متاحة حالياً.");
}

async function currentUser() {
  requireClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error("سجّل الدخول أولاً لتقديم المنازعة.");
  return data.user;
}

export const afrodarDisputes = {
  async create({
    orderNumber,
    type,
    description,
    delayDays,
    expectedDeliveryDate,
    damageStatus,
    evidenceFile,
  } = {}) {
    const user = await currentUser();
    const cleanOrder = String(orderNumber || "").trim();
    const cleanDescription = String(description || "").trim();
    if (!cleanOrder || cleanOrder.length > 80) throw new Error("أدخل رقم طلب أو فاتورة صحيحاً.");
    if (cleanDescription.length < 3 || cleanDescription.length > 5000) {
      throw new Error("اكتب وصفاً للمنازعة من 3 أحرف على الأقل.");
    }
    if (!["تأخير توصيل المنتج", "تلف المنتج"].includes(type)) {
      throw new Error("نوع المنازعة غير صالح.");
    }
    if (type === "تأخير توصيل المنتج" && !/^\d{4}-\d{2}-\d{2}$/.test(String(expectedDeliveryDate || ""))) {
      throw new Error("حدد تاريخ التسليم المتوقع.");
    }
    const delayText = String(delayDays ?? "").trim();
    const parsedDelay = delayText === "" ? null : Number(delayText);
    if (type === "تأخير توصيل المنتج" && parsedDelay !== null && (!Number.isInteger(parsedDelay) || parsedDelay < 0)) {
      throw new Error("عدد أيام التأخير لازم يكون رقماً صحيحاً غير سالب.");
    }
    if (type === "تلف المنتج" && damageStatus && !["مكسور", "متسخ", "ناقص"].includes(damageStatus)) {
      throw new Error("حالة التلف غير صالحة.");
    }

    let evidencePath = null;
    const id = crypto.randomUUID();
    if (evidenceFile) {
      const extension = MIME_EXTENSIONS[evidenceFile.type];
      if (!extension) throw new Error("الصورة لازم تكون JPG أو PNG أو WEBP.");
      if (evidenceFile.size > MAX_FILE_SIZE) throw new Error("حجم الصورة أكبر من 5 ميجابايت.");
      evidencePath = `${user.id}/${id}/evidence.${extension}`;
      const { error: uploadError } = await supabase.storage.from(BUCKET)
        .upload(evidencePath, evidenceFile, {
          contentType: evidenceFile.type,
          cacheControl: "3600",
          upsert: false,
        });
      if (uploadError) throw uploadError;
    }

    const row = {
      id,
      user_id: user.id,
      order_number: cleanOrder,
      dispute_type: type,
      description: cleanDescription,
      status: "قيد المراجعة",
      delay_days: type === "تأخير توصيل المنتج" ? parsedDelay : null,
      expected_delivery_date: type === "تأخير توصيل المنتج" ? expectedDeliveryDate : null,
      damage_status: type === "تلف المنتج" ? (damageStatus || null) : null,
      evidence_path: type === "تلف المنتج" ? evidencePath : null,
    };

    const { data, error } = await supabase.from("merchant_disputes")
      .insert(row)
      .select("id,order_number,dispute_type,description,status,delay_days,expected_delivery_date,damage_status,evidence_path,created_at")
      .single();

    if (error) {
      if (evidencePath) await supabase.storage.from(BUCKET).remove([evidencePath]).catch(() => {});
      throw error;
    }
    return data;
  },

  async listMine() {
    const user = await currentUser();
    const { data, error } = await supabase.from("merchant_disputes")
      .select("id,order_number,dispute_type,description,status,delay_days,expected_delivery_date,damage_status,evidence_path,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;

    return await Promise.all((data || []).map(async (item) => {
      let evidence_url = null;
      if (item.evidence_path && item.evidence_path.startsWith(`${user.id}/${item.id}/`)) {
        const { data: signed, error: signedError } = await supabase.storage.from(BUCKET)
          .createSignedUrl(item.evidence_path, 1800);
        if (!signedError) evidence_url = signed.signedUrl;
      }
      return { ...item, evidence_url };
    }));
  },
};

window.AfrodarDisputes = afrodarDisputes;
