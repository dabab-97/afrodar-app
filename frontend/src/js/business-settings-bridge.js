import { supabase, afrodarAuth } from './data/supabase-client.js';

const COUNTRY_NAMES = {
  SD:'السودان', EG:'مصر', SA:'السعودية', QA:'قطر', DZ:'الجزائر',
  BH:'البحرين', KM:'جزر القمر', DJ:'جيبوتي', IQ:'العراق', JO:'الأردن',
  KW:'الكويت', LB:'لبنان', LY:'ليبيا', MR:'موريتانيا', MA:'المغرب',
  OM:'عُمان', PS:'فلسطين', AE:'الإمارات', SO:'الصومال', SY:'سوريا',
  TN:'تونس', YE:'اليمن'
};
const COUNTRY_CODES = Object.fromEntries(Object.entries(COUNTRY_NAMES).map(([code,name])=>[name,code]));
const LABELS = {
  name:['اسم المتجر / التاجر','Store name'],
  phone:['رقم تواصل العمل','Business phone'],
  email:['بريد العمل','Business email'],
  description:['وصف المتجر','Store description'],
  country:['الدولة','Country']
};
const PRIVACY = {
  whoSees:{'الجميع':'everyone','أنا فقط':'private','الأصدقاء':'friends'},
  whoCanMessage:{'الجميع':'everyone','الأصدقاء':'friends','لا أحد':'nobody'},
  whoCanSeeProducts:{'الجميع':'everyone','الأصدقاء':'friends','أنا فقط':'private'}
};
let busy=false;
let activePanel=null;
let activeStore=null;
let lastLoadKey='';

function labelControl(key) {
  const labels=[...document.querySelectorAll('label')];
  const label=labels.find(node=>LABELS[key].some(value=>(node.innerText||node.textContent||'').includes(value)));
  return label?.querySelector('input,textarea,select')||null;
}
function commonAncestor(nodes) {
  if(!nodes.length) return null;
  let node=nodes[0];
  while(node&&!nodes.every(other=>node.contains(other))) node=node.parentElement;
  return node;
}
function findTarget() {
  const fields=Object.fromEntries(Object.keys(LABELS).map(key=>[key,labelControl(key)]));
  if(Object.values(fields).some(value=>!value)) return null;
  const panel=commonAncestor(Object.values(fields));
  if(!panel||!(panel.innerText||'').includes('الخصوصية والأمان')) return null;
  return {panel,fields};
}
function setReactValue(element,value) {
  if(!element||value===undefined||value===null) return;
  const next=String(value);
  if(element.value===next) return;
  const proto=element instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:
    element instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
  const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;
  if(setter) setter.call(element,next); else element.value=next;
  element.dispatchEvent(new Event('input',{bubbles:true}));
  element.dispatchEvent(new Event('change',{bubbles:true}));
}
function ensureCountryOption(select,code) {
  if(!select||!code) return;
  const name=COUNTRY_NAMES[code]||code;
  if(![...select.options].some(option=>option.value===name)) {
    const option=document.createElement('option');
    option.value=name; option.textContent=name; select.append(option);
  }
}
function setRadio(group,value) {
  const radio=[...document.querySelectorAll('input[type="radio"]')].find(item=>item.name===group&&item.value===value);
  if(!radio||radio.checked) return;
  radio.checked=true;
  radio.dispatchEvent(new Event('input',{bubbles:true}));
  radio.dispatchEvent(new Event('change',{bubbles:true}));
}
function setSwitch(label,value) {
  const button=document.querySelector('button[role="switch"][aria-label="'+label+'"]');
  if(button&&String(button.getAttribute('aria-checked'))!==String(Boolean(value))) button.click();
}
function showMessage(panel,message,kind='success') {
  let box=panel.querySelector('[data-afrodar-business-message]');
  if(!box) {
    box=document.createElement('p');
    box.dataset.afrodarBusinessMessage='true';
    box.setAttribute('role','status');
    box.style.cssText='margin-top:12px;padding:11px 13px;border-radius:12px;font-size:13px;font-weight:700;line-height:1.7;';
    panel.append(box);
  }
  box.textContent=message;
  box.style.background=kind==='error'?'#fff1f1':'#ecfdf3';
  box.style.color=kind==='error'?'#991b1b':'#166534';
}
function ensureCityField(target) {
  let input=target.panel.querySelector('[data-afrodar-business-city]');
  if(input) return input;
  const countryLabel=target.fields.country.closest('label');
  if(!countryLabel) return null;
  const label=document.createElement('label');
  label.className='block';
  label.innerHTML='<span class="mb-2 block text-sm font-bold text-slate-700">المدينة</span><input data-afrodar-business-city type="text" maxlength="80" placeholder="أدخل المدينة" class="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-sky-400 focus:bg-white">';
  countryLabel.parentElement.insertBefore(label,countryLabel);
  return label.querySelector('input');
}

