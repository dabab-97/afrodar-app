// Work settings UI hardening: enforce a true circular logo frame and remove inactive billing UI.
import { supabase, afrodarAuth } from './data/supabase-client.js?v=20261226-presence-privacy1';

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
  email:['بريد العمل','بريد الحساب المرتبط','Business email','Linked account email','Email'],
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
let blockBusy=false;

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
  if(!panel||!['الخصوصية والأمان','Privacy & security'].some(label=>(panel.innerText||'').includes(label))) return null;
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
function findSwitch(label,englishLabel) {
  return [...document.querySelectorAll('button[role="switch"]')]
    .find(button=>[label,englishLabel].includes(button.getAttribute('aria-label')));
}
function setSwitch(label,value,englishLabel) {
  const button=findSwitch(label,englishLabel);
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
  previewWrap.className='shrink-0 overflow-hidden rounded-full border-4 border-[var(--primary)] bg-[var(--primary-soft)] text-4xl shadow-md';
  previewWrap.style.cssText='position:relative;display:block;width:112px;height:112px;min-width:112px;max-width:112px;min-height:112px;max-height:112px;aspect-ratio:1/1;flex:0 0 112px;overflow:hidden;border-radius:50%;';
  const placeholder=document.createElement('span');
  placeholder.dataset.logoPlaceholder='true';
  placeholder.style.cssText='position:absolute;inset:0;display:grid;place-items:center;border-radius:50%;';
  placeholder.textContent='🏪';
  const preview=document.createElement('img');
  preview.dataset.logoPreview='true';
  preview.alt='شعار المتجر';
  preview.className='object-cover object-center';
  preview.style.cssText='position:absolute;inset:0;display:block;width:100%;height:100%;min-width:100%;max-width:100%;min-height:100%;max-height:100%;aspect-ratio:1/1;object-fit:cover;object-position:center;border-radius:50%;';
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

function removeSubscriptionSection(target) {
  target.panel.querySelectorAll('[aria-label="الدفع والاشتراك"]').forEach(node=>node.remove());
  [...target.panel.querySelectorAll('h3')]
    .filter(node=>(node.textContent||'').trim()==='الدفع والاشتراك')
    .forEach(heading=>(heading.closest('section')||heading.parentElement)?.remove());
}


function blockMessage(panel,message,isError=false) {
  const box=panel.querySelector('[data-afrodar-block-message]');
  if(!box) return;
  box.textContent=message;
  box.style.color=isError?'#b91c1c':'#166534';
}
function renderBlockRows(panel,rows) {
  const list=panel.querySelector('[data-afrodar-blocked-list]');
  list.replaceChildren();
  if(!rows?.length) {
    const empty=document.createElement('p');
    empty.className='mt-3 text-sm font-bold text-slate-500';
    empty.textContent='لا توجد حسابات محظورة.';
    list.append(empty);
    return;
  }
  rows.forEach(row=>{
    const item=document.createElement('div');
    item.className='flex items-center justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200';
    const details=document.createElement('div');
    details.className='min-w-0';
    const name=document.createElement('p');
    name.className='truncate text-sm font-black text-slate-800';
    name.textContent=row.display_name||'مستخدم أفرو دار';
    const phone=document.createElement('p');
    phone.className='mt-1 text-xs font-bold text-slate-500';
    phone.textContent=row.masked_phone||'رقم غير متاح';
    details.append(name,phone);
    const button=document.createElement('button');
    button.type='button';
    button.className='shrink-0 rounded-full px-3 py-2 text-xs font-black text-red-700 ring-1 ring-red-200';
    button.textContent='إلغاء الحظر';
    button.addEventListener('click',()=>unblockAccount(panel,row.target_user_id));
    item.append(details,button);
    list.append(item);
  });
}
async function loadBlockedAccounts(panel) {
  const {data,error}=await supabase.rpc('list_blocked_users_for_current_user');
  if(error) throw error;
  renderBlockRows(panel,data||[]);
}
async function searchBlockAccounts(panel) {
  if(blockBusy) return;
  const input=panel.querySelector('[data-afrodar-block-search]');
  const query=input.value.trim();
  if(query.length<3) {
    blockMessage(panel,'اكتب 3 أحرف على الأقل للاسم، أو رقم الهاتف كاملاً.',true);
    return;
  }
  blockBusy=true;
  const button=panel.querySelector('[data-afrodar-block-search-button]');
  button.disabled=true;
  blockMessage(panel,'جارٍ البحث...');
  const results=panel.querySelector('[data-afrodar-block-results]');
  results.replaceChildren();
  try {
    const {data,error}=await supabase.rpc('search_accounts_for_block',{p_query:query});
    if(error) throw error;
    if(!data?.length) {
      blockMessage(panel,'ما لقينا حساب مطابق. راجع الاسم أو رقم الهاتف.');
      return;
    }
    data.forEach(account=>{
      const item=document.createElement('div');
      item.className='flex items-center justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200';
      const details=document.createElement('div');
      details.className='min-w-0';
      const name=document.createElement('p');
      name.className='truncate text-sm font-black text-slate-800';
      name.textContent=account.display_name||'مستخدم أفرو دار';
      const phone=document.createElement('p');
      phone.className='mt-1 text-xs font-bold text-slate-500';
      phone.textContent=account.masked_phone||'رقم غير متاح';
      details.append(name,phone);
      const action=document.createElement('button');
      action.type='button';
      action.className='shrink-0 rounded-full bg-[var(--navy)] px-3 py-2 text-xs font-black text-white';
      action.textContent='حظر';
      action.addEventListener('click',async()=>{
        if(!window.confirm('متأكد داير تحظر '+(account.display_name||'الحساب ده')+'؟')) return;
        action.disabled=true;
        try {
          const {error:blockError}=await supabase.rpc('block_user_for_current_user',{p_target_user_id:account.target_user_id});
          if(blockError) throw blockError;
          blockMessage(panel,'تم حظر الحساب بنجاح.');
          results.replaceChildren();
          await loadBlockedAccounts(panel);
        } catch(error) {
          blockMessage(panel,error?.message||'تعذر حظر الحساب.',true);
          action.disabled=false;
        }
      });
      item.append(details,action);
      results.append(item);
    });
    blockMessage(panel,'ظهرت '+data.length+' نتيجة. رقم الهاتف معروض بصورة مخفية للتأكد من الحساب.');
  } catch(error) {
    blockMessage(panel,error?.message||'تعذر البحث عن الحسابات.',true);
  } finally {
    blockBusy=false;
    button.disabled=false;
  }
}
async function unblockAccount(panel,targetUserId) {
  if(blockBusy) return;
  if(!window.confirm('إلغاء حظر الحساب ده؟')) return;
  blockBusy=true;
  try {
    const {error}=await supabase.rpc('unblock_user_for_current_user',{p_target_user_id:targetUserId});
    if(error) throw error;
    blockMessage(panel,'تم إلغاء الحظر.');
    await loadBlockedAccounts(panel);
  } catch(error) {
    blockMessage(panel,error?.message||'تعذر إلغاء الحظر.',true);
  } finally {
    blockBusy=false;
  }
}
function ensureBlockPanel(target) {
  const existing=target.panel.querySelector('[data-afrodar-block-panel]');
  if(existing) return existing;
  const heading=[...target.panel.querySelectorAll('h4')].find(node=>['حظر','Block'].includes((node.textContent||'').trim()));
  const oldCard=heading?.parentElement;
  const panel=document.createElement('section');
  panel.dataset.afrodarBlockPanel='true';
  panel.className='mt-5 border-t border-[var(--line)] pt-4';
  const title=document.createElement('h4');
  title.className='text-base font-black text-slate-900';
  title.textContent='حظر الحسابات';
  const hint=document.createElement('p');
  hint.className='mt-2 text-xs font-bold leading-6 text-slate-500';
  hint.textContent='ابحث باسم الشخص أو رقم هاتفه. البحث بالاسم يحتاج 3 أحرف على الأقل، والبحث بالهاتف يحتاج الرقم كاملاً. لن يظهر رقم الهاتف كاملاً.';
  const row=document.createElement('div');
  row.className='mt-3 flex items-center gap-2';
  const input=document.createElement('input');
  input.type='search';
  input.autocomplete='off';
  input.placeholder='اسم الشخص أو رقم الهاتف';
  input.setAttribute('aria-label','البحث عن حساب للحظر بالاسم أو رقم الهاتف');
  input.dataset.afrodarBlockSearch='true';
  input.className='min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-sky-400';
  const button=document.createElement('button');
  button.type='button';
  button.dataset.afrodarBlockSearchButton='true';
  button.className='shrink-0 rounded-xl bg-[var(--navy)] px-4 py-3 text-sm font-black text-white';
  button.textContent='بحث';
  row.append(input,button);
  const message=document.createElement('p');
  message.dataset.afrodarBlockMessage='true';
  message.className='mt-3 text-xs font-bold leading-6';
  message.setAttribute('role','status');
  const results=document.createElement('div');
  results.dataset.afrodarBlockResults='true';
  results.className='mt-3 space-y-2';
  const listTitle=document.createElement('h5');
  listTitle.className='mt-5 text-sm font-black text-slate-800';
  listTitle.textContent='قائمة المحظورين';
  const list=document.createElement('div');
  list.dataset.afrodarBlockedList='true';
  list.className='mt-3 space-y-2';
  panel.append(title,hint,row,message,results,listTitle,list);
  if(oldCard) oldCard.replaceWith(panel);
  else {
    const privacy=[...target.panel.querySelectorAll('h3')].find(node=>(node.textContent||'').includes('الخصوصية والأمان'));
    (privacy?.parentElement||target.panel).append(panel);
  }
  button.addEventListener('click',()=>void searchBlockAccounts(panel));
  input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();void searchBlockAccounts(panel);}});
  void loadBlockedAccounts(panel).catch(error=>blockMessage(panel,error?.message||'تعذر تحميل قائمة الحظر.',true));
  return panel;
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
  const {data:profilePrivacy,error:profilePrivacyError}=await supabase.from('profiles')
    .select('hide_last_seen').eq('id',session.user.id).maybeSingle();
  if(profilePrivacyError) throw profilePrivacyError;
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
  setSwitch('إخفاء رقم الهاتف',store.hide_phone,'Hide phone number');
  setSwitch('إخفاء آخر ظهور',profilePrivacy?.hide_last_seen ?? store.hide_last_seen,'Hide last seen');
  const mapValue=(group,dbValue)=>Object.entries(PRIVACY[group]).find(([,value])=>value===dbValue)?.[0];
  const whoSees=mapValue('whoSees',store.who_sees);
  const whoMessage=mapValue('whoCanMessage',store.who_can_message);
  const whoProducts=mapValue('whoCanSeeProducts',store.who_can_see_products);
  if(whoSees) setRadio('who-sees-store-business',whoSees);
  if(whoMessage) setRadio('who-can-message-business',whoMessage);
  if(whoProducts) setRadio('who-can-see-products-business',whoProducts);
  const privacyHeading=[...target.panel.querySelectorAll('h3')].find(node=>['الخصوصية والأمان','Privacy & security'].some(label=>(node.textContent||'').includes(label)));
  if(privacyHeading&&!privacyHeading.parentElement.querySelector('[data-afrodar-privacy-note]')) {
    const note=document.createElement('p');
    note.dataset.afrodarPrivacyNote='true';
    note.className='mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-800';
    note.textContent='إعداد «من يرى متجري؟» يتحكم في ظهور متجرك بالدليل العام، وإعداد «من يقدر يشوف منتجاتي؟» يتحكم في ظهور منتجاتك بالسوق. خيار الأصدقاء غير مفعّل حتى الآن.';
    privacyHeading.insertAdjacentElement('afterend',note);
  }
  removeSubscriptionSection(target);
  ensureBlockPanel(target);
  showMessage(target.panel,'تم تحميل بيانات متجرك وإعدادات الخصوصية من قاعدة البيانات.');
}
async function saveBusiness(target) {
  if(busy) return;
  busy=true;
  const buttons=[...target.panel.querySelectorAll('button')].filter(button=>['حفظ','Save'].includes((button.textContent||'').trim()));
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
      hide_phone:findSwitch('إخفاء رقم الهاتف','Hide phone number')?.getAttribute('aria-checked')==='true',
      hide_last_seen:findSwitch('إخفاء آخر ظهور','Hide last seen')?.getAttribute('aria-checked')==='true',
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
    const {error:privacyError}=await supabase.from('profiles')
      .update({hide_last_seen:values.hide_last_seen}).eq('id',session.user.id);
    if(privacyError) throw privacyError;
    activeStore=data;
    showMessage(target.panel,'تم حفظ بيانات المتجر. إعدادات ظهور المتجر والمنتجات تُطبّق الآن على الدليل والسوق العام. خيار الأصدقاء والمراسلة لم يكتمل بعد.');
  } catch(error) {
    showMessage(target.panel,error?.message||'تعذر حفظ بيانات المتجر.','error');
  } finally {
    buttons.forEach(button=>button.disabled=false);
    busy=false;
  }
}
function attach() {
  const target=findTarget();
  if(!target) return;
  removeSubscriptionSection(target);
  if(target.panel===activePanel) return;
  activePanel=target.panel;
  ensureCityField(target);
  ensureLogoCard(target);
  ensureBlockPanel(target);
  target.fields.email.readOnly=true;
  const handleSaveClick=event=>{
    const button=event.target.closest('button');
    if(!button||!target.panel.contains(button)) return;
    const label=(button.textContent||'').trim();
    if(!/^(حفظ|Save)(\s|$)/i.test(label)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void saveBusiness(target);
  };
  target.panel.addEventListener('click',handleSaveClick,true);
  target.panel.addEventListener('submit',event=>{
    const submitter=event.submitter;
    const label=(submitter?.textContent||'').trim();
    if(submitter && /^(حفظ|Save)(\s|$)/i.test(label)) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      void saveBusiness(target);
    }
  },true);
  void loadBusiness(target).catch(error=>showMessage(target.panel,error?.message||'تعذر تحميل بيانات المتجر.','error'));
}
const observer=new MutationObserver(()=>attach());
observer.observe(document.documentElement,{childList:true,subtree:true});
void attach();
