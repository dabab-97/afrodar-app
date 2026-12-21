import { supabase, afrodarAuth, afrodarData } from './data/supabase-client.js';

const COUNTRY_NAMES = {
  SD:'السودان', EG:'مصر', SA:'السعودية', QA:'قطر', CN:'الصين',
  DZ:'الجزائر', BH:'البحرين', KM:'جزر القمر', DJ:'جيبوتي', IQ:'العراق',
  JO:'الأردن', KW:'الكويت', LB:'لبنان', LY:'ليبيا', MR:'موريتانيا',
  MA:'المغرب', OM:'عُمان', PS:'فلسطين', AE:'الإمارات', SO:'الصومال',
  SY:'سوريا', TN:'تونس', YE:'اليمن'
};
const COUNTRY_CODES = Object.fromEntries(Object.entries(COUNTRY_NAMES).map(([code,name])=>[name,code]));
const LABELS = {
  name:['الاسم الشخصي','Personal name'],
  phone:['رقم الهاتف الشخصي','Personal phone'],
  email:['البريد الإلكتروني الشخصي','Personal email'],
  birthdate:['تاريخ الميلاد','Date of birth'],
  country:['الدولة','Country']
};
let busy=false;
let lastPanel=null;

let avatarLoadPromise=null;
let loadedAvatarUrl=null;
function applyAvatarImage(container,url) {
  if(!container || !url) return;
  const image=container.querySelector('img[data-afrodar-personal-avatar]');
  if(image && image.src===url) return;
  container.replaceChildren();
  const img=document.createElement('img');
  img.dataset.afrodarPersonalAvatar='true';
  img.src=url;
  img.alt='الصورة الشخصية';
  img.loading='eager';
  img.decoding='async';
  img.style.cssText='display:block;width:100%;height:100%;object-fit:cover;border-radius:9999px;';
  container.append(img);
  container.style.overflow='hidden';
  container.style.borderRadius='9999px';
}
async function loadPersonalAvatar() {
  if(!window.AfrodarProfile?.getAvatar) return;
  try {
    if(!avatarLoadPromise) avatarLoadPromise=window.AfrodarProfile.getAvatar();
    loadedAvatarUrl=await avatarLoadPromise;
    if(!loadedAvatarUrl) return;
    const summary=[...document.querySelectorAll('button')].find(button=>
      (button.innerText||button.textContent||'').includes('إدارة الحساب الشخصي') ||
      (button.innerText||button.textContent||'').includes('Personal account')
    );
    applyAvatarImage(summary?.querySelector('span.h-14.w-14'),loadedAvatarUrl);
    const personalPageVisible=[...document.querySelectorAll('label')].some(label=>
      /رقم الهاتف الشخصي|Personal phone/i.test(label.innerText||label.textContent||'')
    );
    if(personalPageVisible) {
      document.querySelectorAll('span.h-16.w-16').forEach(node=>applyAvatarImage(node,loadedAvatarUrl));
    }
  } catch(error) {
    avatarLoadPromise=null;
    console.warn('[Afrodar personal settings] profile photo unavailable',error);
  }
}

