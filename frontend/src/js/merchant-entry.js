import { afrodarAuth, afrodarData } from './data/supabase-client.js';

const ENTRY_ID = 'afrodar-merchant-entry';
let lookupInProgress = false;
let lastUserId = null;

function hideMerchantEntry() {
  document.getElementById(ENTRY_ID)?.remove();
}

function showMerchantEntry() {
  if (document.getElementById(ENTRY_ID)) return;
  if (location.pathname.endsWith('/my-store.html')) return;

  const link = document.createElement('a');
  link.id = ENTRY_ID;
  link.href = `${import.meta.env.BASE_URL}my-store.html`;
  link.textContent = '🏪';
  link.setAttribute('aria-label', 'إدارة متجري');
  link.title = 'إدارة متجري';
  link.style.cssText = [
    'position:fixed',
    'z-index:9998',
    'inset-inline-start:14px',
    'bottom:calc(78px + env(safe-area-inset-bottom, 0px))',
    'display:inline-flex',
    'align-items:center',
    'justify-content:center',
    'width:52px',
    'height:52px',
    'padding:0',
    'font-size:23px',
    'border:1px solid #d4af37',
    'border-radius:50%',
    'background:#071f45',
    'color:#f7df91',
    'font:700 13px system-ui,sans-serif',
    'text-decoration:none',
    'box-shadow:0 8px 24px #071f4533'
  ].join(';');
  document.body.append(link);
}

async function syncMerchantEntry() {
  if (lookupInProgress || location.pathname.endsWith('/my-store.html')) return;
  lookupInProgress = true;
  try {
    const session = await afrodarAuth.getSession();
    if (!session?.user?.id) {
      lastUserId = null;
      hideMerchantEntry();
      return;
    }
    if (lastUserId && lastUserId !== session.user.id) hideMerchantEntry();
    lastUserId = session.user.id;

    // The management shortcut is available only after a store record
    // has actually been created for this signed-in account.
    const store = await afrodarData.getMyStore();
    if (store?.id) showMerchantEntry();
    else hideMerchantEntry();
  } catch (error) {
    hideMerchantEntry();
    console.warn('[Afrodar] Merchant entry could not verify store registration:', error);
  } finally {
    lookupInProgress = false;
  }
}

window.addEventListener('afrodar:authenticated', syncMerchantEntry);
window.addEventListener('afrodar:guest', hideMerchantEntry);
window.addEventListener('afrodar:supabase-status', (event) => {
  if (event.detail?.configured) syncMerchantEntry();
});
window.addEventListener('pageshow', syncMerchantEntry);

if (afrodarAuth.isConfigured) syncMerchantEntry();
