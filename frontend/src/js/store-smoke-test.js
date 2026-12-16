import { supabase, isSupabaseConfigured } from './data/supabase-client.js';

const form = document.querySelector('#store-form');
const button = document.querySelector('#submit');
const status = document.querySelector('#status');
const nameInput = document.querySelector('#store-name');
const cityInput = document.querySelector('#store-city');

function show(message, kind = 'info') {
  status.textContent = message;
  status.style.background = kind === 'success' ? '#eaf7ef' : kind === 'error' ? '#fff0ef' : '#f1f4f8';
  status.style.color = kind === 'success' ? '#17643a' : kind === 'error' ? '#9a2922' : '#26364b';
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
    .select('id,store_name,publication_status,merchant_level,country_code,city,created_at')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

function renderStore(store) {
  show(
    'تم العثور على متجر مرتبط بحسابك.\n' +
    'الاسم: ' + store.store_name + '\n' +
    'الحالة: ' + store.publication_status + '\n' +
    'المستوى: ' + store.merchant_level + '\n' +
    'معرّف المتجر: ' + store.id,
    'success'
  );
  button.disabled = true;
  button.textContent = 'المتجر موجود بالفعل';
}

try {
  const store = await loadStore();
  if (store) renderStore(store);
  else show('جلسة الدخول سليمة. لا يوجد متجر بعد؛ يمكنك إنشاء متجر تجريبي كمسودة.');
} catch (error) {
  show(error?.message || 'تعذر التحقق من المتجر.', 'error');
  button.disabled = true;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  show('جارٍ إنشاء المتجر التجريبي…');
  try {
    const user = await currentUser();
    const existing = await loadStore();
    if (existing) {
      renderStore(existing);
      return;
    }
    const storeName = nameInput.value.trim();
    if (!storeName) throw new Error('اكتب اسم المتجر أولاً.');
    const { data, error } = await supabase
      .from('business_profiles')
      .insert({
        user_id: user.id,
        store_name: storeName,
        description: 'متجر تجريبي للتحقق من اتصال قاعدة بيانات أفرو دار.',
        country_code: 'SD',
        city: cityInput.value.trim() || null,
        merchant_level: 'small',
        publication_status: 'draft'
      })
      .select('id,store_name,publication_status,merchant_level,country_code,city,created_at')
      .single();
    if (error) throw error;
    renderStore(data);
    status.textContent += '\nنجح الحفظ في Supabase. حدّث الصفحة للتأكد من بقاء البيانات.';
  } catch (error) {
    show(error?.message || 'تعذر إنشاء المتجر.', 'error');
    button.disabled = false;
  }
});
