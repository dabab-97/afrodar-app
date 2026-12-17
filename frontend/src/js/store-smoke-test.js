import { supabase, isSupabaseConfigured } from './data/supabase-client.js';

const form = document.querySelector('#store-form');
const button = document.querySelector('#submit');
const status = document.querySelector('#status');
const nameInput = document.querySelector('#store-name');
const cityInput = document.querySelector('#store-city');
const countryInput = document.querySelector('#store-country');
const merchantLevelInput = document.querySelector('#merchant-level');
const editSection = document.querySelector('#edit-section');
const editForm = document.querySelector('#edit-form');
const editName = document.querySelector('#edit-store-name');
const editCity = document.querySelector('#edit-store-city');
const editButton = document.querySelector('#edit-submit');
const editResult = document.querySelector('#edit-result');
const productSection = document.querySelector('#product-section');
const productForm = document.querySelector('#product-form');
const productButton = document.querySelector('#product-submit');
const productResult = document.querySelector('#product-result');

let activeStore = null;
let currencyByCountry = new Map();
const currencyInput = document.querySelector('#product-currency');
const currencyNames = {"AED":"الدرهم الإماراتي","BHD":"الدينار البحريني","DZD":"الدينار الجزائري","DJF":"الفرنك الجيبوتي","EGP":"الجنيه المصري","IQD":"الدينار العراقي","JOD":"الدينار الأردني","KWD":"الدينار الكويتي","KMF":"الفرنك القمري","LBP":"الليرة اللبنانية","LYD":"الدينار الليبي","MAD":"الدرهم المغربي","MRU":"الأوقية الموريتانية","OMR":"الريال العُماني","QAR":"الريال القطري","SAR":"الريال السعودي","SDG":"الجنيه السوداني","SOS":"الشلن الصومالي","SYP":"الليرة السورية","TND":"الدينار التونسي","USD":"الدولار الأمريكي","YER":"الريال اليمني"};
function setCurrencyForCountry(countryCode) {
  const code = currencyByCountry.get(countryCode);
  currencyInput.value = code || '';
  const preview = document.querySelector('#store-currency-preview');
  preview.textContent = code
    ? 'العملة الافتراضية: ' + code + ' — ' + (currencyNames[code] || 'عملة الدولة')
    : 'لا توجد عملة افتراضية محددة لهذه الدولة؛ اختر العملة يدوياً.';
}
async function loadCurrencyMap() {
  const { data, error } = await supabase.from('country_currency_map').select('country_code,currency_code');
  if (error) throw error;
  currencyByCountry = new Map((data || []).map(row => [row.country_code, row.currency_code]));
}

function show(target, message, kind = 'info') {
  target.textContent = message;
  target.style.background = kind === 'success' ? '#eaf7ef' : kind === 'error' ? '#fff0ef' : '#f1f4f8';
  target.style.color = kind === 'success' ? '#17643a' : kind === 'error' ? '#9a2922' : '#26364b';
}

async function currentUser() {
  if (!isSupabaseConfigured || !supabase) throw new Error('إعدادات Supabase غير متاحة في هذا البناء.');
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('جلسة الدخول غير موجودة. افتح أفرو دار وسجّل الدخول أولاً.');
  return data.user;
}

