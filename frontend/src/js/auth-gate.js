import { afrodarAuth, afrodarData, supabase } from './data/supabase-client.js';

const gate = document.createElement('section');
gate.id = 'afrodar-auth-gate';
gate.dir = 'rtl';
gate.lang = 'ar';
gate.innerHTML = `
  <div class="af-auth-card" role="main" aria-labelledby="af-auth-title">
    <header class="af-auth-brand">
      <h1 id="af-auth-title">AFRODAR</h1>
      <p>منصتك للتواصل والتجارة</p>
    </header>
    <div class="af-auth-tabs" aria-label="نوع الحساب">
      <button type="button" data-mode="login" aria-pressed="true">تسجيل الدخول</button>
      <button type="button" data-mode="signup" aria-pressed="false">إنشاء حساب</button>
    </div>
    <div class="af-auth-methods" aria-label="طريقة الدخول">
      <button type="button" data-method="phone" aria-pressed="true">رقم الهاتف</button>
      <button type="button" data-method="email" aria-pressed="false">البريد الإلكتروني</button>
    </div>
    <form id="af-auth-form" novalidate>
      <div id="af-auth-fields"></div>
      <button class="af-auth-primary" id="af-auth-submit" type="submit">متابعة</button>
    </form>
    <button class="af-auth-guest" id="af-auth-guest" type="button">تصفح كزائر</button>
    <p class="af-auth-note" id="af-auth-note" role="status" aria-live="polite"></p>
    <button class="af-auth-resend" id="af-auth-resend" type="button" hidden>إعادة إرسال رسالة التأكيد</button>
    <p class="af-auth-foot">حسابك محمي بتوثيق Supabase</p>
  </div>`;
document.body.append(gate);

const fields = gate.querySelector('#af-auth-fields');
const form = gate.querySelector('#af-auth-form');
const submit = gate.querySelector('#af-auth-submit');
const note = gate.querySelector('#af-auth-note');
const resendButton = gate.querySelector('#af-auth-resend');
const guestButton = gate.querySelector('#af-auth-guest');
let mode = 'login';
let method = 'phone';
let awaitingOtp = false;
let pendingPhone = '';
let pendingDisplayName = '';
let pendingCountryCode = 'SD';

const countries = [
  ['SD','السودان'],['EG','مصر'],['SA','السعودية'],['AE','الإمارات'],['DZ','الجزائر'],['BH','البحرين'],['KM','جزر القمر'],['DJ','جيبوتي'],['IQ','العراق'],['JO','الأردن'],['KW','الكويت'],['LB','لبنان'],['LY','ليبيا'],['MR','موريتانيا'],['MA','المغرب'],['OM','عُمان'],['PS','فلسطين'],['QA','قطر'],['SO','الصومال'],['SY','سوريا'],['TN','تونس'],['YE','اليمن']
];
const countryOptions = countries.map(([code,name]) => `<option value="${code}" ${code==='SD'?'selected':''}>${name}</option>`).join('');