function ensureLogoCard(target) {
  let card=target.panel.querySelector('[data-afrodar-store-logo]');
  if(card) return card;
  const descriptionLabel=target.fields.description.closest('label');
  if(!descriptionLabel) return null;
  card=document.createElement('section');
  card.dataset.afrodarStoreLogo='true';
  card.className='mb-4 rounded-2xl bg-white p-4 ring-1 ring-[var(--line)]';
  const heading=document.createElement('h3');
  heading.className='text-center text-base font-black text-slate-900';
  heading.textContent='صورة المتجر / الشعار';
  const row=document.createElement('div');
  row.className='mt-3 flex flex-col items-center gap-3 text-center';
  const previewWrap=document.createElement('div');
  previewWrap.className='grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-[var(--primary)] bg-[var(--primary-soft)] text-4xl shadow-md';
  const placeholder=document.createElement('span');
  placeholder.dataset.logoPlaceholder='true';
  placeholder.textContent='🏪';
  const preview=document.createElement('img');
  preview.dataset.logoPreview='true';
  preview.alt='شعار المتجر';
  preview.className='block h-full w-full rounded-full object-cover object-center';
  preview.hidden=true;
  previewWrap.append(placeholder,preview);
  const controls=document.createElement('div');
  controls.className='flex w-full min-w-0 flex-col items-center';
  const hint=document.createElement('p');
  hint.className='max-w-sm text-xs font-bold leading-6 text-slate-500';
  hint.textContent='اختار صورة من الاستديو لتظهر كشعار لمتجرك. الصيغ JPG وPNG وWEBP، والحد الأقصى 5 ميجابايت.';
  const button=document.createElement('button');
  button.type='button';
  button.dataset.logoPick='true';
  button.className='mt-2 rounded-xl bg-[var(--navy)] px-4 py-2.5 text-sm font-black text-white';
  button.textContent='اختيار صورة من الاستديو';
  const input=document.createElement('input');
  input.type='file';
  input.accept='image/jpeg,image/png,image/webp';
  input.hidden=true;
  input.dataset.logoInput='true';
  const status=document.createElement('p');
  status.dataset.logoStatus='true';
  status.className='mt-2 text-xs font-bold leading-5 text-slate-500';
  controls.append(hint,button,input,status);
  row.append(previewWrap,controls);
  card.append(heading,row);
  target.panel.insertBefore(card,target.panel.firstChild);
  button.addEventListener('click',()=>input.click());
  input.addEventListener('change',()=>{void uploadStoreLogo(target,card,input,button);});
  return card;
}
function renderStoreLogo(target,path) {
  const card=ensureLogoCard(target);
  if(!card) return;
  const preview=card.querySelector('[data-logo-preview]');
  const placeholder=card.querySelector('[data-logo-placeholder]');
  const button=card.querySelector('[data-logo-pick]');
  const status=card.querySelector('[data-logo-status]');
  if(path) {
    preview.src=supabase.storage.from('store-logos').getPublicUrl(path).data.publicUrl;
    preview.hidden=false;
    placeholder.hidden=true;
    button.textContent='تغيير صورة المتجر';
    status.textContent='صورة المتجر محفوظة.';
  } else {
    preview.removeAttribute('src');
    preview.hidden=true;
    placeholder.hidden=false;
    button.textContent='اختيار صورة من الاستديو';
    status.textContent='لم تتم إضافة صورة للمتجر بعد.';
  }
}
async function uploadStoreLogo(target,card,input,button) {
  const file=input.files?.[0];
  if(!file) return;
  const status=card.querySelector('[data-logo-status]');
  const setStatus=(message,isError=false)=>{
    status.textContent=message;
    status.style.color=isError?'#b91c1c':'#475569';
  };
  try {
    if(!activeStore) throw new Error('لم يتم العثور على متجرك في قاعدة البيانات.');
    const session=await afrodarAuth.getSession();
    if(!session||session.user.id!==activeStore.user_id) throw new Error('انتهت الجلسة. سجّل الدخول مرة أخرى.');
    const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
    const extension=extensions[file.type];
    if(!extension) throw new Error('اختار صورة بصيغة JPG أو PNG أو WEBP.');
    if(file.size>5*1024*1024) throw new Error('حجم الصورة أكبر من 5 ميجابايت.');
    button.disabled=true;
    setStatus('جارٍ رفع الصورة...');
    const oldPath=activeStore.logo_path||null;
    const path=session.user.id+'/'+activeStore.id+'/'+crypto.randomUUID()+'.'+extension;
    const {error:uploadError}=await supabase.storage.from('store-logos').upload(path,file,{
      cacheControl:'3600',upsert:false,contentType:file.type
    });
    if(uploadError) throw uploadError;
    const {data,error:updateError}=await supabase.from('business_profiles')
      .update({logo_path:path})
      .eq('id',activeStore.id).eq('user_id',session.user.id)
      .select('id,logo_path').single();
    if(updateError) {
      await supabase.storage.from('store-logos').remove([path]);
      throw updateError;
    }
    activeStore.logo_path=data.logo_path;
    renderStoreLogo(target,data.logo_path);
    setStatus('تم رفع صورة المتجر وحفظها بنجاح.');
    if(oldPath&&oldPath!==path) {
      const {error:removeError}=await supabase.storage.from('store-logos').remove([oldPath]);
      if(removeError) console.warn('[Afrodar] Previous store logo cleanup failed:',removeError);
    }
  } catch(error) {
    setStatus(error?.message||'تعذر رفع صورة المتجر. حاول مرة تانية.',true);
  } finally {
    button.disabled=false;
    input.value='';
  }
}