async function loadStore() {
  const user = await currentUser();
  const { data, error } = await supabase
    .from('business_profiles')
    .select('id,user_id,store_name,description,publication_status,merchant_level,country_code,city,created_at')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

function renderStore(store) {
  activeStore = store;
  show(
    status,
    'تم العثور على متجر مرتبط بحسابك.\n' +
    'الاسم: ' + store.store_name + '\n' +
    'الحالة: ' + store.publication_status + '\n' +
    'المستوى: ' + store.merchant_level + '\n' +
    'المدينة: ' + (store.city || 'غير محددة') + '\n' +
    'معرّف المتجر: ' + store.id,
    'success'
  );
  nameInput.value = store.store_name;
  cityInput.value = store.city || '';
  countryInput.value = store.country_code || 'SD';
  setCurrencyForCountry(countryInput.value);
  button.disabled = true;
  button.textContent = 'المتجر موجود بالفعل';
  editName.value = store.store_name;
  editCity.value = store.city || '';
  editSection.hidden = false;
  productSection.hidden = false;
}

try {
  await currentUser();
  try { await loadCurrencyMap(); } catch (error) { console.warn('[Afrodar] Currency defaults unavailable:', error); }
  setCurrencyForCountry(countryInput.value);
  const store = await loadStore();
  if (store) {
    renderStore(store);
  } else {
    show(status, 'جلسة الدخول سليمة. لا يوجد متجر بعد؛ يمكنك إنشاء متجر تجريبي كمسودة.');
  }
} catch (error) {
  show(status, error?.message || 'تعذر التحقق من المتجر.', 'error');
  button.disabled = true;
}

countryInput.addEventListener('change', () => setCurrencyForCountry(countryInput.value));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  show(status, 'جارٍ إنشاء المتجر التجريبي…');
  try {
    const user = await currentUser();
    const existing = await loadStore();
    if (existing) {
      renderStore(existing);
      return;
    }
    const storeName = nameInput.value.trim();
    const merchantLevel = merchantLevelInput.value;
    if (!storeName) throw new Error('اكتب اسم المتجر أولاً.');
    if (!['small', 'large'].includes(merchantLevel)) throw new Error('اختَر نوع تاجر صحيحاً.');
    const { data, error } = await supabase
      .from('business_profiles')
      .insert({
        user_id: user.id,
        store_name: storeName,
        description: 'متجر تجريبي للتحقق من اتصال قاعدة بيانات أفرو دار.',
        country_code: countryInput.value,
        city: cityInput.value.trim() || null,
        merchant_level: merchantLevel,
        publication_status: 'draft'
      })
      .select('id,user_id,store_name,description,publication_status,merchant_level,country_code,city,created_at')
      .single();
    if (error) throw error;
    renderStore(data);
    show(status, status.textContent + '\nنجح الحفظ في Supabase. حدّث الصفحة للتأكد من بقاء البيانات.', 'success');
  } catch (error) {
    show(status, error?.message || 'تعذر إنشاء المتجر.', 'error');
    button.disabled = false;
  }
});

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!activeStore) return;
  editButton.disabled = true;
  show(editResult, 'جارٍ حفظ تعديل المتجر والتحقق منه…');
  try {
    const user = await currentUser();
    const updates = {
      store_name: editName.value.trim(),
      city: editCity.value.trim() || null,
      updated_at: new Date().toISOString()
    };
    if (!updates.store_name) throw new Error('اسم المتجر مطلوب.');
    const { data, error } = await supabase
      .from('business_profiles')
      .update(updates)
      .eq('id', activeStore.id)
      .eq('user_id', user.id)
      .select('id,user_id,store_name,city,publication_status,merchant_level,country_code,updated_at')
      .single();
    if (error) throw error;
    activeStore = { ...activeStore, ...data };
    renderStore(activeStore);
    show(editResult, 'نجح التعديل وتمت قراءة البيانات المحدّثة من قاعدة البيانات.\nالاسم: ' + data.store_name + '\nالمدينة: ' + (data.city || 'غير محددة'), 'success');
  } catch (error) {
    show(editResult, error?.message || 'تعذر تعديل المتجر.', 'error');
  } finally {
    editButton.disabled = false;
  }
});

productForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!activeStore) return;
  productButton.disabled = true;
  show(productResult, 'جارٍ حفظ المنتج التجريبي…');
  try {
    const user = await currentUser();
    const name = document.querySelector('#product-name').value.trim();
    const description = document.querySelector('#product-description').value.trim();
    const price = Number(document.querySelector('#product-price').value);
    const currencyCode = currencyInput.value;
    const quantity = Number.parseInt(document.querySelector('#product-quantity').value, 10);
    const category = document.querySelector('#product-category').value.trim() || null;

    if (!name) throw new Error('اسم المنتج مطلوب.');
    if (!Number.isFinite(price) || price < 0) throw new Error('السعر يجب أن يكون صفراً أو أكبر.');
    if (!/^[A-Z]{3}$/.test(currencyCode)) throw new Error('اختَر عملة صحيحة من القائمة.');
    if (!Number.isInteger(quantity) || quantity < 0) throw new Error('الكمية يجب أن تكون عدداً صحيحاً غير سالب.');

    const { data: existing, error: existingError } = await supabase
      .from('merchant_products')
      .select('id,name,price,currency_code,quantity,publication_status,moderation_status')
      .eq('business_id', activeStore.id)
      .eq('name', name)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      show(productResult, 'يوجد منتج بهذا الاسم في متجرك بالفعل؛ لم ننشئ نسخة مكررة.\nمعرّف المنتج: ' + existing.id, 'success');
      return;
    }

    const { data, error } = await supabase
      .from('merchant_products')
      .insert({
        business_id: activeStore.id,
        name,
        description,
        price,
        currency_code: currencyCode,
        quantity,
        country_code: activeStore.country_code,
        city: activeStore.city,
        category,
        publication_status: 'draft',
        moderation_status: 'pending'
      })
      .select('id,business_id,name,description,price,currency_code,quantity,country_code,city,category,publication_status,moderation_status,created_at')
      .single();
    if (error) throw error;

    show(
      productResult,
      'تم حفظ المنتج وقراءته من قاعدة البيانات بنجاح.\n' +
      'المنتج: ' + data.name + '\n' +
      'السعر: ' + data.price + ' ' + data.currency_code + '\n' +
      'الكمية: ' + data.quantity + '\n' +
      'حالة النشر: ' + data.publication_status + '\n' +
      'حالة المراجعة: ' + data.moderation_status + '\n' +
      'معرّف المنتج: ' + data.id,
      'success'
    );
  } catch (error) {
    show(productResult, error?.message || 'تعذر حفظ المنتج.', 'error');
  } finally {
    productButton.disabled = false;
  }
});