function setNote(message='', kind='') {
  note.textContent = message;
  note.dataset.kind = kind;
}
function value(name) { return fields.querySelector(`[name="${name}"]`)?.value?.trim() || ''; }
function render() {
  awaitingOtp = false;
  setNote('');
  resendButton.hidden = true;
  gate.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  gate.querySelectorAll('[data-method]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.method===method)));
  const signupName = mode==='signup' ? `
    <label class="af-auth-field"><span>الاسم</span><input name="displayName" autocomplete="name" required placeholder="اكتب اسمك"></label>
    <label class="af-auth-field"><span>بلد الحساب</span><select name="countryCode">${countryOptions}</select></label>` : '';
  if (method==='phone') {
    fields.innerHTML = signupName + `
      <label class="af-auth-field"><span>رقم الهاتف مع مفتاح الدولة</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="+249xxxxxxxxx"></label>`;
    submit.textContent = 'إرسال رمز التحقق';
  } else {
    fields.innerHTML = signupName + `
      <label class="af-auth-field"><span>البريد الإلكتروني</span><input name="email" type="email" inputmode="email" autocomplete="email" required placeholder="name@example.com"></label>
      <label class="af-auth-field"><span>كلمة المرور</span><input name="password" type="password" autocomplete="${mode==='signup'?'new-password':'current-password'}" minlength="8" required placeholder="8 أحرف على الأقل"></label>`;
    submit.textContent = mode==='signup' ? 'إنشاء الحساب' : 'دخول';
  }
}
function showOtp() {
  awaitingOtp = true;
  fields.innerHTML = `
    <p style="margin:0 0 12px;color:#475569;font-size:13px">أدخل رمز التحقق المرسل إلى ${pendingPhone}</p>
    <label class="af-auth-field"><span>رمز التحقق</span><input name="token" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required placeholder="رمز التحقق"></label>`;
  submit.textContent = 'تأكيد الرمز';
}
function normalizePhone(phone) {
  return phone.replace(/[\s()-]/g,'');
}
async function completeLogin(authData, displayName='', countryCode='SD') {
  const session = authData?.session || (await afrodarAuth.getSession());
  if (!session) {
    setNote('تم إرسال طلب التسجيل. أكمل التحقق من بريدك ثم ارجع لتسجيل الدخول.', 'success');
    return false;
  }
  try {
    // Preserve an existing profile: signing in must not reset the user's
    // country, language, or theme to the login form defaults.
    const existingProfile = await afrodarData.getCurrentProfile();
    if (!existingProfile) {
      const metadata = session.user?.user_metadata || {};
      await afrodarData.saveCurrentProfile({
        displayName: displayName || metadata.display_name || '',
        countryCode: countryCode || metadata.country_code || 'SD',
        preferredLanguage: 'ar',
        themePreference: 'system'
      });
    }
  } catch (profileError) {
    console.error('[Afrodar] Profile check/save failed:', profileError);
    setNote('تم تسجيل الدخول، لكن تعذر التحقق من الملف الشخصي الآن: '+(profileError.message||'خطأ غير معروف'), 'error');
    return false;
  }
  window.AfrodarGuestMode = false;
  gate.hidden = true;
  window.dispatchEvent(new CustomEvent('afrodar:authenticated', {detail:{userId:session.user.id}}));
  return true;
}

guestButton.addEventListener('click', () => {
  window.AfrodarGuestMode = true;
  gate.hidden = true;
  window.dispatchEvent(new CustomEvent('afrodar:guest'));
});

const guestActionTerms = [
  'إعجاب','تعليق','مشاركة','إرسال','شراء','تسوق','تواصل','مراسلة','رسالة',
  'إضافة','أضف','نشر','متابعة','حفظ','تعديل','حذف','اشتراك','تسجيل','خروج',
  'حظر','إبلاغ','أبلغ','قبول','رفض','تأكيد','رفع','تحميل','صورة','فيديو','الفواتير','فاتورة',
  'صوت','ميكروفون','مرفق','منازعة','دعم','اتصال','اتصل','اطلب','طلب المنتج','إرسال الطلب','تأكيد الطلب','إنشاء طلب','الطلبات','طلباتي',
  'دردشة','مكالمة','تغيير','كلمة المرور','الدردشات','الأصدقاء','الضبط','الإعدادات',
  'إدارة','حساب','الملف الشخصي','حساب العمل','السلة','الدفع','دفع','المفضلة',
  'المخزون','المخزن','المستودع','الكمية',
  'like','comment','share','follow','message','send','buy','purchase','order','cart','payment','wishlist','favorite','invoice','invoices',
  'checkout','add','save','edit','delete','upload','download','call','chat',
  'block','report','subscribe','publish','post','reply','submit','contact',
  'support','dispute','voice','record','microphone','camera','attach','inventory','warehouse','stock'
];
const guestBrowseTerms = [
  'السوق','متجر','المنتج','المنتجات','الريلز','ريلز','reels','reel','بحث','ابحث','فلتر','تصفية','تصنيف',
  'الدولة','المدينة','السعر','رجوع','عودة','السابق','التالي','إغلاق','تفاصيل',
  'عرض','فتح','الرئيسية','home','market','store','product','search','filter',
  'category','country','city','price','back','previous','next','close','details','view','open'
];
function stopGuestAction(event, message='لإجراء هذه العملية، سجّل الدخول أو أنشئ حساباً في أفرو دار.') {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  window.alert(message);
}
document.addEventListener('click', (event) => {
  if (!window.AfrodarGuestMode) return;
  const target = event.target;
  const button = target?.closest?.('button,[role="button"]');
  const link = target?.closest?.('a[href^="tel:"],a[href^="mailto:"]');
  if (link) {
    stopGuestAction(event, 'للتواصل مع التاجر، سجّل الدخول أو أنشئ حساباً في أفرو دار.');
    return;
  }
  if (!button) return;
  const label = [
    button.textContent || '',
    button.getAttribute('aria-label') || '',
    button.getAttribute('title') || ''
  ].join(' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (guestActionTerms.some(term => label.includes(term.toLowerCase()))) {
    stopGuestAction(event);
    return;
  }
  // Main navigation must remain usable in guest mode. Restricted tabs
  // (chats, settings, invoices) are rejected above by guestActionTerms.
  const isMainNavigation = !!button.closest('nav[aria-label="التنقل الرئيسي"], [role="navigation"]');
  if (!isMainNavigation && !guestBrowseTerms.some(term => label.includes(term.toLowerCase()))) {
    stopGuestAction(event);
    return;
  }
  const fileInput = button.matches('input[type="file"]')
    ? button
    : button.querySelector?.('input[type="file"]');
  if (fileInput) stopGuestAction(event, 'رفع الصور والملفات يتطلب تسجيل الدخول.');
}, true);

function isGuestSearchForm(formElement) {
  const fields = [...(formElement?.querySelectorAll?.('input,textarea,select') || [])];
  if (!fields.length || fields.some(field => field.matches('input[type="file"],textarea,input[type="password"]'))) return false;
  return fields.some(field => {
    const hint = [field.type, field.name, field.placeholder, field.getAttribute('aria-label')].join(' ').toLowerCase();
    return hint.includes('search') || hint.includes('بحث') || hint.includes('ابحث');
  }) && fields.every(field => {
    const hint = [field.type, field.name, field.placeholder, field.getAttribute('aria-label')].join(' ').toLowerCase();
    return field.tagName === 'SELECT' || hint.includes('search') || hint.includes('بحث') || hint.includes('ابحث') || field.type === 'hidden';
  });
}
document.addEventListener('submit', (event) => {
  if (!window.AfrodarGuestMode || isGuestSearchForm(event.target)) return;
  stopGuestAction(event, 'إرسال البيانات والتفاعل يتطلب تسجيل الدخول أو إنشاء حساب في أفرو دار.');
}, true);
document.addEventListener('beforeinput', (event) => {
  if (!window.AfrodarGuestMode) return;
  const target = event.target;
  if (target?.matches?.('textarea,[contenteditable="true"],input[type="file"]')) {
    stopGuestAction(event, 'إرسال الرسائل والتعليقات ورفع الملفات يتطلب تسجيل الدخول.');
  }
}, true);
document.addEventListener('change', (event) => {
  if (!window.AfrodarGuestMode) return;
  if (event.target?.matches?.('input[type="file"]')) {
    stopGuestAction(event, 'رفع الصور والملفات يتطلب تسجيل الدخول.');
  }
}, true);

gate.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{mode=button.dataset.mode;render()}));
gate.querySelectorAll('[data-method]').forEach(button=>button.addEventListener('click',()=>{method=button.dataset.method;render()}));
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if (!afrodarAuth.isConfigured) {
    setNote('الاتصال بقاعدة البيانات غير مهيأ بعد. يلزم ضبط إعدادات النشر أولاً.', 'error');
    return;
  }
  submit.disabled = true;
  setNote('جاري المعالجة…');
  try {
    if (method==='phone' && !awaitingOtp) {
      pendingPhone = normalizePhone(value('phone'));
      if (!/^\+[1-9]\d{7,14}$/.test(pendingPhone)) throw new Error('اكتب الرقم بالصيغة الدولية، مثال: +249xxxxxxxxx');
      pendingDisplayName = value('displayName');
      pendingCountryCode = value('countryCode') || 'SD';
      await afrodarAuth.requestPhoneOtp({phone:pendingPhone, shouldCreateUser:mode==='signup'});
      showOtp();
      setNote('أرسلنا رمز التحقق. أدخله لإكمال العملية.', 'success');
      return;
    }
    if (method==='phone' && awaitingOtp) {
      const result = await afrodarAuth.verifyPhoneOtp({phone:pendingPhone, token:value('token')});
      await completeLogin(result, pendingDisplayName, pendingCountryCode);
      return;
    }
    const email=value('email'), password=fields.querySelector('[name="password"]')?.value || '';
    if (mode==='signup') {
      const result=await afrodarAuth.signUpWithEmail({email,password,displayName:value('displayName'),countryCode:value('countryCode')||'SD'});
      if (!result.session) {
        setNote('تم إنشاء الحساب. افتح رسالة التأكيد؛ الرابط يفتح صفحة تحقق آمنة، ولو تعذّر فتحه أدخل رمز الرسالة في صفحة التأكيد.', 'success');
        return;
      }
      await completeLogin(result,value('displayName'),value('countryCode')||'SD');
    } else {
      const result=await afrodarAuth.signInWithEmail({email,password});
      await completeLogin(result,'','SD');
    }
  } catch(error) {
    console.error('[Afrodar] Authentication error:',error);
    if (method === 'email' && mode === 'login' && /email not confirmed/i.test(error?.message || '')) {
      setNote('البريد لم يُؤكَّد بعد. بعد إصلاح رسالة التأكيد، استخدم زر إعادة الإرسال مرة واحدة فقط.', 'error');
      resendButton.hidden = false;
    } else {
      setNote(error?.message || 'تعذر إكمال العملية. حاول مرة أخرى.', 'error');
    }
  } finally {
    submit.disabled=false;
  }
});

