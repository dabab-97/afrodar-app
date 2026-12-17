import { supabase } from './data/supabase-client.js';

const status = document.querySelector('#status');
const form = document.querySelector('#code-form');
const confirmLinkButton = document.querySelector('#confirm-link');
const home = new URL(import.meta.env.BASE_URL || '/', window.location.origin);
document.querySelector('#home-link').href = home.href;

function show(message, kind = '') {
  status.textContent = message;
  status.dataset.kind = kind;
}
function safeNext() {
  const raw = new URLSearchParams(window.location.search).get('next');
  if (!raw) return home;
  try {
    const candidate = new URL(raw, window.location.origin);
    if (candidate.origin !== window.location.origin) return home;
    if (!candidate.pathname.startsWith(import.meta.env.BASE_URL || '/')) return home;
    if (candidate.pathname.endsWith('/auth-confirm.html')) return home;
    return candidate;
  } catch {
    return home;
  }
}
function finish() {
  show('تم تأكيد بريدك بنجاح. جاري فتح أفرو دار…', 'success');
  window.location.replace(safeNext().href);
}

if (!supabase) {
  show('تعذر الاتصال بخدمة التحقق. ارجع للتطبيق وحاول لاحقاً.', 'error');
  form.hidden = false;
} else {
  const params = new URLSearchParams(window.location.search);
  const tokenHash = params.get('token_hash');
  const type = params.get('type') || 'email';

  // A normal Supabase redirect may already have established a session.
  // The token_hash route deliberately waits for a human click so link
  // scanners and email previews do not consume the one-time token.
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    console.error('[Afrodar] Confirmation session check failed:', sessionError);
  }
  if (sessionData?.session) {
    finish();
  } else if (tokenHash) {
    confirmLinkButton.hidden = false;
    show('اضغط زر التأكيد أدناه لإكمال تفعيل بريدك. لن يتم استخدام الرابط قبل ضغطك.');
    confirmLinkButton.addEventListener('click', async () => {
      confirmLinkButton.disabled = true;
      show('جاري تأكيد البريد…');
      try {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        if (error) throw error;
        finish();
      } catch (error) {
        console.error('[Afrodar] Email confirmation link failed:', error);
        show('تعذر تأكيد الرابط؛ قد يكون منتهي الصلاحية أو سبق استخدامه. ارجع لتسجيل الدخول واطلب رسالة واحدة جديدة عند الحاجة.', 'error');
        confirmLinkButton.disabled = false;
      }
    });
  } else {
    show('أدخل رمز التأكيد الموجود في رسالة البريد لإكمال التفعيل.');
    form.hidden = false;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase) return;
  const email = document.querySelector('#email').value.trim();
  const token = document.querySelector('#token').value.trim();
  const button = form.querySelector('button');
  if (!email || !token) return;
  button.disabled = true;
  show('جاري التحقق من الرمز…');
  try {
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw error;
    finish();
  } catch (error) {
    console.error('[Afrodar] Email confirmation code failed:', error);
    show('الرمز غير صحيح أو انتهت صلاحيته. لا تطلب رسائل متعددة؛ استخدم أحدث رسالة فقط.', 'error');
  } finally {
    button.disabled = false;
  }
});
