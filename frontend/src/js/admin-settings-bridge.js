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
      return labels.some(label => value === label || value.startsWith(label + '\n'));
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

const ADMIN_NOTICE_ID = 'afrodar-admin-review-notice';
const ADMIN_TOAST_ID = 'afrodar-admin-review-toast';
let noticeTimer = null;
let noticeBusy = false;
let previousPendingTotal = null;
let currentAdminUserId = null;

function removeAdminNotice() {
  document.getElementById(ADMIN_NOTICE_ID)?.remove();
  document.getElementById(ADMIN_TOAST_ID)?.remove();
  if (noticeTimer) clearInterval(noticeTimer);
  noticeTimer = null;
  previousPendingTotal = null;
  currentAdminUserId = null;
}

function showReviewToast(storeCount, productCount) {
  document.getElementById(ADMIN_TOAST_ID)?.remove();
  const toast = document.createElement('button');
  toast.id = ADMIN_TOAST_ID;
  toast.type = 'button';
  toast.setAttribute('role', 'status');
  toast.style.cssText = 'position:fixed;z-index:99999;top:calc(env(safe-area-inset-top, 0px) + 14px);left:50%;transform:translateX(-50%);max-width:min(92vw,420px);padding:12px 16px;border:1px solid #D8B96E;border-radius:16px;background:#102447;color:#fff;box-shadow:0 12px 32px rgba(0,0,0,.24);font:700 13px/1.7 system-ui,sans-serif;text-align:center;cursor:pointer;';
  const parts = [];
  if (storeCount) parts.push('متاجر: ' + storeCount);
  if (productCount) parts.push('منتجات: ' + productCount);
  toast.textContent = '🔔 طلبات جديدة تنتظر مراجعتك · ' + parts.join(' · ') + ' — اضغط للمراجعة';
  toast.addEventListener('click', () => window.location.assign(ADMIN_URL));
  document.body.append(toast);
  window.setTimeout(() => toast.remove(), 7000);
}

function renderAdminNotice(storeCount, productCount, announce = false) {
  const total = storeCount + productCount;
  let button = document.getElementById(ADMIN_NOTICE_ID);
  if (!total) {
    button?.remove();
    return;
  }
  if (!button) {
    button = document.createElement('button');
    button.id = ADMIN_NOTICE_ID;
    button.type = 'button';
    button.setAttribute('aria-label', 'طلبات الإدارة المعلقة');
    button.style.cssText = 'position:fixed;z-index:99998;right:14px;bottom:calc(env(safe-area-inset-bottom, 0px) + 88px);display:flex;align-items:center;gap:9px;min-height:48px;padding:8px 13px;border:1px solid #D8B96E;border-radius:999px;background:#102447;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.22);font:800 13px system-ui,sans-serif;cursor:pointer;';
    button.addEventListener('click', () => window.location.assign(ADMIN_URL));
    document.body.append(button);
  }
  const badge = total > 99 ? '99+' : String(total);
  button.innerHTML = '<span aria-hidden="true" style="font-size:18px">🛡️</span><span>مراجعات الإدارة</span><span style="display:grid;place-items:center;min-width:22px;height:22px;padding:0 5px;border-radius:999px;background:#E9C978;color:#102447;font-weight:900">' + badge + '</span>';
  button.title = 'متاجر معلقة: ' + storeCount + ' · منتجات معلقة: ' + productCount;
  if (announce) showReviewToast(storeCount, productCount);
}

async function refreshAdminNotice() {
  if (noticeBusy || !supabase || !afrodarAuth.isConfigured) return;
  noticeBusy = true;
  try {
    const session = await afrodarAuth.getSession().catch(() => null);
    const userId = session?.user?.id;
    if (!userId) {
      removeAdminNotice();
      return;
    }
    if (currentAdminUserId && currentAdminUserId !== userId) removeAdminNotice();
    currentAdminUserId = userId;
    if (!(await hasAdminAccess(userId))) {
      document.getElementById(ADMIN_NOTICE_ID)?.remove();
      return;
    }
    const { data, error } = await supabase.functions.invoke('admin-moderation', { body: { action: 'list_queue' } });
    if (error || !data || data.error) return;
    const storeIds = new Set([
      ...(data.stores || []).map(item => item.id).filter(Boolean),
      ...(data.requests || []).map(item => item.business_id).filter(Boolean),
    ]);
    const storeCount = storeIds.size;
    const productCount = (data.products || []).length;
    const total = storeCount + productCount;
    const announce = previousPendingTotal !== null && total > previousPendingTotal;
    previousPendingTotal = total;
    renderAdminNotice(storeCount, productCount, announce);
  } catch (error) {
    console.warn('[Afrodar admin notice] Refresh failed:', error);
  } finally {
    noticeBusy = false;
  }
}

function startAdminNotice() {
  if (noticeTimer) return;
  void refreshAdminNotice();
  noticeTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') void refreshAdminNotice();
  }, 30000);
}

window.addEventListener('focus', () => void refreshAdminNotice());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void refreshAdminNotice();
});
afrodarAuth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT' || !session?.user?.id) removeAdminNotice();
  else void refreshAdminNotice();
});
startAdminNotice();
  });
});
observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['lang', 'dir'] });
window.addEventListener('storage', event => {
  if (event.key === 'afrodar-language') void attachAdminEntry();
});
void attachAdminEntry();