function applySubscription(target,request,store) {
  const headings=[...target.panel.querySelectorAll('h3')];
  const heading=headings.find(node=>(node.textContent||'').includes('الدفع والاشتراك'));
  const card=heading?.parentElement;
  if(!card) return;
  const values=[...card.querySelectorAll('dd')];
  const labels=[...card.querySelectorAll('dt')];
  if(labels[0]) labels[0].textContent='مستوى المتجر المسجل';
  if(labels[1]) labels[1].textContent='الباقة المطلوبة في آخر طلب';
  if(labels[2]) labels[2].textContent='تاريخ التجديد';
  if(labels[3]) labels[3].textContent='حالة طلب المتجر';
  const level=store.merchant_level==='large'?'التاجر الكبير':store.merchant_level==='small'?'التاجر الصغير':'غير مسجل';
  const planLabels={small_monthly:'شهري — 5 USD',small_yearly:'سنوي — 50 USD',large_monthly:'شهري — 15 USD',large_yearly:'سنوي — 150 USD'};
  if(values[0]) values[0].textContent=level;
  if(values[1]) values[1].textContent=request?.plan_code&&planLabels[request.plan_code]?planLabels[request.plan_code]:'لا يوجد طلب باقة مسجل لهذا المتجر';
  if(values[2]) values[2].textContent='غير متاح — لا يوجد نظام تجديد';
  if(values[3]) {
    const status=request?.status;
    values[3].textContent=status==='approved'?'تمت الموافقة على المتجر':status==='pending'?'طلب المتجر قيد المراجعة':status==='under_review'?'طلب المتجر تحت المراجعة':status==='rejected'?'تم رفض طلب المتجر':'لا توجد حالة طلب مسجلة لهذا المتجر';
    values[3].style.color='#a16207';
  }
  let note=card.querySelector('[data-afrodar-subscription-note]');
  if(!note) {
    note=document.createElement('p');
    note.dataset.afrodarSubscriptionNote='true';
    note.className='mt-2 text-xs font-bold leading-5 text-slate-500';
    heading.insertAdjacentElement('afterend',note);
  }
  note.textContent='المعروض هنا مستوى المتجر وحالة طلبه فقط. لا توجد حالياً عملية دفع أو اشتراك مدفوع أو تاريخ تجديد في النظام.';
}
async function loadBusiness(target) {
  if(!afrodarAuth.isConfigured) throw new Error('إعداد الاتصال بقاعدة البيانات غير مكتمل.');
  const session=await afrodarAuth.getSession();
  if(!session) throw new Error('سجّل الدخول أولاً لعرض بيانات المتجر.');
  const {data:store,error:storeError}=await supabase.from('business_profiles')
    .select('id,user_id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
    .eq('user_id',session.user.id).maybeSingle();
  if(storeError) throw storeError;
  if(!store) {
    activeStore=null;
    showMessage(target.panel,'ما عندك متجر مسجل في قاعدة البيانات حتى الآن. أنشئ متجرك أولاً من شاشة إدارة المتجر.','error');
    return;
  }
  const {data:requests,error:requestError}=await supabase.from('subscription_requests')
    .select('business_id,plan_code,status,created_at')
    .eq('requester_user_id',session.user.id).eq('business_id',store.id)
    .order('created_at',{ascending:false}).limit(1);
  if(requestError) throw requestError;
  activeStore=store;
  lastLoadKey=session.user.id+':'+store.id;
  setReactValue(target.fields.name,store.store_name||'');
  renderStoreLogo(target,store.logo_path||null);
  setReactValue(target.fields.phone,store.contact_phone||'');
  setReactValue(target.fields.description,store.description||'');
  const city=ensureCityField(target);
  if(city) city.value=store.city||'';
  if(session.user.email) {
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.readOnly=true;
    target.fields.email.setAttribute('aria-readonly','true');
    setReactValue(target.fields.email,session.user.email);
  } else {
    target.fields.email.readOnly=true;
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.placeholder='لا يوجد بريد مرتبط بالحساب';
    target.fields.email.value='';
  }
  ensureCountryOption(target.fields.country,store.country_code);
  setReactValue(target.fields.country,COUNTRY_NAMES[store.country_code]||store.country_code);
  setSwitch('إخفاء رقم الهاتف',store.hide_phone);
  setSwitch('إخفاء آخر ظهور',store.hide_last_seen);
  const mapValue=(group,dbValue)=>Object.entries(PRIVACY[group]).find(([,value])=>value===dbValue)?.[0];
  const whoSees=mapValue('whoSees',store.who_sees);
  const whoMessage=mapValue('whoCanMessage',store.who_can_message);
  const whoProducts=mapValue('whoCanSeeProducts',store.who_can_see_products);
  if(whoSees) setRadio('who-sees-store-business',whoSees);
  if(whoMessage) setRadio('who-can-message-business',whoMessage);
  if(whoProducts) setRadio('who-can-see-products-business',whoProducts);
  const privacyHeading=[...target.panel.querySelectorAll('h3')].find(node=>(node.textContent||'').includes('الخصوصية والأمان'));
  if(privacyHeading&&!privacyHeading.parentElement.querySelector('[data-afrodar-privacy-note]')) {
    const note=document.createElement('p');
    note.dataset.afrodarPrivacyNote='true';
    note.className='mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-800';
    note.textContent='تنبيه: الخيارات تُحفظ كتفضيلات حالياً، لكن تطبيقها الكامل على ظهور المتجر والمنتجات والمراسلة لم يكتمل بعد. لا تعتمد عليها كحماية نهائية الآن.';
    privacyHeading.insertAdjacentElement('afterend',note);
  }
  applySubscription(target,requests?.[0]||null,store);
  showMessage(target.panel,'تم تحميل بيانات متجرك وإعدادات الخصوصية من قاعدة البيانات.');
}
async function saveBusiness(target) {
  if(busy) return;
  busy=true;
  const buttons=[...target.panel.querySelectorAll('button')].filter(button=>(button.textContent||'').trim()==='حفظ');
  buttons.forEach(button=>button.disabled=true);
  try {
    if(!activeStore) throw new Error('لم يتم العثور على متجرك في قاعدة البيانات.');
    const session=await afrodarAuth.getSession();
    if(!session||session.user.id!==activeStore.user_id) throw new Error('انتهت الجلسة أو تغيّر الحساب. سجّل الدخول مرة أخرى.');
    const countryCode=COUNTRY_CODES[target.fields.country.value];
    if(!countryCode) throw new Error('اختَر الدولة من القائمة.');
    const city=target.panel.querySelector('[data-afrodar-business-city]')?.value.trim()||null;
    const values={
      store_name:target.fields.name.value.trim(),
      contact_phone:target.fields.phone.value.trim()||null,
      description:target.fields.description.value.trim(),
      country_code:countryCode,
      city,
      hide_phone:document.querySelector('button[role="switch"][aria-label="إخفاء رقم الهاتف"]')?.getAttribute('aria-checked')==='true',
      hide_last_seen:document.querySelector('button[role="switch"][aria-label="إخفاء آخر ظهور"]')?.getAttribute('aria-checked')==='true',
      who_sees:PRIVACY.whoSees[document.querySelector('input[name="who-sees-store-business"]:checked')?.value||'الجميع'],
      who_can_message:PRIVACY.whoCanMessage[document.querySelector('input[name="who-can-message-business"]:checked')?.value||'الجميع'],
      who_can_see_products:PRIVACY.whoCanSeeProducts[document.querySelector('input[name="who-can-see-products-business"]:checked')?.value||'الجميع']
    };
    if(!values.store_name) throw new Error('أدخل اسم المتجر.');
    if(values.store_name.length>120||values.description.length>1000||city?.length>80) throw new Error('تجاوزت الحد المسموح لأحد الحقول.');
    const {data,error}=await supabase.from('business_profiles').update(values)
      .eq('id',activeStore.id).eq('user_id',session.user.id)
      .select('id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .single();
    if(error) throw error;
    activeStore=data;
    showMessage(target.panel,'تم حفظ بيانات المتجر وتفضيلات الخصوصية في قاعدة البيانات. تطبيق قيود الخصوصية على السوق والرسائل لم يكتمل بعد.');
  } catch(error) {
    showMessage(target.panel,error?.message||'تعذر حفظ بيانات المتجر.','error');
  } finally {
    buttons.forEach(button=>button.disabled=false);
    busy=false;
  }
}
function attach() {
  const target=findTarget();
  if(!target||target.panel===activePanel) return;
  activePanel=target.panel;
  ensureCityField(target);
  ensureLogoCard(target);
  target.fields.email.readOnly=true;
  target.panel.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!target.panel.contains(button)) return;
    if((button.textContent||'').trim()!=='حفظ') return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void saveBusiness(target);
  },true);
  void loadBusiness(target).catch(error=>showMessage(target.panel,error?.message||'تعذر تحميل بيانات المتجر.','error'));
}
const observer=new MutationObserver(()=>attach());
observer.observe(document.documentElement,{childList:true,subtree:true});
void attach();
,small_yearly:'اشتراك سنوي · 50
async function loadBusiness(target) {
  if(!afrodarAuth.isConfigured) throw new Error('إعداد الاتصال بقاعدة البيانات غير مكتمل.');
  const session=await afrodarAuth.getSession();
  if(!session) throw new Error('سجّل الدخول أولاً لعرض بيانات المتجر.');
  const [{data:store,error:storeError},{data:requests,error:requestError}]=await Promise.all([
    supabase.from('business_profiles')
      .select('id,user_id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .eq('user_id',session.user.id).maybeSingle(),
    supabase.from('subscription_requests')
      .select('plan_code,status,created_at')
      .eq('requester_user_id',session.user.id)
      .order('created_at',{ascending:false}).limit(1)
  ]);
  if(storeError) throw storeError;
  if(requestError) throw requestError;
  if(!store) {
    activeStore=null;
    showMessage(target.panel,'ما عندك متجر مسجل في قاعدة البيانات حتى الآن. أنشئ متجرك أولاً من شاشة إدارة المتجر.','error');
    return;
  }
  activeStore=store;
  lastLoadKey=session.user.id+':'+store.id;
  setReactValue(target.fields.name,store.store_name||'');
  renderStoreLogo(target,store.logo_path||null);
  setReactValue(target.fields.phone,store.contact_phone||'');
  setReactValue(target.fields.description,store.description||'');
  const city=ensureCityField(target);
  if(city) city.value=store.city||'';
  if(session.user.email) {
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.readOnly=true;
    target.fields.email.setAttribute('aria-readonly','true');
    setReactValue(target.fields.email,session.user.email);
  } else {
    target.fields.email.readOnly=true;
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.placeholder='لا يوجد بريد مرتبط بالحساب';
    target.fields.email.value='';
  }
  ensureCountryOption(target.fields.country,store.country_code);
  setReactValue(target.fields.country,COUNTRY_NAMES[store.country_code]||store.country_code);
  setSwitch('إخفاء رقم الهاتف',store.hide_phone);
  setSwitch('إخفاء آخر ظهور',store.hide_last_seen);
  const mapValue=(group,dbValue)=>Object.entries(PRIVACY[group]).find(([,value])=>value===dbValue)?.[0];
  const whoSees=mapValue('whoSees',store.who_sees);
  const whoMessage=mapValue('whoCanMessage',store.who_can_message);
  const whoProducts=mapValue('whoCanSeeProducts',store.who_can_see_products);
  if(whoSees) setRadio('who-sees-store-business',whoSees);
  if(whoMessage) setRadio('who-can-message-business',whoMessage);
  if(whoProducts) setRadio('who-can-see-products-business',whoProducts);
  const privacyHeading=[...target.panel.querySelectorAll('h3')].find(node=>(node.textContent||'').includes('الخصوصية والأمان'));
  if(privacyHeading&&!privacyHeading.parentElement.querySelector('[data-afrodar-privacy-note]')) {
    const note=document.createElement('p');
    note.dataset.afrodarPrivacyNote='true';
    note.className='mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-800';
    note.textContent='تنبيه: الخيارات تُحفظ كتفضيلات حالياً، لكن تطبيقها الكامل على ظهور المتجر والمنتجات والمراسلة لم يكتمل بعد. لا تعتمد عليها كحماية نهائية الآن.';
    privacyHeading.insertAdjacentElement('afterend',note);
  }
  applySubscription(target,requests?.[0]||null,store);
  showMessage(target.panel,'تم تحميل بيانات متجرك وإعدادات الخصوصية من قاعدة البيانات.');
}
async function saveBusiness(target) {
  if(busy) return;
  busy=true;
  const buttons=[...target.panel.querySelectorAll('button')].filter(button=>(button.textContent||'').trim()==='حفظ');
  buttons.forEach(button=>button.disabled=true);
  try {
    if(!activeStore) throw new Error('لم يتم العثور على متجرك في قاعدة البيانات.');
    const session=await afrodarAuth.getSession();
    if(!session||session.user.id!==activeStore.user_id) throw new Error('انتهت الجلسة أو تغيّر الحساب. سجّل الدخول مرة أخرى.');
    const countryCode=COUNTRY_CODES[target.fields.country.value];
    if(!countryCode) throw new Error('اختَر الدولة من القائمة.');
    const city=target.panel.querySelector('[data-afrodar-business-city]')?.value.trim()||null;
    const values={
      store_name:target.fields.name.value.trim(),
      contact_phone:target.fields.phone.value.trim()||null,
      description:target.fields.description.value.trim(),
      country_code:countryCode,
      city,
      hide_phone:document.querySelector('button[role="switch"][aria-label="إخفاء رقم الهاتف"]')?.getAttribute('aria-checked')==='true',
      hide_last_seen:document.querySelector('button[role="switch"][aria-label="إخفاء آخر ظهور"]')?.getAttribute('aria-checked')==='true',
      who_sees:PRIVACY.whoSees[document.querySelector('input[name="who-sees-store-business"]:checked')?.value||'الجميع'],
      who_can_message:PRIVACY.whoCanMessage[document.querySelector('input[name="who-can-message-business"]:checked')?.value||'الجميع'],
      who_can_see_products:PRIVACY.whoCanSeeProducts[document.querySelector('input[name="who-can-see-products-business"]:checked')?.value||'الجميع']
    };
    if(!values.store_name) throw new Error('أدخل اسم المتجر.');
    if(values.store_name.length>120||values.description.length>1000||city?.length>80) throw new Error('تجاوزت الحد المسموح لأحد الحقول.');
    const {data,error}=await supabase.from('business_profiles').update(values)
      .eq('id',activeStore.id).eq('user_id',session.user.id)
      .select('id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .single();
    if(error) throw error;
    activeStore=data;
    showMessage(target.panel,'تم حفظ بيانات المتجر وتفضيلات الخصوصية في قاعدة البيانات. تطبيق قيود الخصوصية على السوق والرسائل لم يكتمل بعد.');
  } catch(error) {
    showMessage(target.panel,error?.message||'تعذر حفظ بيانات المتجر.','error');
  } finally {
    buttons.forEach(button=>button.disabled=false);
    busy=false;
  }
}
function attach() {
  const target=findTarget();
  if(!target||target.panel===activePanel) return;
  activePanel=target.panel;
  ensureCityField(target);
  ensureLogoCard(target);
  target.fields.email.readOnly=true;
  target.panel.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!target.panel.contains(button)) return;
    if((button.textContent||'').trim()!=='حفظ') return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void saveBusiness(target);
  },true);
  void loadBusiness(target).catch(error=>showMessage(target.panel,error?.message||'تعذر تحميل بيانات المتجر.','error'));
}
const observer=new MutationObserver(()=>attach());
observer.observe(document.documentElement,{childList:true,subtree:true});
void attach();
,large_monthly:'اشتراك شهري · 15
async function loadBusiness(target) {
  if(!afrodarAuth.isConfigured) throw new Error('إعداد الاتصال بقاعدة البيانات غير مكتمل.');
  const session=await afrodarAuth.getSession();
  if(!session) throw new Error('سجّل الدخول أولاً لعرض بيانات المتجر.');
  const [{data:store,error:storeError},{data:requests,error:requestError}]=await Promise.all([
    supabase.from('business_profiles')
      .select('id,user_id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .eq('user_id',session.user.id).maybeSingle(),
    supabase.from('subscription_requests')
      .select('plan_code,status,created_at')
      .eq('requester_user_id',session.user.id)
      .order('created_at',{ascending:false}).limit(1)
  ]);
  if(storeError) throw storeError;
  if(requestError) throw requestError;
  if(!store) {
    activeStore=null;
    showMessage(target.panel,'ما عندك متجر مسجل في قاعدة البيانات حتى الآن. أنشئ متجرك أولاً من شاشة إدارة المتجر.','error');
    return;
  }
  activeStore=store;
  lastLoadKey=session.user.id+':'+store.id;
  setReactValue(target.fields.name,store.store_name||'');
  renderStoreLogo(target,store.logo_path||null);
  setReactValue(target.fields.phone,store.contact_phone||'');
  setReactValue(target.fields.description,store.description||'');
  const city=ensureCityField(target);
  if(city) city.value=store.city||'';
  if(session.user.email) {
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.readOnly=true;
    target.fields.email.setAttribute('aria-readonly','true');
    setReactValue(target.fields.email,session.user.email);
  } else {
    target.fields.email.readOnly=true;
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.placeholder='لا يوجد بريد مرتبط بالحساب';
    target.fields.email.value='';
  }
  ensureCountryOption(target.fields.country,store.country_code);
  setReactValue(target.fields.country,COUNTRY_NAMES[store.country_code]||store.country_code);
  setSwitch('إخفاء رقم الهاتف',store.hide_phone);
  setSwitch('إخفاء آخر ظهور',store.hide_last_seen);
  const mapValue=(group,dbValue)=>Object.entries(PRIVACY[group]).find(([,value])=>value===dbValue)?.[0];
  const whoSees=mapValue('whoSees',store.who_sees);
  const whoMessage=mapValue('whoCanMessage',store.who_can_message);
  const whoProducts=mapValue('whoCanSeeProducts',store.who_can_see_products);
  if(whoSees) setRadio('who-sees-store-business',whoSees);
  if(whoMessage) setRadio('who-can-message-business',whoMessage);
  if(whoProducts) setRadio('who-can-see-products-business',whoProducts);
  const privacyHeading=[...target.panel.querySelectorAll('h3')].find(node=>(node.textContent||'').includes('الخصوصية والأمان'));
  if(privacyHeading&&!privacyHeading.parentElement.querySelector('[data-afrodar-privacy-note]')) {
    const note=document.createElement('p');
    note.dataset.afrodarPrivacyNote='true';
    note.className='mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-800';
    note.textContent='تنبيه: الخيارات تُحفظ كتفضيلات حالياً، لكن تطبيقها الكامل على ظهور المتجر والمنتجات والمراسلة لم يكتمل بعد. لا تعتمد عليها كحماية نهائية الآن.';
    privacyHeading.insertAdjacentElement('afterend',note);
  }
  applySubscription(target,requests?.[0]||null,store);
  showMessage(target.panel,'تم تحميل بيانات متجرك وإعدادات الخصوصية من قاعدة البيانات.');
}
async function saveBusiness(target) {
  if(busy) return;
  busy=true;
  const buttons=[...target.panel.querySelectorAll('button')].filter(button=>(button.textContent||'').trim()==='حفظ');
  buttons.forEach(button=>button.disabled=true);
  try {
    if(!activeStore) throw new Error('لم يتم العثور على متجرك في قاعدة البيانات.');
    const session=await afrodarAuth.getSession();
    if(!session||session.user.id!==activeStore.user_id) throw new Error('انتهت الجلسة أو تغيّر الحساب. سجّل الدخول مرة أخرى.');
    const countryCode=COUNTRY_CODES[target.fields.country.value];
    if(!countryCode) throw new Error('اختَر الدولة من القائمة.');
    const city=target.panel.querySelector('[data-afrodar-business-city]')?.value.trim()||null;
    const values={
      store_name:target.fields.name.value.trim(),
      contact_phone:target.fields.phone.value.trim()||null,
      description:target.fields.description.value.trim(),
      country_code:countryCode,
      city,
      hide_phone:document.querySelector('button[role="switch"][aria-label="إخفاء رقم الهاتف"]')?.getAttribute('aria-checked')==='true',
      hide_last_seen:document.querySelector('button[role="switch"][aria-label="إخفاء آخر ظهور"]')?.getAttribute('aria-checked')==='true',
      who_sees:PRIVACY.whoSees[document.querySelector('input[name="who-sees-store-business"]:checked')?.value||'الجميع'],
      who_can_message:PRIVACY.whoCanMessage[document.querySelector('input[name="who-can-message-business"]:checked')?.value||'الجميع'],
      who_can_see_products:PRIVACY.whoCanSeeProducts[document.querySelector('input[name="who-can-see-products-business"]:checked')?.value||'الجميع']
    };
    if(!values.store_name) throw new Error('أدخل اسم المتجر.');
    if(values.store_name.length>120||values.description.length>1000||city?.length>80) throw new Error('تجاوزت الحد المسموح لأحد الحقول.');
    const {data,error}=await supabase.from('business_profiles').update(values)
      .eq('id',activeStore.id).eq('user_id',session.user.id)
      .select('id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .single();
    if(error) throw error;
    activeStore=data;
    showMessage(target.panel,'تم حفظ بيانات المتجر وتفضيلات الخصوصية في قاعدة البيانات. تطبيق قيود الخصوصية على السوق والرسائل لم يكتمل بعد.');
  } catch(error) {
    showMessage(target.panel,error?.message||'تعذر حفظ بيانات المتجر.','error');
  } finally {
    buttons.forEach(button=>button.disabled=false);
    busy=false;
  }
}
function attach() {
  const target=findTarget();
  if(!target||target.panel===activePanel) return;
  activePanel=target.panel;
  ensureCityField(target);
  ensureLogoCard(target);
  target.fields.email.readOnly=true;
  target.panel.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!target.panel.contains(button)) return;
    if((button.textContent||'').trim()!=='حفظ') return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void saveBusiness(target);
  },true);
  void loadBusiness(target).catch(error=>showMessage(target.panel,error?.message||'تعذر تحميل بيانات المتجر.','error'));
}
const observer=new MutationObserver(()=>attach());
observer.observe(document.documentElement,{childList:true,subtree:true});
void attach();
,large_yearly:'اشتراك سنوي · 150
async function loadBusiness(target) {
  if(!afrodarAuth.isConfigured) throw new Error('إعداد الاتصال بقاعدة البيانات غير مكتمل.');
  const session=await afrodarAuth.getSession();
  if(!session) throw new Error('سجّل الدخول أولاً لعرض بيانات المتجر.');
  const [{data:store,error:storeError},{data:requests,error:requestError}]=await Promise.all([
    supabase.from('business_profiles')
      .select('id,user_id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .eq('user_id',session.user.id).maybeSingle(),
    supabase.from('subscription_requests')
      .select('plan_code,status,created_at')
      .eq('requester_user_id',session.user.id)
      .order('created_at',{ascending:false}).limit(1)
  ]);
  if(storeError) throw storeError;
  if(requestError) throw requestError;
  if(!store) {
    activeStore=null;
    showMessage(target.panel,'ما عندك متجر مسجل في قاعدة البيانات حتى الآن. أنشئ متجرك أولاً من شاشة إدارة المتجر.','error');
    return;
  }
  activeStore=store;
  lastLoadKey=session.user.id+':'+store.id;
  setReactValue(target.fields.name,store.store_name||'');
  renderStoreLogo(target,store.logo_path||null);
  setReactValue(target.fields.phone,store.contact_phone||'');
  setReactValue(target.fields.description,store.description||'');
  const city=ensureCityField(target);
  if(city) city.value=store.city||'';
  if(session.user.email) {
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.readOnly=true;
    target.fields.email.setAttribute('aria-readonly','true');
    setReactValue(target.fields.email,session.user.email);
  } else {
    target.fields.email.readOnly=true;
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.placeholder='لا يوجد بريد مرتبط بالحساب';
    target.fields.email.value='';
  }
  ensureCountryOption(target.fields.country,store.country_code);
  setReactValue(target.fields.country,COUNTRY_NAMES[store.country_code]||store.country_code);
  setSwitch('إخفاء رقم الهاتف',store.hide_phone);
  setSwitch('إخفاء آخر ظهور',store.hide_last_seen);
  const mapValue=(group,dbValue)=>Object.entries(PRIVACY[group]).find(([,value])=>value===dbValue)?.[0];
  const whoSees=mapValue('whoSees',store.who_sees);
  const whoMessage=mapValue('whoCanMessage',store.who_can_message);
  const whoProducts=mapValue('whoCanSeeProducts',store.who_can_see_products);
  if(whoSees) setRadio('who-sees-store-business',whoSees);
  if(whoMessage) setRadio('who-can-message-business',whoMessage);
  if(whoProducts) setRadio('who-can-see-products-business',whoProducts);
  const privacyHeading=[...target.panel.querySelectorAll('h3')].find(node=>(node.textContent||'').includes('الخصوصية والأمان'));
  if(privacyHeading&&!privacyHeading.parentElement.querySelector('[data-afrodar-privacy-note]')) {
    const note=document.createElement('p');
    note.dataset.afrodarPrivacyNote='true';
    note.className='mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-800';
    note.textContent='تنبيه: الخيارات تُحفظ كتفضيلات حالياً، لكن تطبيقها الكامل على ظهور المتجر والمنتجات والمراسلة لم يكتمل بعد. لا تعتمد عليها كحماية نهائية الآن.';
    privacyHeading.insertAdjacentElement('afterend',note);
  }
  applySubscription(target,requests?.[0]||null,store);
  showMessage(target.panel,'تم تحميل بيانات متجرك وإعدادات الخصوصية من قاعدة البيانات.');
}
async function saveBusiness(target) {
  if(busy) return;
  busy=true;
  const buttons=[...target.panel.querySelectorAll('button')].filter(button=>(button.textContent||'').trim()==='حفظ');
  buttons.forEach(button=>button.disabled=true);
  try {
    if(!activeStore) throw new Error('لم يتم العثور على متجرك في قاعدة البيانات.');
    const session=await afrodarAuth.getSession();
    if(!session||session.user.id!==activeStore.user_id) throw new Error('انتهت الجلسة أو تغيّر الحساب. سجّل الدخول مرة أخرى.');
    const countryCode=COUNTRY_CODES[target.fields.country.value];
    if(!countryCode) throw new Error('اختَر الدولة من القائمة.');
    const city=target.panel.querySelector('[data-afrodar-business-city]')?.value.trim()||null;
    const values={
      store_name:target.fields.name.value.trim(),
      contact_phone:target.fields.phone.value.trim()||null,
      description:target.fields.description.value.trim(),
      country_code:countryCode,
      city,
      hide_phone:document.querySelector('button[role="switch"][aria-label="إخفاء رقم الهاتف"]')?.getAttribute('aria-checked')==='true',
      hide_last_seen:document.querySelector('button[role="switch"][aria-label="إخفاء آخر ظهور"]')?.getAttribute('aria-checked')==='true',
      who_sees:PRIVACY.whoSees[document.querySelector('input[name="who-sees-store-business"]:checked')?.value||'الجميع'],
      who_can_message:PRIVACY.whoCanMessage[document.querySelector('input[name="who-can-message-business"]:checked')?.value||'الجميع'],
      who_can_see_products:PRIVACY.whoCanSeeProducts[document.querySelector('input[name="who-can-see-products-business"]:checked')?.value||'الجميع']
    };
    if(!values.store_name) throw new Error('أدخل اسم المتجر.');
    if(values.store_name.length>120||values.description.length>1000||city?.length>80) throw new Error('تجاوزت الحد المسموح لأحد الحقول.');
    const {data,error}=await supabase.from('business_profiles').update(values)
      .eq('id',activeStore.id).eq('user_id',session.user.id)
      .select('id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .single();
    if(error) throw error;
    activeStore=data;
    showMessage(target.panel,'تم حفظ بيانات المتجر وتفضيلات الخصوصية في قاعدة البيانات. تطبيق قيود الخصوصية على السوق والرسائل لم يكتمل بعد.');
  } catch(error) {
    showMessage(target.panel,error?.message||'تعذر حفظ بيانات المتجر.','error');
  } finally {
    buttons.forEach(button=>button.disabled=false);
    busy=false;
  }
}
function attach() {
  const target=findTarget();
  if(!target||target.panel===activePanel) return;
  activePanel=target.panel;
  ensureCityField(target);
  ensureLogoCard(target);
  target.fields.email.readOnly=true;
  target.panel.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!target.panel.contains(button)) return;
    if((button.textContent||'').trim()!=='حفظ') return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void saveBusiness(target);
  },true);
  void loadBusiness(target).catch(error=>showMessage(target.panel,error?.message||'تعذر تحميل بيانات المتجر.','error'));
}
const observer=new MutationObserver(()=>attach());
observer.observe(document.documentElement,{childList:true,subtree:true});
void attach();
};
  if(values[0]) values[0].textContent=level;
  if(values[1]) values[1].textContent=request?.plan_code&&planLabels[request.plan_code]
    ?planLabels[request.plan_code]+' (الباقة المطلوبة في الطلب)':'لا يوجد طلب باقة مسجل لهذا المتجر';
  if(values[2]) values[2].textContent='غير متاح — لم يُفعّل نظام التجديد';
  if(values[3]) {
    const status=request?.status;
    values[3].textContent=status==='approved'?'تمت الموافقة على المتجر':
      status==='pending'?'طلب المتجر قيد المراجعة':
      status==='under_review'?'طلب المتجر تحت المراجعة':
      status==='rejected'?'تم رفض طلب المتجر':
      'لا توجد حالة طلب مسجلة لهذا المتجر';
    values[3].style.color='#a16207';
  }
  let note=card.querySelector('[data-afrodar-subscription-note]');
  if(!note) {
    note=document.createElement('p');
    note.dataset.afrodarSubscriptionNote='true';
    note.className='mt-2 text-xs font-bold leading-5 text-slate-500';
    heading.insertAdjacentElement('afterend',note);
  }
  note.textContent='المعروض هنا مستوى المتجر وحالة طلبه فقط. لا توجد حالياً عملية دفع أو اشتراك مدفوع أو تاريخ تجديد في النظام.';
}
async function loadBusiness(target) {
  if(!afrodarAuth.isConfigured) throw new Error('إعداد الاتصال بقاعدة البيانات غير مكتمل.');
  const session=await afrodarAuth.getSession();
  if(!session) throw new Error('سجّل الدخول أولاً لعرض بيانات المتجر.');
  const [{data:store,error:storeError},{data:requests,error:requestError}]=await Promise.all([
    supabase.from('business_profiles')
      .select('id,user_id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .eq('user_id',session.user.id).maybeSingle(),
    supabase.from('subscription_requests')
      .select('plan_code,status,created_at')
      .eq('requester_user_id',session.user.id)
      .order('created_at',{ascending:false}).limit(1)
  ]);
  if(storeError) throw storeError;
  if(requestError) throw requestError;
  if(!store) {
    activeStore=null;
    showMessage(target.panel,'ما عندك متجر مسجل في قاعدة البيانات حتى الآن. أنشئ متجرك أولاً من شاشة إدارة المتجر.','error');
    return;
  }
  activeStore=store;
  lastLoadKey=session.user.id+':'+store.id;
  setReactValue(target.fields.name,store.store_name||'');
  renderStoreLogo(target,store.logo_path||null);
  setReactValue(target.fields.phone,store.contact_phone||'');
  setReactValue(target.fields.description,store.description||'');
  const city=ensureCityField(target);
  if(city) city.value=store.city||'';
  if(session.user.email) {
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.readOnly=true;
    target.fields.email.setAttribute('aria-readonly','true');
    setReactValue(target.fields.email,session.user.email);
  } else {
    target.fields.email.readOnly=true;
    const emailLabel=target.fields.email.closest('label')?.querySelector('span');
    if(emailLabel) emailLabel.textContent='بريد الحساب المرتبط';
    target.fields.email.placeholder='لا يوجد بريد مرتبط بالحساب';
    target.fields.email.value='';
  }
  ensureCountryOption(target.fields.country,store.country_code);
  setReactValue(target.fields.country,COUNTRY_NAMES[store.country_code]||store.country_code);
  setSwitch('إخفاء رقم الهاتف',store.hide_phone);
  setSwitch('إخفاء آخر ظهور',store.hide_last_seen);
  const mapValue=(group,dbValue)=>Object.entries(PRIVACY[group]).find(([,value])=>value===dbValue)?.[0];
  const whoSees=mapValue('whoSees',store.who_sees);
  const whoMessage=mapValue('whoCanMessage',store.who_can_message);
  const whoProducts=mapValue('whoCanSeeProducts',store.who_can_see_products);
  if(whoSees) setRadio('who-sees-store-business',whoSees);
  if(whoMessage) setRadio('who-can-message-business',whoMessage);
  if(whoProducts) setRadio('who-can-see-products-business',whoProducts);
  const privacyHeading=[...target.panel.querySelectorAll('h3')].find(node=>(node.textContent||'').includes('الخصوصية والأمان'));
  if(privacyHeading&&!privacyHeading.parentElement.querySelector('[data-afrodar-privacy-note]')) {
    const note=document.createElement('p');
    note.dataset.afrodarPrivacyNote='true';
    note.className='mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-800';
    note.textContent='تنبيه: الخيارات تُحفظ كتفضيلات حالياً، لكن تطبيقها الكامل على ظهور المتجر والمنتجات والمراسلة لم يكتمل بعد. لا تعتمد عليها كحماية نهائية الآن.';
    privacyHeading.insertAdjacentElement('afterend',note);
  }
  applySubscription(target,requests?.[0]||null,store);
  showMessage(target.panel,'تم تحميل بيانات متجرك وإعدادات الخصوصية من قاعدة البيانات.');
}
async function saveBusiness(target) {
  if(busy) return;
  busy=true;
  const buttons=[...target.panel.querySelectorAll('button')].filter(button=>(button.textContent||'').trim()==='حفظ');
  buttons.forEach(button=>button.disabled=true);
  try {
    if(!activeStore) throw new Error('لم يتم العثور على متجرك في قاعدة البيانات.');
    const session=await afrodarAuth.getSession();
    if(!session||session.user.id!==activeStore.user_id) throw new Error('انتهت الجلسة أو تغيّر الحساب. سجّل الدخول مرة أخرى.');
    const countryCode=COUNTRY_CODES[target.fields.country.value];
    if(!countryCode) throw new Error('اختَر الدولة من القائمة.');
    const city=target.panel.querySelector('[data-afrodar-business-city]')?.value.trim()||null;
    const values={
      store_name:target.fields.name.value.trim(),
      contact_phone:target.fields.phone.value.trim()||null,
      description:target.fields.description.value.trim(),
      country_code:countryCode,
      city,
      hide_phone:document.querySelector('button[role="switch"][aria-label="إخفاء رقم الهاتف"]')?.getAttribute('aria-checked')==='true',
      hide_last_seen:document.querySelector('button[role="switch"][aria-label="إخفاء آخر ظهور"]')?.getAttribute('aria-checked')==='true',
      who_sees:PRIVACY.whoSees[document.querySelector('input[name="who-sees-store-business"]:checked')?.value||'الجميع'],
      who_can_message:PRIVACY.whoCanMessage[document.querySelector('input[name="who-can-message-business"]:checked')?.value||'الجميع'],
      who_can_see_products:PRIVACY.whoCanSeeProducts[document.querySelector('input[name="who-can-see-products-business"]:checked')?.value||'الجميع']
    };
    if(!values.store_name) throw new Error('أدخل اسم المتجر.');
    if(values.store_name.length>120||values.description.length>1000||city?.length>80) throw new Error('تجاوزت الحد المسموح لأحد الحقول.');
    const {data,error}=await supabase.from('business_profiles').update(values)
      .eq('id',activeStore.id).eq('user_id',session.user.id)
      .select('id,store_name,description,country_code,city,contact_phone,merchant_level,publication_status,hide_phone,who_sees,hide_last_seen,who_can_message,who_can_see_products,logo_path')
      .single();
    if(error) throw error;
    activeStore=data;
    showMessage(target.panel,'تم حفظ بيانات المتجر وتفضيلات الخصوصية في قاعدة البيانات. تطبيق قيود الخصوصية على السوق والرسائل لم يكتمل بعد.');
  } catch(error) {
    showMessage(target.panel,error?.message||'تعذر حفظ بيانات المتجر.','error');
  } finally {
    buttons.forEach(button=>button.disabled=false);
    busy=false;
  }
}
function attach() {
  const target=findTarget();
  if(!target||target.panel===activePanel) return;
  activePanel=target.panel;
  ensureCityField(target);
  ensureLogoCard(target);
  target.fields.email.readOnly=true;
  target.panel.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!target.panel.contains(button)) return;
    if((button.textContent||'').trim()!=='حفظ') return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void saveBusiness(target);
  },true);
  void loadBusiness(target).catch(error=>showMessage(target.panel,error?.message||'تعذر تحميل بيانات المتجر.','error'));
}
const observer=new MutationObserver(()=>attach());
observer.observe(document.documentElement,{childList:true,subtree:true});
void attach();
