import { afrodarAuth } from './data/supabase-client.js';

const ENTRY_ID = 'afrodar-merchant-entry';

function showMerchantEntry() {
  if (document.getElementById(ENTRY_ID)) return;
  if (location.pathname.endsWith('/my-store.html')) return;

  const link = document.createElement('a');
  link.id = ENTRY_ID;
  link.href = new URL('../../my-store.html', import.meta.url).toString();
  link.textContent = 'إدارة متجري';
  link.setAttribute('aria-label', 'فتح لوحة إدارة المتجر');
  link.style.cssText = [
    'position:fixed',
    'z-index:9998',
    'inset-inline-end:14px',
    'bottom:calc(78px + env(safe-area-inset-bottom, 0px))',
    'display:inline-flex',
    'align-items:center',
    'justify-content:center',
    'min-height:44px',
    'padding:0 17px',
    'border:1px solid #d4af37',
    'border-radius:24px',
    'background:#071f45',
    'color:#f7df91',
    'font:700 13px system-ui,sans-serif',
    'text-decoration:none',
    'box-shadow:0 8px 24px #071f4533'
  ].join(';');
  document.body.append(link);
}

window.addEventListener('afrodar:authenticated', showMerchantEntry);
window.addEventListener('afrodar:supabase-status', async (event) => {
  if (!event.detail?.configured) return;
  try {
    const session = await afrodarAuth.getSession();
    if (session) showMerchantEntry();
  } catch (error) {
    console.warn('[Afrodar] Merchant entry could not verify the session:', error);
  }
});

if (afrodarAuth.isConfigured) {
  try {
    if (await afrodarAuth.getSession()) showMerchantEntry();
  } catch (error) {
    console.warn('[Afrodar] Merchant entry session check failed:', error);
  }
}
