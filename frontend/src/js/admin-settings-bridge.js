import { supabase, afrodarAuth } from './data/supabase-client.js';

const ADMIN_URL = new URL(`${import.meta.env.BASE_URL}admin.html`, window.location.origin).href;
let checkedUserId = null;
let accessCheck = null;
let authorizedUserId = null;

function settingsHome() {
  const heading = [...document.querySelectorAll('h1.sr-only')]
    .find(node => ['الضبط', 'Settings'].includes((node.textContent || '').trim()));
  if (!heading) return null;
  const section = heading.closest('section');
  if (!section) return null;
  const content = section.innerText || '';
  const homeMarkers = ['إدارة الحساب الشخصي', 'إدارة حساب العمل', 'الخصوصية والأمان', 'المظهر'];
  return homeMarkers.filter(label => content.includes(label)).length >= 2 ? section : null;
}

function removeAdminEntry() {
  document.querySelectorAll('[data-afrodar-admin-entry]').forEach(node => node.remove());
}

function addAdminEntry(section) {
  if (section.querySelector('[data-afrodar-admin-entry]')) return;
  const card = document.createElement('button');
  card.type = 'button';
  card.dataset.afrodarAdminEntry = 'true';
  card.className = 'mt-4 flex w-full items-center gap-3 rounded-2xl border border-amber-300 bg-[var(--navy)] p-4 text-right text-white shadow-sm transition hover:opacity-95';
  card.setAttribute('aria-label', 'فتح لوحة تحكم الإدارة');
  card.innerHTML = '<span aria-hidden="true" class="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-400 text-2xl text-slate-950">🛡️</span><span class="min-w-0 flex-1"><span class="block text-base font-black">لوحة تحكم الإدارة</span><span class="mt-1 block text-xs font-bold leading-5 text-white/75">إدارة المستخدمين والمتاجر والمنتجات وطلبات التجار</span></span><span aria-hidden="true" class="text-xl text-amber-300">←</span>';
  card.addEventListener('click', () => window.location.assign(ADMIN_URL));
  section.insertBefore(card, section.children[1] || null);
}

async function hasAdminAccess(userId) {
  if (authorizedUserId === userId) return true;
  if (checkedUserId === userId && accessCheck) return accessCheck;
  checkedUserId = userId;
  accessCheck = (async () => {
    try {
      const { data, error } = await supabase.functions.invoke('admin-moderation', {
        body: { action: 'check_access' }
      });
      if (error || data?.authorized !== true) return false;
      authorizedUserId = userId;
      return true;
    } catch {
      return false;
    }
  })();
  return accessCheck;
}

async function attachAdminEntry() {
  const section = settingsHome();
  if (!section) {
    removeAdminEntry();
    return;
  }
  const session = await afrodarAuth.getSession().catch(() => null);
  if (!session?.user?.id) {
    checkedUserId = null;
    accessCheck = null;
    authorizedUserId = null;
    removeAdminEntry();
    return;
  }
  if (checkedUserId && checkedUserId !== session.user.id) {
    checkedUserId = null;
    accessCheck = null;
    authorizedUserId = null;
    removeAdminEntry();
  }
  if (await hasAdminAccess(session.user.id)) addAdminEntry(section);
  else removeAdminEntry();
}

let scheduled = false;
const observer = new MutationObserver(() => {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    void attachAdminEntry();
  });
});
observer.observe(document.documentElement, { childList: true, subtree: true });
void attachAdminEntry();
