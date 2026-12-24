import { supabase, isSupabaseConfigured } from './data/supabase-client.js';

const $ = (selector) => document.querySelector(selector);
const createPanel = $('#create-panel');
const management = $('#management');
const createForm = $('#create-form');
const storeForm = $('#store-form');
const productForm = $('#product-form');
const galleryInput = $('#product-gallery');
const cameraInput = $('#product-camera');
const imagePreview = $('#product-image-preview');
let selectedImageFiles = [];
let existingImageUrls = [];
let previewObjectUrls = [];
const productsList = $('#products-list');
let activeStore = null;
let activeUser = null;
let registrationLocation = null;
let selectedMerchantLevel = null;
let selectedPlan = null;
let currencyByCountry = new Map();
let currentStoreImageCount = 0;
let currentStoreProducts = [];
let merchantReview = { store: { status: "pending", reason: null }, products: {} };
async function loadMerchantReview() {
  const { data, error } = await supabase.functions.invoke("merchant-review", {
    body: { action: "status", store_id: activeStore.id }
  });
  if (error) {
    let message = error.message || "تعذر تحميل حالة المراجعة.";
    try { const detail = await error.context?.json?.(); if (detail?.error) message = detail.error; } catch {}
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  merchantReview = { store: data.store || { status: "pending", reason: null }, products: data.products || {} };
  const state = $("#store-state");
  if (state) {
    const labels = { pending: "قيد مراجعة الإدارة", approved: "منشور", rejected: "مرفوض" };
    state.textContent = labels[merchantReview.store.status] || "قيد المراجعة";
    state.dataset.reviewStatus = merchantReview.store.status;
  }
  const summary = document.querySelector(".store-summary");
  summary?.querySelector("#store-resubmit")?.remove();
  summary?.querySelector("#store-review-reason")?.remove();
  if (merchantReview.store.status === "rejected") {
    if (merchantReview.store.reason) {
      const reason = document.createElement("p");
      reason.id = "store-review-reason";
      reason.className = "status error";
      reason.textContent = "سبب الرفض: " + merchantReview.store.reason;
      summary?.after(reason);
    }
    const retry = document.createElement("button");
    retry.id = "store-resubmit";
    retry.type = "button";
    retry.className = "secondary";
    retry.textContent = "إعادة إرسال المتجر للمراجعة";
    summary?.append(retry);
  }
}
async function resubmitStore() {
  const button = $("#store-resubmit");
  if (!button || !activeStore) return;
  button.disabled = true;
  try {
    const { data, error } = await supabase.functions.invoke("merchant-review", {
      body: { action: "resubmit_store", store_id: activeStore.id }
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    await refreshPage();
    status($("#store-status"), "تمت إعادة إرسال المتجر للمراجعة. سيظل مخفياً عن العامة حتى الموافقة.", "success");
  } catch (error) {
    button.disabled = false;
    status($("#store-status"), error?.message || "تعذرت إعادة إرسال المتجر.", "error");
  }
}

const currencyNames = {"AED":"الدرهم الإماراتي","BHD":"الدينار البحريني","DZD":"الدينار الجزائري","DJF":"الفرنك الجيبوتي","EGP":"الجنيه المصري","IQD":"الدينار العراقي","JOD":"الدينار الأردني","KWD":"الدينار الكويتي","KMF":"الفرنك القمري","LBP":"الليرة اللبنانية","LYD":"الدينار الليبي","MAD":"الدرهم المغربي","MRU":"الأوقية الموريتانية","OMR":"الريال العُماني","QAR":"الريال القطري","SAR":"الريال السعودي","SDG":"الجنيه السوداني","SOS":"الشلن الصومالي","SYP":"الليرة السورية","TND":"الدينار التونسي","USD":"الدولار الأمريكي","YER":"الريال اليمني"};
function currencyLabel(code) {
  return code + ' — ' + (currencyNames[code] || 'عملة محفوظة سابقاً');
}
function configureCurrencySelect() {
  const select = $('#product-currency');
  const current = select.value;
  select.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'اختر العملة';
  select.append(placeholder);
  for (const [code, name] of Object.entries(currencyNames).sort(([a], [b]) => a.localeCompare(b))) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = code + ' — ' + name;
    select.append(option);
  }
  if (current) setCurrencyValue(current);
}
function setCurrencyValue(value) {
  const select = $('#product-currency');
  const code = String(value || '');
  if (code && !Array.from(select.options).some(option => option.value === code)) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = currencyLabel(code);
    select.append(option);
  }
  select.value = code;
}
function updateDefaultCurrencyPreview(countryCode) {
  const code = currencyByCountry.get(countryCode);
  const preview = $('#create-currency-preview');
  if (preview) preview.textContent = code
    ? 'العملة الافتراضية حسب الدولة المختارة: ' + currencyLabel(code) + '. ويمكن اختيار عملة أخرى لكل منتج.'
    : 'لم تتوفر عملة افتراضية لهذه الدولة حالياً.';
}
configureCurrencySelect();

function status(target, message, kind = 'info') {
  target.textContent = message;
  target.className = 'status' + (kind === 'success' ? ' success' : kind === 'error' ? ' error' : '');
}
function setBusy(button, busy, label) {
  button.disabled = busy;
  if (label) button.textContent = busy ? 'جارٍ الحفظ…' : label;
}
function escapeText(value) { return String(value ?? ''); }
function formatPrice(value, currency) {
  const amount = Number(value);
  return (Number.isFinite(amount) ? amount.toLocaleString('ar', { maximumFractionDigits: 2 }) : value) + ' ' + currency;
}
function clearImagePreview() {
  previewObjectUrls.forEach(url => URL.revokeObjectURL(url));
  previewObjectUrls = [];
  selectedImageFiles = [];
  existingImageUrls = [];
  galleryInput.value = '';
  cameraInput.value = '';
  imagePreview.replaceChildren();
}
function renderImagePreview() {
  previewObjectUrls.forEach(url => URL.revokeObjectURL(url));
  previewObjectUrls = [];
  imagePreview.replaceChildren();
  const items = [
    ...existingImageUrls.map(url => ({ url, existing: true })),
    ...selectedImageFiles.map((file, index) => {
      const url = URL.createObjectURL(file);
      previewObjectUrls.push(url);
      return { url, existing: false, index };
    })
  ];
  for (const item of items) {
    const wrap = document.createElement('div');
    wrap.className = 'image-preview-item';
    const img = document.createElement('img');
    img.src = item.url;
    img.alt = 'معاينة صورة المنتج';
    wrap.append(img);
    if (!item.existing) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'حذف';
      remove.setAttribute('aria-label', 'حذف الصورة المختارة');
      remove.addEventListener('click', () => {
        selectedImageFiles.splice(item.index, 1);
        renderImagePreview();
      });
      wrap.append(remove);
    }
    imagePreview.append(wrap);
  }
}
function addImageFiles(fileList) {
  const incoming = Array.from(fileList || []);
  for (const file of incoming) {
    if (!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)) {
      status($('#product-status'), 'صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WEBP أو AVIF.', 'error');
      continue;
    }
    if (file.size > 5 * 1024 * 1024) {
      status($('#product-status'), 'حجم كل صورة يجب ألا يتجاوز 5 ميجابايت.', 'error');
      continue;
    }
    if (existingImageUrls.length + selectedImageFiles.length >= 6) {
      status($('#product-status'), 'الحد الأقصى 6 صور للمنتج.', 'error');
      break;
    }
    const storeImageLimit = activeStore?.merchant_level === 'large' ? 150 : 50;
    if (currentStoreImageCount + selectedImageFiles.length >= storeImageLimit) {
      status($('#product-status'), 'وصلت للحد الأقصى لصور المتجر (' + storeImageLimit + ' صورة).', 'error');
      break;
    }
    selectedImageFiles.push(file);
  }
  renderImagePreview();
}
async function uploadProductImages(productId, files, currentUrls = []) {
  const uploadedPaths = [];
  const urls = [...currentUrls];
  try {
    for (const file of files) {
      const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' })[file.type];
      const path = `${activeUser.id}/${activeStore.id}/${productId}/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage.from('product-images').upload(path, file, {
        cacheControl: '3600', upsert: false, contentType: file.type
      });
      if (error) throw error;
      uploadedPaths.push(path);
      const { data } = supabase.storage.from('product-images').getPublicUrl(path);
      urls.push(data.publicUrl);
    }
    return urls;
  } catch (error) {
    if (uploadedPaths.length) await supabase.storage.from('product-images').remove(uploadedPaths);
    throw error;
  }
}
function resetProductForm() {
  clearImagePreview();
  productForm.reset();
  $('#product-id').value = '';
  setCurrencyValue(currencyByCountry.get(activeStore?.country_code) || '');
  $('#product-quantity').value = '1';
  $('#product-form-title').textContent = 'إضافة منتج جديد';
  $('#product-save').textContent = 'حفظ المنتج كمسودة';
  $('#product-cancel').classList.add('hidden');
}
async function requireUser() {
  if (!isSupabaseConfigured || !supabase) throw new Error('إعدادات Supabase غير متاحة في هذا الإصدار.');
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('سجّل الدخول من صفحة أفرو دار أولاً، ثم افتح إدارة المتجر مرة أخرى.');
  activeUser = data.user;
  return data.user;
}
function getDeviceLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('المتصفح لا يدعم تحديد الموقع الجغرافي.'));
    navigator.geolocation.getCurrentPosition(position => resolve({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy
    }), error => reject(new Error(error.code === 1
      ? 'رفضت إذن الموقع. اسمح لأفرو دار باستخدام الموقع من إعدادات الهاتف.'
      : error.code === 2
        ? 'تعذّر تحديد موقعك. شغّل GPS وحاول مرة تانية.'
        : 'انتهت مهلة تحديد الموقع. حاول مرة تانية.')),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}
async function loadCurrencyMap() {
  const { data, error } = await supabase.from('country_currency_map').select('country_code,currency_code');
  if (error) throw error;
  currencyByCountry = new Map((data || []).map(row => [row.country_code, row.currency_code]));
  configureCurrencySelect();
  updateDefaultCurrencyPreview($('#create-country').value);
}
async function fetchStore() {
  const { data, error } = await supabase.from('business_profiles')
    .select('id,user_id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,store_latitude,store_longitude,store_location_accuracy_meters,created_at')
    .eq('user_id', activeUser.id).maybeSingle();
  if (error) throw error;
  return data;
}
function renderStore(store) {
  activeStore = store;
  createPanel.classList.add('hidden');
  management.classList.remove('hidden');
  management.dataset.level = store.merchant_level;
  const dashboard = $('#merchant-dashboard');
  dashboard.dataset.level = store.merchant_level;
  dashboard.replaceChildren();
  const isLarge = store.merchant_level === 'large';
  const heading = document.createElement('h3');
  heading.textContent = isLarge ? 'لوحة التاجر الكبير' : 'لوحة التاجر الصغير';
  const intro = document.createElement('p');
  intro.textContent = isLarge
    ? 'نظرة موسعة على المنتجات والمخزون وسعة الصور في متجرك.'
    : 'إدارة بسيطة وسريعة لمنتجاتك ومتابعة حالة متجرك.';
  const tiles = document.createElement('div');
  tiles.className = 'dashboard-tiles';
  dashboard.append(heading, intro, tiles);
  renderMerchantDashboard(currentStoreProducts);
  $('#store-title').textContent = store.store_name;
  $('#store-level').textContent = store.merchant_level === 'large' ? 'تاجر كبير' : 'تاجر صغير';
  $('#store-state').textContent = store.publication_status === 'published' ? 'منشور' : store.publication_status === 'suspended' ? 'موقوف' : 'مسودة';
  $('#store-meta').textContent = 'رقم التواصل: ' + (store.contact_phone || 'غير محدد') + ' · المدينة: ' + (store.city || 'غير محددة') + ' · الدولة: ' + store.country_code + ' · موقع المتجر: ' + (store.store_latitude != null && store.store_longitude != null ? 'محدد' : 'غير محدد') + ' · رقم المتجر: ' + store.id;
  $('#store-name').value = store.store_name || '';
  $('#store-city').value = store.city || '';
  $('#store-country-label').value = store.country_code || '';
  $('#store-description').value = store.description || '';
  if (!$('#product-id').value) setCurrencyValue(currencyByCountry.get(store.country_code) || '');
}
function renderMerchantDashboard(products = []) {
  if (!activeStore) return;
  const dashboard = $('#merchant-dashboard');
  const isLarge = activeStore.merchant_level === 'large';
  const imageLimit = isLarge ? 150 : 50;
  currentStoreProducts = Array.isArray(products) ? products : [];
  currentStoreImageCount = currentStoreProducts.reduce((total, item) =>
    total + (Array.isArray(item.image_urls) ? item.image_urls.length : 0), 0);
  const totalStock = currentStoreProducts.reduce((total, item) => total + Math.max(0, Number(item.quantity) || 0), 0);
  const lowStock = currentStoreProducts.filter(item => Number(item.quantity) <= 5).length;
  const pending = currentStoreProducts.filter(item => item.moderation_status === 'pending').length;\n  const rejected = currentStoreProducts.filter(item => item.moderation_status === 'rejected').length;
  const metrics = isLarge
    ? [
        ['إجمالي المنتجات', String(currentStoreProducts.length), 'كل المنتجات المسجلة في متجرك'],
        ['إجمالي المخزون', totalStock.toLocaleString('ar'), 'مجموع الكميات المتاحة حالياً'],
        ['مخزون منخفض', String(lowStock), 'منتجات كميتها 5 أو أقل'],
        ['سعة الصور', currentStoreImageCount + ' / ' + imageLimit, 'صورة مستخدمة من السعة المتاحة'],
        ['بانتظار المراجعة', String(pending), 'منتجات تنتظر قرار الإدارة'],\n        ['منتجات مرفوضة', String(rejected), 'افتح المنتج لمعرفة السبب وإعادة إرساله']
      ]
    : [
        ['منتجات متجرك', String(currentStoreProducts.length), 'عدد المنتجات المسجلة'],
        ['صور المنتجات', currentStoreImageCount + ' / ' + imageLimit, 'صورة مستخدمة من السعة المتاحة'],
        ['بانتظار المراجعة', String(pending), 'منتجات تنتظر قرار الإدارة'],\n        ['منتجات مرفوضة', String(rejected), 'افتح المنتج لمعرفة السبب وإعادة إرساله']
      ];
  const tiles = dashboard.querySelector('.dashboard-tiles');
  if (!tiles) return;
  tiles.replaceChildren();
  for (const [label, value, note] of metrics) {
    const tile = document.createElement('div');
    tile.className = 'dashboard-tile';
    const title = document.createElement('strong');
    title.textContent = label;
    const amount = document.createElement('b');
    amount.className = 'dashboard-metric-value';
    amount.textContent = value;
    const detail = document.createElement('span');
    detail.textContent = note;
    tile.append(title, amount, detail);
    tiles.append(tile);
  }
  const quota = document.createElement('div');
  quota.className = 'dashboard-quota';
  const quotaText = document.createElement('span');
  quotaText.textContent = 'استخدمت ' + currentStoreImageCount + ' من ' + imageLimit + ' صورة';
  const track = document.createElement('div');
  track.className = 'dashboard-quota-track';
  const fill = document.createElement('span');
  fill.style.width = Math.min(100, (currentStoreImageCount / imageLimit) * 100) + '%';
  track.append(fill);
  quota.append(quotaText, track);
  dashboard.append(quota);
}
function productCard(product) {
  const card = document.createElement('article');
  card.className = 'product';
  const head = document.createElement('div');
  head.className = 'product-head';
  const info = document.createElement('div');
  const title = document.createElement('h3');
  title.textContent = product.name;
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = formatPrice(product.price, product.currency_code) + ' · الكمية: ' + product.quantity + ' · ' + (product.category || 'بدون تصنيف');
  info.append(title, meta);
  const state = document.createElement('span');
  state.className = 'pill';
  state.textContent = product.moderation_status === 'pending' ? 'قيد المراجعة' : product.moderation_status === 'rejected' ? 'مرفوض' : product.publication_status === 'published' ? 'منشور' : product.publication_status === 'archived' ? 'مؤرشف' : 'مسودة';
  head.append(info, state);
  const review = document.createElement('div');
  review.className = 'meta';
  const productReview = merchantReview.products[product.id] || {};\n  review.textContent = 'حالة المراجعة: ' + (product.moderation_status === 'approved' ? 'مقبول ومنشور' : product.moderation_status === 'rejected' ? 'مرفوض' : 'قيد المراجعة');\n  if (product.moderation_status === 'rejected' && productReview.reason) {\n    const reason = document.createElement('p'); reason.className = 'status error'; reason.textContent = 'سبب الرفض: ' + productReview.reason; card.append(reason);\n  }
  const description = document.createElement('p');
  description.className = 'meta';
  description.textContent = product.description || 'لا يوجد وصف.';
  const actions = document.createElement('div');
  actions.className = 'product-actions';
  const edit = document.createElement('button');
  edit.type = 'button'; edit.className = 'secondary'; edit.textContent = 'تعديل البيانات';
  edit.addEventListener('click', () => beginProductEdit(product));
  actions.append(edit);\n  if (product.moderation_status === 'rejected') {\n    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'secondary'; retry.textContent = 'إعادة إرسال للمراجعة';\n    retry.addEventListener('click', async () => {\n      retry.disabled = true;\n      try {\n        const { data, error } = await supabase.functions.invoke('merchant-review', { body: { action: 'resubmit_product', store_id: activeStore.id, product_id: product.id } });\n        if (error) throw error; if (data?.error) throw new Error(data.error);\n        await loadMerchantReview(); await loadProducts(); status($('#product-status'), 'تمت إعادة إرسال المنتج للمراجعة.', 'success');\n      } catch (error) { retry.disabled = false; status($('#product-status'), error?.message || 'تعذرت إعادة إرسال المنتج.', 'error'); }\n    });\n    actions.append(retry);\n  }
  if (Array.isArray(product.image_urls) && product.image_urls.length) {
    const image = document.createElement('img');
    image.src = product.image_urls[0];
    image.alt = product.name;
    image.loading = 'lazy';
    image.style.cssText = 'width:88px;height:88px;object-fit:cover;border-radius:10px;margin-top:10px';
    card.append(image);
  }
  card.append(head, review, description, actions);
  return card;
}
async function loadProducts() {
  productsList.replaceChildren();
  statusBox('جارٍ تحميل المنتجات…');
  const { data, error } = await supabase.from('merchant_products')
    .select('id,business_id,name,description,price,currency_code,quantity,category,image_urls,publication_status,moderation_status,created_at')
    .eq('business_id', activeStore.id)
    .order('created_at', { ascending: false });
  if (error) {
    productsList.replaceChildren();
    statusBox(error.message || 'تعذر تحميل المنتجات.', 'error');
    return;
  }
  productsList.replaceChildren();
  renderMerchantDashboard(data || []);
  if (!data?.length) {
    const empty = document.createElement('div');
    empty.className = 'status'; empty.textContent = 'لسه ما أضفت منتجات. أضف أول منتج من النموذج أدناه.';
    productsList.append(empty); return;
  }
  data.forEach(item => productsList.append(productCard(item)));
}
function statusBox(message, kind = 'info') {
  const box = document.createElement('div');
  box.className = 'status' + (kind === 'success' ? ' success' : kind === 'error' ? ' error' : '');
  box.textContent = message;
  productsList.append(box);
}
function setCategoryValue(value) {
  const select = $('#product-category');
  const category = String(value || '');
  if (category && !Array.from(select.options).some(option => option.value === category)) {
    const legacyOption = document.createElement('option');
    legacyOption.value = category;
    legacyOption.textContent = category + ' (تصنيف سابق)';
    select.append(legacyOption);
  }
  select.value = category;
}
function beginProductEdit(product) {
  clearImagePreview();
  existingImageUrls = Array.isArray(product.image_urls) ? [...product.image_urls] : [];
  renderImagePreview();
  $('#product-id').value = product.id;
  $('#product-name').value = product.name || '';
  $('#product-description').value = product.description || '';
  $('#product-price').value = product.price;
  setCurrencyValue(product.currency_code);
  $('#product-quantity').value = product.quantity;
  setCategoryValue(product.category);
  $('#product-form-title').textContent = 'تعديل بيانات المنتج';
  $('#product-save').textContent = 'حفظ التعديلات';
  $('#product-cancel').classList.remove('hidden');
  $('#product-status').textContent = 'يمكن تعديل بيانات المنتج فقط. حالة النشر والمراجعة لا تتغير من هنا.';
  productForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function deleteCurrentStore() {
  if (!activeStore || !activeUser) throw new Error('ما في متجر محدد للحذف.');
  const button = $('#delete-store'), box = $('#delete-store-status');
  if (!window.confirm('متأكد إنك عايز تحذف المتجر وكل المنتجات والصور وطلبات الاشتراك المرتبطة به نهائياً؟ حسابك الشخصي لن يُحذف.')) return;
  button.disabled = true; status(box, 'جارٍ حذف بيانات المتجر وصوره…');
  try {
    const { data, error } = await supabase.functions.invoke('delete-my-store', { body: { store_id: activeStore.id } });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || 'تعذر إكمال حذف المتجر.');
    activeStore = null; management.classList.add('hidden'); createPanel.classList.remove('hidden');
    levelForm.classList.add('hidden'); $('#pricing-panel').classList.add('hidden'); levelPicker.classList.remove('hidden'); createForm.reset();
    status($('#create-status'), 'تم حذف المتجر وبياناته وصوره. اختَر نوع التاجر وابدأ التسجيل من جديد.', 'success');
    status(box, 'تم حذف المتجر بالكامل بنجاح.', 'success');
  } catch (error) { status(box, error?.message || 'حصل خطأ أثناء حذف المتجر.', 'error'); }
  finally { button.disabled = false; }
}
$('#delete-store')?.addEventListener('click', deleteCurrentStore);\ndocument.addEventListener('click', (event) => { if (event.target.closest('#store-resubmit')) resubmitStore(); });

async function refreshPage() {
  const store = await fetchStore();
  if (!store) {
    activeStore = null;
    management.classList.add('hidden');
    createPanel.classList.remove('hidden');
    levelPicker.classList.remove('hidden'); $('#pricing-panel').classList.add('hidden'); levelForm.classList.add('hidden'); status($('#create-status'), 'حسابك جاهز. ما عندك متجر مسجل حتى الآن؛ اختَر مستوى التاجر ثم الباقة وسجّل متجرك.');
    const profile = await supabase.from('profiles').select('country_code').eq('id', activeUser.id).maybeSingle();
    if (!profile.error && profile.data?.country_code) $('#create-country').value = profile.data.country_code;
    return;
  }
  renderStore(store);
  await loadProducts();
}

const levelPicker = $('#level-picker');
const levelForm = $('#create-form');
const chosenLevelLabel = $('#chosen-level-label');

function showPricingScreen(level) {
  selectedMerchantLevel = level;
  selectedPlan = null;
  const isLarge = level === 'large';
  $('#pricing-title').textContent = isLarge ? 'التاجر الكبير' : 'التاجر الصغير';
  $('#pricing-description').textContent = isLarge ? 'للمتاجر الكبيرة' : 'للمشاريع الصغيرة والبدايات';
  $('#monthly-price').textContent = isLarge ? '15$' : '5$';
  $('#yearly-price').textContent = isLarge ? '150$' : '50$';
  $('#monthly-note').innerHTML = isLarge ? 'شهرياً<br>ابدأ بقوة من أول شهر' : 'شهرياً<br>مرونة كاملة من شهر لشهر';
  $('#yearly-note').innerHTML = isLarge ? 'سنوياً<br>شهرين كاملين مجاناً' : 'سنوياً<br>شهرين تقريباً مجاناً';
  $('#yearly-saving').textContent = isLarge ? 'وفّر 30$' : 'وفّر 10$';
  levelPicker.classList.add('hidden');
  levelForm.classList.add('hidden');
  $('#pricing-panel').classList.remove('hidden');
  $('#features-panel').classList.add('hidden');
  status($('#create-status'), 'اختَر الباقة المناسبة للمتابعة.');
}
function showPlanFeatures(level, plan) {
  selectedMerchantLevel = level;
  selectedPlan = plan;
  const amount = plan === 'yearly' ? '50' + '$' : '5' + '$';
  const period = plan === 'yearly' ? 'اشتراك سنوي' : 'اشتراك شهري';
  $('#features-plan-summary').textContent = 'التاجر الصغير · ' + period + ' ' + amount;
  levelPicker.classList.add('hidden');
  levelForm.classList.add('hidden');
  $('#pricing-panel').classList.add('hidden');
  $('#features-panel').classList.remove('hidden');
  status($('#create-status'), 'راجع مميزات الباقة، وبعدها اضغط إتمام الاشتراك لمواصلة بيانات المتجر.');
}
function showLevelForm(level, plan) {
  selectedMerchantLevel = level;
  selectedPlan = plan || null;
  $('#create-level').value = level;
  const levelName = level === 'large' ? 'تاجر كبير' : 'تاجر صغير';
  const planName = plan === 'yearly' ? 'سنوية' : 'شهرية';
  chosenLevelLabel.textContent = 'نوع المتجر: ' + levelName + (plan ? ' · الباقة: ' + planName : '');
  $('#pricing-panel').classList.add('hidden');
  $('#features-panel').classList.add('hidden');
  levelPicker.classList.add('hidden');
  levelForm.classList.remove('hidden');
  status($('#create-status'), 'أكمل بيانات متجرك. اخترت ' + levelName + (plan ? ' والباقة ' + planName + '. الدفع والتفعيل لم يُفعّلا بعد.' : '.'));
  $('#create-name').focus();
}
function showLevelPicker() {
  selectedMerchantLevel = null;
  selectedPlan = null;
  levelForm.classList.add('hidden');
  $('#pricing-panel').classList.add('hidden');
  $('#features-panel').classList.add('hidden');
  levelPicker.classList.remove('hidden');
  status($('#create-status'), 'اختَر مستوى المتجر للمتابعة.');
}
document.querySelectorAll('[data-merchant-level]').forEach(button => {
  button.addEventListener('click', () => showPricingScreen(button.dataset.merchantLevel));
});
document.querySelectorAll('[data-plan]').forEach(button => {
  button.addEventListener('click', () => {
    const plan = button.dataset.plan;
    if (selectedMerchantLevel === 'small') showPlanFeatures(selectedMerchantLevel, plan);
    else showLevelForm(selectedMerchantLevel, plan);
  });
});
$('#pricing-back').addEventListener('click', showLevelPicker);
$('#features-back').addEventListener('click', () => showPricingScreen(selectedMerchantLevel || 'small'));
$('#complete-subscription').addEventListener('click', () => showLevelForm(selectedMerchantLevel || 'small', selectedPlan));
$('#change-level').addEventListener('click', showLevelPicker);
$('#create-back').addEventListener('click', () => {
  if (selectedMerchantLevel === 'small' && selectedPlan) showPlanFeatures(selectedMerchantLevel, selectedPlan);
  else showPricingScreen(selectedMerchantLevel || $('#create-level').value);
});

$('#create-country').addEventListener('change', event => updateDefaultCurrencyPreview(event.target.value));
$('#create-store-location')?.addEventListener('click', async () => {
  const button = $('#create-store-location');
  button.disabled = true;
  status($('#create-location-status'), 'جارٍ تحديد موقع المتجر بدقة عالية…');
  try {
    registrationLocation = await getDeviceLocation();
    status($('#create-location-status'), 'تم حفظ موقع المتجر. دقة التحديد ±' + Math.round(registrationLocation.accuracy) + ' متر.', 'success');
    button.textContent = 'تحديث موقع المتجر';
  } catch (error) {
    registrationLocation = null;
    status($('#create-location-status'), error.message, 'error');
  } finally { button.disabled = false; }
});
$('#store-location-pick')?.addEventListener('click', async () => {
  const button = $('#store-location-pick');
  button.disabled = true;
  status($('#store-location-status'), 'جارٍ تحديد موقع المتجر…');
  try {
    const location = await getDeviceLocation();
    const { data, error } = await supabase.from('business_profiles').update({
      store_latitude: location.latitude,
      store_longitude: location.longitude,
      store_location_accuracy_meters: location.accuracy
    }).eq('id', activeStore.id).eq('user_id', activeUser.id)
      .select('id,user_id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,store_latitude,store_longitude,store_location_accuracy_meters,created_at').single();
    if (error) throw error;
    activeStore = data;
    renderStore(data);
    status($('#store-location-status'), 'تم حفظ موقع المتجر بنجاح. دقة التحديد ±' + Math.round(location.accuracy) + ' متر.', 'success');
  } catch (error) {
    status($('#store-location-status'), error?.message || 'تعذّر حفظ موقع المتجر.', 'error');
  } finally { button.disabled = false; }
});

async function uploadVerificationDocument(file, userId, storeId, requestKey, kind) {
  const mimeToExtension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!file) throw new Error('أكمل رفع صور الهوية والسيلفي الثلاثة.');
  if (!mimeToExtension[file.type]) throw new Error('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WEBP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('حجم كل صورة يجب ألا يتجاوز 5 ميجابايت.');
  const path = `${userId}/${storeId}/${requestKey}/${kind}.${mimeToExtension[file.type]}`;
  const { error } = await supabase.storage.from('merchant-verification').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type
  });
  if (error) throw error;
  return path;
}

createForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#create-submit');
  setBusy(button, true);
  status($('#create-status'), 'جارٍ إنشاء المتجر ورفع مستندات التحقق بأمان…');
  let createdStoreId = null;
  let uploadedVerificationPaths = [];
  let requestSaved = false;
  try {
    await requireUser();
    const storeName = $('#create-name').value.trim();
    const contactPhone = $('#create-phone').value.trim();
    const level = $('#create-level').value;
    const country = $('#create-country').value;
    const plan = selectedPlan;
    const frontFile = $('#identity-front').files[0];
    const backFile = $('#identity-back').files[0];
    const selfieFile = $('#identity-selfie').files[0];
    if (!storeName) throw new Error('اسم المتجر مطلوب.');
    if (!contactPhone) throw new Error('رقم التواصل مطلوب.');
    if (!['small', 'large'].includes(level)) throw new Error('اختَر مستوى تاجر صحيحاً.');
    if (!['monthly', 'yearly'].includes(plan)) throw new Error('ارجع واختر الباقة الشهرية أو السنوية أولاً.');
    if (!registrationLocation) throw new Error('حدد موقع متجرك الجغرافي أولاً قبل إكمال التسجيل.');
    const existing = await fetchStore();
    if (existing) {
      renderStore(existing);
      await loadProducts();
      status($('#store-status'), 'عندك متجر مسجل بالفعل؛ فتحنا لوحة إدارته.', 'success');
      return;
    }

    const { data: store, error: storeError } = await supabase.from('business_profiles').insert({
      user_id: activeUser.id,
      store_name: storeName,
      contact_phone: contactPhone,
      description: $('#create-description').value.trim(),
      country_code: country,
      city: $('#create-city').value.trim() || null,
      merchant_level: level,
      publication_status: 'draft',
      store_latitude: registrationLocation.latitude,
      store_longitude: registrationLocation.longitude,
      store_location_accuracy_meters: registrationLocation.accuracy
    }).select('id,user_id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,store_latitude,store_longitude,store_location_accuracy_meters,created_at').single();
    if (storeError) throw storeError;
    createdStoreId = store.id;

    const requestKey = crypto.randomUUID();
    const frontPath = await uploadVerificationDocument(frontFile, activeUser.id, store.id, requestKey, 'identity-front');
    uploadedVerificationPaths.push(frontPath);
    const backPath = await uploadVerificationDocument(backFile, activeUser.id, store.id, requestKey, 'identity-back');
    uploadedVerificationPaths.push(backPath);
    const selfiePath = await uploadVerificationDocument(selfieFile, activeUser.id, store.id, requestKey, 'selfie');
    uploadedVerificationPaths.push(selfiePath);

    const { error: requestError } = await supabase.from('subscription_requests').insert({
      requester_user_id: activeUser.id,
      business_id: store.id,
      requested_level: level,
      plan_code: `${level}_${plan}`,
      status: 'pending',
      id_front_path: frontPath,
      id_back_path: backPath,
      selfie_path: selfiePath
    });
    if (requestError) throw requestError;
    requestSaved = true;

    renderStore(store);
    try { await loadProducts(); } catch (loadError) { console.error('Store created; product list refresh failed', loadError); }
    status($('#store-status'), 'تم إنشاء متجرك كمسودة بنجاح، وتم إرسال طلب الاشتراك ومستندات التحقق للمراجعة. لن يظهر المتجر للعامة قبل الموافقة، ولم يتم خصم أي مبلغ.', 'success');
  } catch (error) {
    if (!requestSaved) {
      if (uploadedVerificationPaths.length) {
        const { error: cleanupError } = await supabase.storage.from('merchant-verification').remove(uploadedVerificationPaths);
        if (cleanupError) console.error('Verification file cleanup failed', cleanupError);
      }
      if (createdStoreId) {
        const { error: storeCleanupError } = await supabase.from('business_profiles').delete().eq('id', createdStoreId).eq('user_id', activeUser.id);
        if (storeCleanupError) console.error('Draft store rollback failed', storeCleanupError);
      }
    }
    status($('#create-status'), error?.message || 'تعذر إنشاء المتجر أو إرسال طلب المراجعة.', 'error');
  } finally {
    setBusy(button, false, 'إنشاء المتجر وإرسال الطلب للمراجعة');
  }
});

storeForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!activeStore) return;
  const button = $('#store-save');
  setBusy(button, true);
  status($('#store-status'), 'جارٍ حفظ بيانات المتجر…');
  try {
    await requireUser();
    const updates = {
      store_name: $('#store-name').value.trim(),
      city: $('#store-city').value.trim() || null,
      description: $('#store-description').value.trim(),
      updated_at: new Date().toISOString()
    };
    if (!updates.store_name) throw new Error('اسم المتجر مطلوب.');
    const { data, error } = await supabase.from('business_profiles').update(updates)
      .eq('id', activeStore.id).eq('user_id', activeUser.id)
      .select('id,user_id,store_name,description,country_code,city,merchant_level,publication_status,store_latitude,store_longitude,store_location_accuracy_meters,created_at').single();
    if (error) throw error;
    renderStore(data);
    try { await loadMerchantReview(); } catch (reviewError) { console.warn('[Afrodar] Review status refresh failed:', reviewError); }
    status($('#store-status'), 'تم حفظ التعديل وقراءة البيانات المحدّثة بنجاح.', 'success');
  } catch (error) {
    status($('#store-status'), error?.message || 'تعذر حفظ التعديل.', 'error');
  } finally {
    setBusy(button, false, 'حفظ بيانات المتجر');
  }
});

productForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!activeStore) return;
  const button = $('#product-save');
  const originalLabel = $('#product-id').value ? 'حفظ التعديلات' : 'حفظ المنتج كمسودة';
  setBusy(button, true);
  status($('#product-status'), 'جارٍ حفظ المنتج…');
  try {
    await requireUser();
    const id = $('#product-id').value;
    const name = $('#product-name').value.trim();
    const price = Number($('#product-price').value);
    const currency = $('#product-currency').value.trim().toUpperCase();
    const quantity = Number($('#product-quantity').value);
    if (!name) throw new Error('اسم المنتج مطلوب.');
    if (!Number.isFinite(price) || price < 0) throw new Error('أدخل سعراً صحيحاً غير سالب.');
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error('اختَر رمز العملة الصحيح المكوّن من 3 أحرف كبيرة.');
    if (!Number.isInteger(quantity) || quantity < 0) throw new Error('الكمية يجب أن تكون عدداً صحيحاً غير سالب.');
    const values = {
      name,
      description: $('#product-description').value.trim(),
      price,
      currency_code: currency,
      quantity,
      category: $('#product-category').value.trim() || null
    };
    let result;
    if (id) {
      result = await supabase.from('merchant_products').update({ ...values, updated_at: new Date().toISOString() })
        .eq('id', id).eq('business_id', activeStore.id)
        .select('id,business_id,name,description,price,currency_code,quantity,category,image_urls,publication_status,moderation_status,created_at').single();
    } else {
      result = await supabase.from('merchant_products').insert({
        business_id: activeStore.id,
        ...values,
        country_code: activeStore.country_code,
        city: activeStore.city,
        publication_status: 'draft',
        moderation_status: 'pending'
      }).select('id,business_id,name,description,price,currency_code,quantity,category,image_urls,publication_status,moderation_status,created_at').single();
    }
    if (result.error) throw result.error;
    if (selectedImageFiles.length) {
      const currentUrls = Array.isArray(result.data.image_urls) ? result.data.image_urls : existingImageUrls;
      const imageUrls = await uploadProductImages(result.data.id, selectedImageFiles, currentUrls);
      result = await supabase.from('merchant_products').update({ image_urls: imageUrls, updated_at: new Date().toISOString() })
        .eq('id', result.data.id).eq('business_id', activeStore.id)
        .select('id,business_id,name,description,price,currency_code,quantity,category,image_urls,publication_status,moderation_status,created_at').single();
      if (result.error) throw result.error;
    }
    status($('#product-status'), id
      ? 'تم تعديل بيانات المنتج وحفظها وقراءتها من قاعدة البيانات. لم تتغير حالة النشر أو المراجعة.'
      : 'تم حفظ المنتج كمسودة وقراءته من قاعدة البيانات. المنتج غير منشور وبانتظار المراجعة.', 'success');
    resetProductForm();
    await loadProducts();
  } catch (error) {
    status($('#product-status'), error?.message || 'تعذر حفظ المنتج.', 'error');
  } finally {
    setBusy(button, false, originalLabel);
  }
});
$('#gallery-pick').addEventListener('click', () => galleryInput.click());
$('#camera-pick').addEventListener('click', () => cameraInput.click());
galleryInput.addEventListener('change', event => { addImageFiles(event.target.files); galleryInput.value = ''; });
cameraInput.addEventListener('change', event => { addImageFiles(event.target.files); cameraInput.value = ''; });
$('#product-cancel').addEventListener('click', () => { resetProductForm(); status($('#product-status'), 'تم إلغاء التعديل.'); });
$('#store-refresh').addEventListener('click', async () => {
  const button = $('#store-refresh'); button.disabled = true;
  try { await refreshPage(); status($('#store-status'), 'تم تحديث بيانات المتجر والمنتجات.', 'success'); }
  catch (error) { status($('#store-status'), error?.message || 'تعذر التحديث.', 'error'); }
  finally { button.disabled = false; }
});

try {
  await requireUser();
  try { await loadCurrencyMap(); } catch (error) { console.warn('[Afrodar] Country currency defaults unavailable:', error); }
  await refreshPage();
} catch (error) {
  status($('#create-status'), error?.message || 'تعذر التحقق من الحساب.', 'error');
  const hint = document.createElement('p');
  hint.className = 'muted';
  hint.textContent = 'لو ما عندك جلسة دخول، ارجع لصفحة أفرو دار وسجّل الدخول ثم افتح إدارة المتجر.';
  createPanel.append(hint);
}
