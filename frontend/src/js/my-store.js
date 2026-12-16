import { afrodarData, isSupabaseConfigured } from './data/supabase-client.js';

const target = document.querySelector('#store');
const refresh = document.querySelector('#refresh');

function show(message, kind = 'info') {
  target.className = 'status';
  target.textContent = message;
  if (kind === 'error') {
    target.style.background = '#fff0ef';
    target.style.color = '#9a2922';
  }
}

function row(label, value) {
  const item = document.createElement('div');
  item.className = 'meta';
  const key = document.createElement('span');
  key.className = 'key';
  key.textContent = label;
  const val = document.createElement('span');
  val.className = 'value';
  val.textContent = value || '—';
  item.append(key, val);
  return item;
}

async function loadStore() {
  refresh.disabled = true;
  show('جارٍ تحميل بيانات المتجر…');
  try {
    if (!isSupabaseConfigured) throw new Error('إعدادات الاتصال غير متاحة في هذا الإصدار.');
    const store = await afrodarData.getMyStore();
    target.replaceChildren();
    if (!store) {
      show('ما عندك متجر مسجل في هذا الحساب حتى الآن.');
      return;
    }
    const title = document.createElement('h2');
    title.className = 'name';
    title.textContent = store.store_name;
    const state = document.createElement('div');
    state.className = 'meta';
    const stateLabel = document.createElement('span');
    stateLabel.className = 'key';
    stateLabel.textContent = 'حالة النشر';
    const stateValue = document.createElement('span');
    stateValue.className = 'draft';
    stateValue.textContent = store.publication_status === 'draft' ? 'مسودة — غير ظاهر للزوار' : store.publication_status === 'published' ? 'منشور' : 'موقوف';
    state.append(stateLabel, stateValue);
    target.append(title, state,
      row('المستوى', store.merchant_level === 'large' ? 'كبير' : 'صغير'),
      row('الدولة', store.country_code),
      row('المدينة', store.city),
      row('الوصف', store.description),
      row('معرّف المتجر', store.id),
      row('تاريخ الإنشاء', new Date(store.created_at).toLocaleString('ar'))
    );
  } catch (error) {
    show(error?.message || 'تعذر تحميل بيانات المتجر.', 'error');
  } finally {
    refresh.disabled = false;
  }
}

refresh.addEventListener('click', loadStore);
await loadStore();