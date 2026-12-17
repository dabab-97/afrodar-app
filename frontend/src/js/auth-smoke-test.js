import { afrodarAuth, afrodarData } from './data/supabase-client.js';

const statusBox = document.querySelector('#status');
const forms = [...document.querySelectorAll('form')];
const buttons = [...document.querySelectorAll('button')];

function report(message, kind='') {
  statusBox.textContent = message;
  statusBox.dataset.kind = kind;
}
function busy(value) {
  forms.forEach(form => form.querySelectorAll('button').forEach(button => button.disabled = value));
  buttons.forEach(button => button.disabled = value);
}
function errorText(error) {
  return error?.message || 'حصل خطأ غير معروف.';
}

async function inspectSession() {
  if (!afrodarAuth.isConfigured) {
    report('إعدادات Supabase غير متاحة في هذا النشر. راجع متغيرات VITE_SUPABASE_URL وVITE_SUPABASE_PUBLISHABLE_KEY.', 'error');
    return;
  }
  const session = await afrodarAuth.getSession();
  if (!session) {
    report('الاتصال جاهز. لا توجد جلسة دخول حالياً. جرّب إنشاء حساب أو تسجيل الدخول.');
    return;
  }
  const profile = await afrodarData.getCurrentProfile();
  if (!profile) {
    const metadata = session.user?.user_metadata || {};
    const saved = await afrodarData.saveCurrentProfile({
      displayName: metadata.display_name || '',
      countryCode: metadata.country_code || 'SD',
      preferredLanguage: 'ar',
      themePreference: 'system'
    });
    report('الجلسة موجودة، ولم يكن هناك ملف شخصي. تم إنشاء الملف الشخصي وقراءته بنجاح.\nمعرّف الحساب: '+session.user.id+'\nالاسم: '+(saved.display_name || '—')+'\nالدولة: '+(saved.country_code || '—'), 'success');
    return;
  }
  report('نجح فحص الجلسة وقراءة الملف الشخصي من قاعدة البيانات.\nمعرّف الحساب: '+session.user.id+'\nالاسم: '+(profile.display_name || '—')+'\nالدولة: '+(profile.country_code || '—')+'\nاللغة: '+profile.preferred_language+'\nالمظهر: '+profile.theme_preference, 'success');
}

document.querySelector('#signup-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = form.elements.name.value.trim();
  const country = form.elements.country.value;
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  busy(true);
  report('جاري إنشاء الحساب…');
  try {
    const result = await afrodarAuth.signUpWithEmail({email,password,displayName:name,countryCode:country});
    if (!result.session) {
      report('تم إرسال طلب إنشاء الحساب. افتح رسالة التأكيد المرسلة إلى بريدك، ثم استخدم نموذج تسجيل الدخول في هذه الصفحة. لا توجد جلسة نشطة بعد.', 'success');
      return;
    }
    const profile = await afrodarData.saveCurrentProfile({displayName:name,countryCode:country,preferredLanguage:'ar',themePreference:'system'});
    report('نجح إنشاء الحساب وتسجيل الدخول وحفظ الملف الشخصي وقراءته.\nمعرّف الحساب: '+result.user.id+'\nالاسم: '+(profile.display_name || '—')+'\nالدولة: '+(profile.country_code || '—'), 'success');
  } catch(error) {
    report('تعذر إنشاء الحساب: '+errorText(error), 'error');
  } finally { busy(false); }
});

document.querySelector('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  busy(true);
  report('جاري تسجيل الدخول…');
  try {
    const result = await afrodarAuth.signInWithEmail({email:form.elements.email.value.trim(),password:form.elements.password.value});
    let profile = await afrodarData.getCurrentProfile();
    if (!profile) {
      const metadata = result.user?.user_metadata || {};
      profile = await afrodarData.saveCurrentProfile({displayName:metadata.display_name || '',countryCode:metadata.country_code || 'SD',preferredLanguage:'ar',themePreference:'system'});
    }
    report('نجح تسجيل الدخول وقراءة الملف الشخصي.\nمعرّف الحساب: '+result.user.id+'\nالاسم: '+(profile.display_name || '—')+'\nالدولة: '+(profile.country_code || '—'), 'success');
  } catch(error) {
    report('تعذر تسجيل الدخول: '+errorText(error), 'error');
  } finally { busy(false); }
});

document.querySelector('#logout').addEventListener('click', async () => {
  busy(true);
  try {
    await afrodarAuth.signOut();
    const session = await afrodarAuth.getSession();
    report(session ? 'تنبيه: ما زالت هناك جلسة نشطة.' : 'نجح تسجيل الخروج. لا توجد جلسة نشطة الآن.', session ? 'error' : 'success');
  } catch(error) { report('تعذر تسجيل الخروج: '+errorText(error), 'error'); }
  finally { busy(false); }
});

document.querySelector('#refresh').addEventListener('click', async () => {
  busy(true);
  try { await inspectSession(); }
  catch(error) { report('تعذر فحص الجلسة أو الملف الشخصي: '+errorText(error), 'error'); }
  finally { busy(false); }
});

inspectSession().catch(error => report('تعذر بدء فحص الحساب: '+errorText(error), 'error'));