function labelControl(key) {
  const candidates=[...document.querySelectorAll('label')];
  const label=candidates.find(node=>LABELS[key].some(value=>(node.innerText||node.textContent||'').includes(value)));
  return label?.querySelector('input,select') || null;
}
function commonAncestor(nodes) {
  if(!nodes.length) return null;
  let node=nodes[0];
  while(node && !nodes.every(other=>node.contains(other))) node=node.parentElement;
  return node;
}
function hideSettingsSummaryIdentity() {
  const summary=[...document.querySelectorAll('button')].find(button =>
    (button.innerText||button.textContent||'').includes('إدارة الحساب الشخصي')
  );
  if(!summary) return;
  const details=summary.querySelector('span.min-w-0');
  if(!details) return;
  const lines=[...details.children].filter(node=>node.tagName==='SPAN');
  for(const line of lines.slice(1)) {
    line.textContent='';
    line.setAttribute('aria-hidden','true');
  }
}
function setReactValue(element,value) {
  if(!element || value===undefined || value===null) return;
  const next=String(value);
  if(element.value===next) return;
  const proto=element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;
  if(setter) setter.call(element,next); else element.value=next;
  element.dispatchEvent(new Event('input',{bubbles:true}));
  element.dispatchEvent(new Event('change',{bubbles:true}));
}
function ensureCountryOption(select,code) {
  if(!select || !code) return;
  const name=COUNTRY_NAMES[code] || code;
  if(![...select.options].some(option=>option.value===name)) {
    const option=document.createElement('option');
    option.value=name; option.textContent=name;
    select.append(option);
  }
}
function findPanel() {
  const fields=Object.fromEntries(Object.keys(LABELS).map(key=>[key,labelControl(key)]));
  if(Object.values(fields).some(value=>!value)) return null;
  let panel=commonAncestor(Object.values(fields));
  if(!panel) return null;
  let save=null;
  while(panel && !save) {
    save=[...panel.querySelectorAll('button')].find(button=>
      ['حفظ','Save'].includes((button.innerText||button.textContent||'').trim())
    ) || null;
    if(!save) panel=panel.parentElement;
  }
  return panel && save ? {panel,fields,save} : null;
}
function showMessage(panel,message,kind='success') {
  let box=panel.querySelector('[data-afrodar-profile-message]');
  if(!box) {
    box=document.createElement('p');
    box.dataset.afrodarProfileMessage='true';
    box.setAttribute('role','status');
    box.style.cssText='margin-top:12px;padding:10px 12px;border-radius:12px;font-size:13px;font-weight:700;';
    panel.append(box);
  }
  box.textContent=message;
  box.style.background=kind==='error'?'#fff1f1':'#ecfdf3';
  box.style.color=kind==='error'?'#991b1b':'#166534';
}
async function loadPersonalFields(target) {
  if(!afrodarAuth.isConfigured) return;
  const session=await afrodarAuth.getSession();
  if(!session) return;
  const [{data:userResult,error:userError},{data:personal,error:personalError}]=await Promise.all([
    supabase.auth.getUser().then(result=>({data:result.data.user,error:result.error})),
    supabase.from('personal_profiles').select('birthdate').eq('user_id',session.user.id).maybeSingle()
  ]);
  if(userError) throw userError;
  if(personalError) throw personalError;
  const profile=await afrodarData.getCurrentProfile();
  if(profile?.display_name) setReactValue(target.fields.name,profile.display_name);
  if(userResult?.email) {
    target.fields.email.readOnly=true;
    target.fields.email.setAttribute('aria-readonly','true');
    setReactValue(target.fields.email,userResult.email);
  }
  if(userResult?.phone) {
    target.fields.phone.readOnly=true;
    target.fields.phone.setAttribute('aria-readonly','true');
    setReactValue(target.fields.phone,userResult.phone);
  }
  if(profile?.country_code) {
    ensureCountryOption(target.fields.country,profile.country_code);
    const countryName=COUNTRY_NAMES[profile.country_code] || profile.country_code;
    setReactValue(target.fields.country,countryName);
  }
  if(personal?.birthdate) setReactValue(target.fields.birthdate,personal.birthdate);
}
async function savePersonalFields(target) {
  if(busy) return;
  busy=true;
  target.save.disabled=true;
  const original=target.save.textContent;
  target.save.textContent='جارٍ الحفظ…';
  try {
    const session=await afrodarAuth.getSession();
    if(!session) throw new Error('انتهت الجلسة. سجّل الدخول مرة أخرى.');
    const countryCode=COUNTRY_CODES[target.fields.country.value];
    if(!countryCode) throw new Error('اختَر دولة من القائمة قبل الحفظ.');
    const displayName=target.fields.name.value.trim();
    if(!displayName) throw new Error('أدخل الاسم الشخصي.');
    await afrodarData.updateCurrentProfile({displayName,countryCode});
    const {error}=await supabase.from('personal_profiles').upsert({
      user_id:session.user.id,
      birthdate:target.fields.birthdate.value || null
    },{onConflict:'user_id'});
    if(error) throw error;
    showMessage(target.panel,'تم حفظ بيانات الحساب الشخصي في قاعدة البيانات بنجاح.');
  } catch(error) {
    showMessage(target.panel,error?.message || 'تعذر حفظ بيانات الحساب الشخصي.', 'error');
  } finally {
    target.save.disabled=false;
    target.save.textContent=original || 'حفظ';
    busy=false;
  }
}
async function attachPersonalSettings() {
  hideSettingsSummaryIdentity();
  const target=findPanel();
  if(!target || target.panel===lastPanel) return;
  lastPanel=target.panel;
  try {
    await loadPersonalFields(target);
    await loadPersonalAvatar();
    target.save.addEventListener('click',event=>{
      event.preventDefault();
      event.stopImmediatePropagation();
      savePersonalFields(target);
    },true);
  } catch(error) {
    showMessage(target.panel,error?.message || 'تعذر تحميل بيانات الحساب من قاعدة البيانات.','error');
  }
}
window.addEventListener('afrodar:profile-ready',()=>{ avatarLoadPromise=null; lastPanel=null; void loadPersonalAvatar(); void attachPersonalSettings(); });
const observer=new MutationObserver(()=>{ void attachPersonalSettings(); if(loadedAvatarUrl){ const summary=[...document.querySelectorAll('button')].find(button=>(button.innerText||button.textContent||'').includes('إدارة الحساب الشخصي')||(button.innerText||button.textContent||'').includes('Personal account')); applyAvatarImage(summary?.querySelector('span.h-14.w-14'),loadedAvatarUrl); const visible=[...document.querySelectorAll('label')].some(label=>/رقم الهاتف الشخصي|Personal phone/i.test(label.innerText||label.textContent||'')); if(visible) document.querySelectorAll('span.h-16.w-16').forEach(node=>applyAvatarImage(node,loadedAvatarUrl)); } });
observer.observe(document.documentElement,{childList:true,subtree:true});
void loadPersonalAvatar();
void attachPersonalSettings();
