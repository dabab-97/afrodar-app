import { supabase, afrodarAuth, afrodarData } from './data/supabase-client.js';

const form = document.querySelector('#profile-form');
const statusBox = document.querySelector('#status');
const saveButton = document.querySelector('#save');
const fields = {
  displayName: form.elements.displayName,
  countryCode: form.elements.countryCode,
  preferredLanguage: form.elements.preferredLanguage,
  themePreference: form.elements.themePreference,
};

function report(message, kind = '') {
  statusBox.textContent = message;
  statusBox.dataset.kind = kind;
}

async function loadProfile() {
  if (!afrodarAuth.isConfigured) throw new Error('إعدادات الاتصال بقاعدة البيانات غير متاحة.');
  const session = await afrodarAuth.getSession();
  if (!session) {
    window.location.href = './';
    throw new Error('سجّل الدخول أولاً.');
  }
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  const profile = await afrodarData.getCurrentProfile();
  if (!profile) throw new Error('لم يتم العثور على ملف شخصي لهذا الحساب.');

  fields.displayName.value = profile.display_name || '';
  fields.countryCode.value = profile.country_code || 'SD';
  fields.preferredLanguage.value = profile.preferred_language || 'ar';
  fields.themePreference.value = profile.theme_preference || 'system';
  document.querySelector('#email').value = userData.user?.email || 'غير مرتبط';
  document.querySelector('#phone').value = userData.user?.phone || 'غير مرتبط';
  report('تم تحميل الملف الشخصي من قاعدة البيانات بنجاح.', 'success');
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  saveButton.disabled = true;
  report('جاري حفظ التعديلات…');
  try {
    const profile = await afrodarData.updateCurrentProfile({
      displayName: fields.displayName.value,
      countryCode: fields.countryCode.value,
      preferredLanguage: fields.preferredLanguage.value,
      themePreference: fields.themePreference.value,
    });
    report('تم حفظ الملف الشخصي وقراءة البيانات المحدّثة من قاعدة البيانات.\nالاسم: ' + (profile.display_name || '—') + '\nالدولة: ' + (profile.country_code || '—') + '\nاللغة: ' + profile.preferred_language + '\nالمظهر: ' + profile.theme_preference, 'success');
  } catch (error) {
    report('تعذر حفظ التعديلات: ' + (error?.message || 'خطأ غير معروف.'), 'error');
  } finally {
    saveButton.disabled = false;
  }
});

loadProfile().catch((error) => report(error?.message || 'تعذر تحميل بيانات الحساب.', 'error'));
