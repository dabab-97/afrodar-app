import { supabase, isSupabaseConfigured } from './data/supabase-client.js';

const $ = (selector) => document.querySelector(selector);
const createPanel = $('#create-panel');
const management = $('#management');
const createForm = $('#create-form');
const storeForm = $('#store-form');
const productForm = $('#product-form');
const productsList = $('#products-list');
let activeStore = null;
let activeUser = null;
let currencyByCountry = new Map();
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
setCurrencyValue('SDG');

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
function resetProductForm() {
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
async function loadCurrencyMap() {
  const { data, error } = await supabase.from('country_currency_map').select('country_code,currency_code');
  if (error) throw error;
  currencyByCountry = new Map((data || []).map(row => [row.country_code, row.currency_code]));
  configureCurrencySelect();
  updateDefaultCurrencyPreview($('#create-country').value);
}
async function fetchStore() {
  const { data, error } = await supabase.from('business_profiles')
    .select('id,user_id,store_name,description,country_code,city,merchant_level,publication_status,created_at')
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
    ? 'واجهة موسعة لمتجرك. إدارة بيانات المتجر والمنتجات متاحة الآن، والخصائص المتقدمة ستظهر بعد اعتماد تفاصيلها.'
    : 'واجهة مبسطة لإدارة متجرك ومنتجاتك ومتابعة حالة النشر والمراجعة.';
  const tiles = document.createElement('div');
  tiles.className = 'dashboard-tiles';
  const tileData = isLarge
    ? [
        ['إدارة المنتجات', 'إضافة المنتجات وتعديل بياناتها متاح الآن.'],
        ['بيانات المتجر', 'تحديث الاسم والمدينة والوصف متاح الآن.'],
        ['الجملة والمخزون المتقدم', 'قيد التجهيز؛ لم تُفعّل صلاحياته بعد.'],
        ['حالة النشر والمراجعة', 'تابع حالة كل منتج من قائمة المنتجات.']
      ]
    : [
        ['إدارة المنتجات', 'إضافة المنتجات وتعديل بياناتها.'],
        ['بيانات المتجر', 'تحديث الاسم والمدينة والوصف.'],
        ['حالة النشر والمراجعة', 'متابعة حالة المنتجات من القائمة.']
      ];
  for (const [titleText, bodyText] of tileData) {
    const tile = document.createElement('div');
    tile.className = 'dashboard-tile';
    const title = document.createElement('strong');
    title.textContent = titleText;
    const body = document.createElement('span');
    body.textContent = bodyText;
    tile.append(title, body);
    tiles.append(tile);
  }
  dashboard.append(heading, intro, tiles);
  $('#store-title').textContent = store.store_name;
  $('#store-level').textContent = store.merchant_level === 'large' ? 'تاجر كبير' : 'تاجر صغير';
  $('#store-state').textContent = store.publication_status === 'published' ? 'منشور' : store.publication_status === 'suspended' ? 'موقوف' : 'مسودة';
  $('#store-meta').textContent = 'المدينة: ' + (store.city || 'غير محددة') + ' · الدولة: ' + store.country_code + ' · رقم المتجر: ' + store.id;
  $('#store-name').value = store.store_name || '';
  $('#store-city').value = store.city || '';
  $('#store-country-label').value = store.country_code || '';
  $('#store-description').value = store.description || '';
  if (!$('#product-id').value) setCurrencyValue(currencyByCountry.get(store.country_code) || '');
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
  state.textContent = product.publication_status === 'published' ? 'منشور' : product.publication_status === 'archived' ? 'مؤرشف' : 'مسودة';
  head.append(info, state);
  const review = document.createElement('div');
  review.className = 'meta';
  review.textContent = 'المراجعة: ' + (product.moderation_status === 'approved' ? 'مقبول' : product.moderation_status === 'rejected' ? 'مرفوض' : 'بانتظار المراجعة');
  const description = document.createElement('p');
  description.className = 'meta';
  description.textContent = product.description || 'لا يوجد وصف.';
  const actions = document.createElement('div');
  actions.className = 'product-actions';
  const edit = document.createElement('button');
  edit.type = 'button'; edit.className = 'secondary'; edit.textContent = 'تعديل البيانات';
  edit.addEventListener('click', () => beginProductEdit(product));
  actions.append(edit);
  card.append(head, review, description, actions);
  return card;
}
async function loadProducts() {
  productsList.replaceChildren();
  statusBox('جارٍ تحميل المنتجات…');
  const { data, error } = await supabase.from('merchant_products')
    .select('id,business_id,name,description,price,currency_code,quantity,category,publication_status,moderation_status,created_at')
    .eq('business_id', activeStore.id)
    .order('created_at', { ascending: false });
  if (error) {
    productsList.replaceChildren();
    statusBox(error.message || 'تعذر تحميل المنتجات.', 'error');
    return;
  }
  productsList.replaceChildren();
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
async function refreshPage() {
  const store = await fetchStore();
  if (!store) {
    activeStore = null;
    management.classList.add('hidden');
    createPanel.classList.remove('hidden');
    status($('#create-status'), 'حسابك جاهز. ما عندك متجر مسجل حتى الآن؛ اختَر مستوى التاجر وسجّل متجرك.');
    const profile = await supabase.from('profiles').select('country_code').eq('id', activeUser.id).maybeSingle();
    if (!profile.error && profile.data?.country_code) $('#create-country').value = profile.data.country_code;
    return;
  }
  renderStore(store);
  await loadProducts();
}

$('#create-country').addEventListener('change', event => updateDefaultCurrencyPreview(event.target.value));

createForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#create-submit');
  setBusy(button, true);
  status($('#create-status'), 'جارٍ تسجيل المتجر…');
  try {
    await requireUser();
    const storeName = $('#create-name').value.trim();
    const level = $('#create-level').value;
    const country = $('#create-country').value;
    if (!storeName) throw new Error('اسم المتجر مطلوب.');
    if (!['small', 'large'].includes(level)) throw new Error('اختَر مستوى تاجر صحيحاً.');
    const existing = await fetchStore();
    if (existing) {
      renderStore(existing);
      await loadProducts();
      status($('#create-status'), 'عندك متجر مسجل بالفعل؛ فتحنا لوحة إدارته.', 'success');
      return;
    }
    const { data, error } = await supabase.from('business_profiles').insert({
      user_id: activeUser.id,
      store_name: storeName,
      description: $('#create-description').value.trim(),
      country_code: country,
      city: $('#create-city').value.trim() || null,
      merchant_level: level,
      publication_status: 'draft'
    }).select('id,user_id,store_name,description,country_code,city,merchant_level,publication_status,created_at').single();
    if (error) throw error;
    renderStore(data);
    await loadProducts();
    status($('#store-status'), 'تم تسجيل المتجر وحفظه وقراءته من قاعدة البيانات بنجاح.', 'success');
  } catch (error) {
    status($('#create-status'), error?.message || 'تعذر تسجيل المتجر.', 'error');
  } finally {
    setBusy(button, false, 'تسجيل المتجر');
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
      .select('id,user_id,store_name,description,country_code,city,merchant_level,publication_status,created_at').single();
    if (error) throw error;
    renderStore(data);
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
        .select('id,business_id,name,description,price,currency_code,quantity,category,publication_status,moderation_status,created_at').single();
    } else {
      result = await supabase.from('merchant_products').insert({
        business_id: activeStore.id,
        ...values,
        country_code: activeStore.country_code,
        city: activeStore.city,
        publication_status: 'draft',
        moderation_status: 'pending'
      }).select('id,business_id,name,description,price,currency_code,quantity,category,publication_status,moderation_status,created_at').single();
    }
    if (result.error) throw result.error;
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