try {
  if (!afrodarAuth.isConfigured) {
    setNote('الواجهة جاهزة، لكن إعدادات الاتصال لم تُضف إلى بيئة التشغيل بعد.', 'error');
  } else {
    const session=await afrodarAuth.getSession();
    if (session) {
      await completeLogin(
        { session },
        session.user?.user_metadata?.display_name || '',
        session.user?.user_metadata?.country_code || 'SD'
      );
    }
  }
} catch(error) {
  setNote(error?.message || 'تعذر فحص جلسة الحساب.', 'error');
}
render();


resendButton.addEventListener('click', async () => {
  const email = value('email');
  if (!email || !supabase) {
    setNote('اكتب البريد الإلكتروني أولاً.', 'error');
    return;
  }
  resendButton.disabled = true;
  setNote('جاري طلب رسالة تأكيد واحدة…');
  try {
    const emailRedirectTo = new URL(import.meta.env.BASE_URL || '/', window.location.origin).toString();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo },
    });
    if (error) throw error;
    setNote('تم طلب رسالة واحدة. افتح أحدث رسالة فقط ولا تضغط الرابط أكثر من مرة.', 'success');
  } catch (error) {
    console.error('[Afrodar] Confirmation resend failed:', error);
    setNote(error?.message || 'تعذر إرسال رسالة التأكيد. انتظر قليلاً قبل المحاولة مرة أخرى.', 'error');
  } finally {
    resendButton.disabled = false;
  }
});
