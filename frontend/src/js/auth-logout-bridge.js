import { afrodarAuth } from './data/supabase-client.js';

// Connect the existing Settings confirmation action to the real Supabase session.
let signingOut = false;
const logoutLabels = [
  'تأكيد الخروج',
  'Confirm logout',
  'Confirm log out',
  'Confirmer la déconnexion'
];

document.addEventListener('click', async (event) => {
  const target = event.target;
  const button = target && typeof target.closest === 'function'
    ? target.closest('button')
    : null;
  if (!button) return;

  const label = (button.textContent || '').replace(/\s+/g, ' ').trim();
  if (!logoutLabels.some((item) => label.includes(item))) return;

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

    // Reveal the already-loaded auth gate immediately. This avoids depending
    // on a reload or browser cache to return the user to the login screen.
    const gate = document.getElementById('afrodar-auth-gate');
    if (gate) {
      gate.hidden = false;
      gate.scrollTop = 0;
      const email = gate.querySelector('input[name="email"]');
      const phone = gate.querySelector('input[name="phone"]');
      if (email) email.focus();
      else if (phone) phone.focus();
    } else {
      window.location.reload();
    }
  } catch (error) {
    signingOut = false;
    button.disabled = false;
    button.textContent = originalLabel;
    console.error('[Afrodar] Sign-out failed:', error);
    window.alert('تعذر تسجيل الخروج. تحقق من الاتصال وحاول مرة أخرى.');
  }
}, true);
