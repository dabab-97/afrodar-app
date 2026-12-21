import { supabase, afrodarAuth } from './data/supabase-client.js';

const ADMIN_URL = new URL(`${import.meta.env.BASE_URL}admin.html`, window.location.origin).href;
let checkedUserId = null;
let accessCheck = null;
let authorizedUserId = null;

function currentLanguage() {
  return document.documentElement.lang === 'en' || localStorage.getItem('afrodar-language') === 'en' ? 'en' : 'ar';
}

function settingsHome() {
  const heading = [...document.querySelectorAll('h1.sr-only')]
    .find(node => ['الضبط', 'Settings'].includes((node.textContent || '').trim()));
  if (!heading) return null;
  const section = heading.closest('main') || heading.parentElement;
  if (!section) return null;
  const content = section.innerText || '';
  const homeMarkers = [
    'إدارة الحساب الشخصي', 'إدارة حساب العمل', 'الخصوصية والأمان', 'المظهر',
    'Personal account', 'Business account', 'Privacy & security', 'Appearance'
  ];
  return homeMarkers.filter(label => content.includes(label)).length >= 2 ? section : null;
}

function removeAdminEntry() {
  document.querySelectorAll('[data-afrodar-admin-entry]').forEach(node => node.remove());
}

function personalAccountAnchor(section) {
  const labels = ['Personal account', 'إدارة الحساب الشخصي'];
  const candidates = [...section.querySelectorAll('button, a, [role="button"], div, section')]
    .filter(node => {
      const value = (node.innerText || '').trim();
      return labels.some(label => value === label || value.startsWith(label + '\\n'));
    })
    .sort((a, b) => (a.innerText || '').trim().length - (b.innerText || '').trim().length);
  const match = candidates[0];
  if (!match) return null;
  return match.closest('button, a, [role="button"]') || match;
}

function addAdminEntry(section) {
  const english = currentLanguage() === 'en';
  let card = section.querySelector('[data-afrodar-admin-entry]');
  if (!card) {
    card = document.createElement('button');
    card.type = 'button';
    card.dataset.afrodarAdminEntry = 'true';
    card.className = 'mt-4 flex w-full items-center gap-3 rounded-2xl border border-amber-300 bg-[var(--navy)] p-4 text-right text-white shadow-sm transition hover:opacity-95';
    card.addEventListener('click', () => window.location.assign(ADMIN_URL));
  }
  const anchor = personalAccountAnchor(section);
  if (anchor?.parentElement) {
    if (card.parentElement !== anchor.parentElement || card.nextElementSibling !== anchor) {
      anchor.parentElement.insertBefore(card, anchor);
    }
  } else if (card.parentElement !== section || card !== section.firstElementChild) {
    section.insertBefore(card, section.firstElementChild || null);
  }
  card.setAttribute('aria-label', english ? 'Open admin dashboard' : 'فتح لوحة تحكم الإدارة');
  if (card.dataset.language !== (english ? 'en' : 'ar')) {
    card.innerHTML = english
      ? '<span aria-hidden="true" class="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-400 text-2xl text-slate-950">🛡️</span><span class="min-w-0 flex-1 text-left"><span class="block text-base font-black">Admin dashboard</span><span class="mt-1 block text-xs font-bold leading-5 text-white/75">Manage users, stores, products and merchant requests</span></span><span aria-hidden="true" class="text-xl text-amber-300">→</span>'
      : '<span aria-hidden="true" class="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-400 text-2xl text-slate-950">🛡️</span><span class="min-w-0 flex-1"><span class="block text-base font-black">لوحة تحكم الإدارة</span><span class="mt-1 block text-xs font-bold leading-5 text-white/75">إدارة المستخدمين والمتاجر والمنتجات وطلبات التجار</span></span><span aria-hidden="true" class="text-xl text-amber-300">←</span>';
    card.dataset.language = english ? 'en' : 'ar';
  }
  card.style.direction = english ? 'ltr' : 'rtl';
  card.style.textAlign = english ? 'left' : 'right';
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
observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['lang', 'dir'] });
window.addEventListener('storage', event => {
  if (event.key === 'afrodar-language') void attachAdminEntry();
});
void attachAdminEntry();
