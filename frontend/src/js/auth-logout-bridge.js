import { afrodarAuth } from './data/supabase-client.js';

// The legacy React settings screen renders a confirmation button but its
// handler only resets local navigation. Intercept that confirmation and
// perform a real Supabase sign-out without editing the minified app bundle.
let signingOut = false;
const logoutLabels = new Set([
  'تأكيد الخروج',
  'Confirm logout',
  'Confirm log out',
  'Confirmer la déconnexion'
]);

document.addEventListener('click', async (event) => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button) return;

  const label = (button.textContent || '').replace(/\\s+/g, ' ').trim();
  if (!logoutLabels.has(label)) return;

  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();

  if (signingOut) return;
  signingOut = true;
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = 'جاري تسجيل الخروج…';

  try {
    await afrodarAuth.signOut();
    // Reload lets the existing auth gate detect the missing session and
    // display the login screen again.
    window.location.reload();
  } catch (error) {
    signingOut = false;
    button.disabled = false;
    button.textContent = originalLabel;
    console.error('[Afrodar] Sign-out failed:', error);
    window.alert('تعذر تسجيل الخروج. تحقق من الاتصال وحاول مرة أخرى.');
  }
}, true);
