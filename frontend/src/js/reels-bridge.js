import { supabase, afrodarAuth } from './data/supabase-client.js';

const BUCKET = 'reels';
const MAX_SIZE = 150 * 1024 * 1024;
const state = { feed: null, loaded: false, observer: null, videos: new Map(), objectUrl: null, userId: null, userName: 'مستخدم أفرو دار', likes: new Map(), comments: new Map() };

const style = document.createElement('style');
style.textContent = `
#af-create-reel{position:fixed;z-index:85;bottom:calc(88px + env(safe-area-inset-bottom));left:16px;background:#b18b25;color:#071f45;border:0;border-radius:999px;padding:12px 17px;font-weight:900;box-shadow:0 8px 25px #0006;display:none}
#af-reel-modal{position:fixed;inset:0;z-index:120;background:#000;display:none;align-items:stretch;justify-content:center;padding:0;color:#fff}
#af-reel-modal.open{display:flex}
#af-reel-panel{position:relative;width:100%;height:100dvh;max-height:100dvh;overflow:hidden;background:#000;color:#fff;border-radius:0;padding:0;direction:rtl;display:flex;flex-direction:column}
#af-reel-stage{position:relative;flex:1;min-height:0;overflow:hidden;background:#090d16}
#af-reel-live,#af-reel-preview{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
#af-reel-preview{display:none;margin:0;max-height:none;border-radius:0}
#af-reel-top{position:absolute;z-index:5;top:calc(12px + env(safe-area-inset-top));left:16px;right:16px;display:flex;align-items:center;justify-content:space-between;gap:12px}
#af-reel-top button,#af-reel-tools button{border:0;background:#161b25b8;color:#fff;border-radius:999px;padding:10px 14px;font-weight:900}
#af-reel-close{font-size:24px!important;padding:4px 10px!important;background:transparent!important}
#af-reel-tools{position:absolute;z-index:5;right:12px;top:90px;display:flex;flex-direction:column;gap:12px}
#af-reel-tools button{width:44px;height:44px;padding:0;font-size:20px}
#af-reel-bottom{background:#05070b;padding:12px 16px calc(12px + env(safe-area-inset-bottom));}
#af-reel-modes{display:flex;justify-content:center;gap:18px;align-items:center;margin-bottom:14px;font-weight:900}
#af-reel-modes button{border:0;background:transparent;color:#aab0bb;padding:7px 10px;font-weight:900}
#af-reel-modes button.active{background:#fff;color:#101827;border-radius:999px}
#af-reel-actions{display:flex;align-items:center;justify-content:center;gap:24px}
#af-reel-capture{width:76px;height:76px;border:6px solid #fff;border-radius:50%;background:#f7f7f7;box-shadow:0 0 0 3px #ffffff66}
#af-reel-record{width:64px;height:64px;border:5px solid #fff;border-radius:50%;background:#e33}
#af-reel-filters{display:flex;gap:10px;overflow-x:auto;padding:12px 2px 2px;scrollbar-width:none}
#af-reel-filters button{flex:0 0 58px;height:58px;border:2px solid #ffffff55;border-radius:50%;background:#26344b;color:#fff;font-size:10px;font-weight:800}
#af-reel-filters button.active{border:3px solid #d4af37}
#af-reel-caption{width:100%;margin-top:10px;padding:10px 12px;border:1px solid #ffffff33;border-radius:12px;background:#ffffff12;color:#fff;font:inherit}
#af-reel-publish{width:100%;padding:14px;margin-top:10px;background:#d4af37;color:#071f45;border:0;border-radius:14px;font-weight:900}
#af-reel-status{font-size:12px;color:#d6dbe4;margin-top:8px;text-align:center}
#af-reel-file,#af-reel-audio{display:none}
.af-tiktok-card{position:relative!important;display:block!important;width:100%!important;height:100%!important;min-height:100%!important;max-height:none!important;flex:0 0 100%!important;overflow:hidden!important;scroll-snap-align:start!important;background:#000!important;color:#fff!important}
.af-tiktok-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.af-tiktok-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,#0008 0%,transparent 18%,transparent 54%,#000b 100%)}
.af-tiktok-top{position:absolute;z-index:4;top:12px;left:0;right:0;display:flex;justify-content:center;gap:24px;color:#ffffffb8;font-weight:800;font-size:15px;text-shadow:0 1px 4px #000}
.af-tiktok-top strong{color:#fff;border-bottom:2px solid #b18b25;padding-bottom:7px}
.af-tiktok-side{position:absolute;z-index:5;right:12px;bottom:118px;display:flex;flex-direction:column;align-items:center;gap:17px}
.af-tiktok-action{border:0;background:transparent;color:#fff;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:12px;font-weight:800;text-shadow:0 1px 4px #000;padding:0}
.af-tiktok-action span:first-child{font-size:29px;line-height:1.2;filter:drop-shadow(0 1px 3px #000)}
.af-tiktok-meta{position:absolute;z-index:5;left:16px;right:78px;bottom:24px;color:white;text-align:right;text-shadow:0 1px 4px #000;direction:rtl}
.af-tiktok-author{font-size:15px;font-weight:900;margin-bottom:7px}
.af-tiktok-caption{font-size:14px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.af-tiktok-sound{font-size:12px;opacity:.9;margin-top:8px}
.af-tiktok-empty{height:100%;min-height:420px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:white;text-align:center;padding:30px;background:radial-gradient(ellipse at 50% 40%,#17375e,#050b14 70%)}
.af-tiktok-empty button{border:0;border-radius:999px;padding:12px 20px;background:#b18b25;color:#071f45;font-weight:900}
.af-reel-comments{position:absolute;z-index:8;left:10px;right:10px;bottom:12px;max-height:48%;display:flex;flex-direction:column;gap:9px;padding:12px;border-radius:18px;background:#fff;color:#17243a;box-shadow:0 12px 36px #0008;direction:rtl}
.af-reel-comments-head{display:flex;justify-content:space-between;align-items:center;font-weight:900}
.af-reel-comments-list{min-height:20px;max-height:140px;overflow:auto;display:flex;flex-direction:column;gap:7px}
.af-reel-comment{padding:8px 10px;border-radius:10px;background:#f2f4f7;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.af-reel-comment small{display:block;color:#718096;font-size:10px;margin-bottom:2px}
.af-reel-comments form{display:flex;gap:7px}
.af-reel-comments input{min-width:0;flex:1;border:1px solid #dbe2ea;border-radius:999px;padding:10px 12px;background:#fff;color:#17243a}
.af-reel-comments form button{border:0;border-radius:999px;padding:0 15px;background:#10284f;color:#fff;font-weight:900}
`;
document.head.append(style);

const createButton = document.createElement('button');
createButton.id = 'af-create-reel';
createButton.type = 'button';
createButton.textContent = '＋ إنشاء ريل';
document.body.append(createButton);

const modal = document.createElement('div');
modal.id = 'af-reel-modal';
modal.innerHTML = `<section id="af-reel-panel" role="dialog" aria-modal="true" aria-label="إنشاء ريل"><div id="af-reel-stage"><video id="af-reel-live" autoplay muted playsinline></video><video id="af-reel-preview" controls playsinline></video><div id="af-reel-top"><button id="af-reel-close" type="button" aria-label="إغلاق">×</button><button id="af-reel-sound" type="button">♫ إضافة صوت</button><button id="af-reel-switch" type="button" aria-label="تبديل الكاميرا">↻</button></div><div id="af-reel-tools"><button id="af-reel-flash" type="button" aria-label="الفلاش">ϟ</button><button id="af-reel-timer" type="button" aria-label="المؤقت">◷</button><button id="af-reel-grid" type="button" aria-label="الشبكة">▦</button></div></div><div id="af-reel-bottom"><div id="af-reel-modes"><button type="button" data-mode="camera" class="active">CAMERA</button><button type="button" data-mode="create">CREATE</button></div><div id="af-reel-filters" aria-label="الفلاتر"></div><div id="af-reel-actions"><button id="af-reel-record" type="button" aria-label="تسجيل فيديو"></button><button id="af-reel-capture" type="button" aria-label="التقاط صورة"></button></div><input id="af-reel-file" type="file" accept="video/*" capture="environment"><input id="af-reel-audio" type="file" accept="audio/*"><input id="af-reel-caption" maxlength="1200" placeholder="اكتب وصف الريل..." /><p id="af-reel-status" role="status">صوّر ريل أو اختار فيديو من الاستديو.</p><button id="af-reel-publish" type="button" hidden>نشر الريل</button></div></section>`;
document.body.append(modal);
const $ = selector => modal.querySelector(selector);
let cameraStream=null, recorder=null, recordedChunks=[], recordedFile=null, facingMode='user', currentMode='camera', activeFilter='normal', soundFile=null;
const filters=[['عادي','none'],['دافئ','sepia(.22) saturate(1.2)'],['بارد','saturate(.85) hue-rotate(12deg)'],['سينما','contrast(1.18) saturate(.82)'],['ناعم','brightness(1.08) saturate(.9)'],['ذهبي','sepia(.35) saturate(1.3)'],['أبيض وأسود','grayscale(1)'],['حيوي','saturate(1.45)'],['هادئ','contrast(.9) brightness(1.05)'],['ليلي','brightness(.82) contrast(1.15)'],['وردي','sepia(.15) hue-rotate(310deg)'],['أزرق','hue-rotate(185deg) saturate(1.1)'],['قديم','sepia(.45) contrast(1.08)'],['مشرق','brightness(1.15)'],['درامي','contrast(1.35)'],['باهت','saturate(.65)'],['طبيعي+','saturate(1.12)'],['غروب','sepia(.25) hue-rotate(345deg)'],['ثلجي','saturate(.75) brightness(1.08)'],['داكن','brightness(.75)']];
function drawFilters(){const root=$('#af-reel-filters');root.replaceChildren();filters.slice(0,20).forEach(([name,value])=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.classList.toggle('active',activeFilter===value);b.addEventListener('click',()=>{activeFilter=value;$('#af-reel-live').style.filter=value;$('#af-reel-preview').style.filter=value;drawFilters()});root.append(b)});}
async function startCamera(){if(!navigator.mediaDevices?.getUserMedia){$('#af-reel-status').textContent='الكاميرا غير مدعومة في المتصفح. استخدم CREATE لاختيار فيديو.';return;}try{cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facingMode},width:{ideal:1080},height:{ideal:1920}},audio:true});$('#af-reel-live').srcObject=cameraStream;$('#af-reel-live').style.display='block';$('#af-reel-status').textContent='الكاميرا جاهزة. اضغط الدائرة الحمراء للتسجيل.';}catch(error){$('#af-reel-status').textContent='ما قدرنا نفتح الكاميرا. اسمح بإذن الكاميرا أو استخدم CREATE.';}}
function stopCamera(){if(cameraStream){cameraStream.getTracks().forEach(track=>track.stop());cameraStream=null;}}
function openModal(){modal.classList.add('open');drawFilters();startCamera();}
function closeModal(){modal.classList.remove('open');stopCamera();if(recorder?.state==='recording')recorder.stop();}
createButton.addEventListener('click', openModal);
$('#af-reel-close').addEventListener('click', closeModal);
modal.addEventListener('click', event => { if(event.target === modal) closeModal(); });
document.querySelectorAll('#af-reel-modes [data-mode]').forEach(button=>button.addEventListener('click',async()=>{currentMode=button.dataset.mode;document.querySelectorAll('#af-reel-modes button').forEach(b=>b.classList.toggle('active',b===button));if(currentMode==='create'){stopCamera();$('#af-reel-file').click();}else{await startCamera();}}));
$('#af-reel-switch').addEventListener('click',async()=>{facingMode=facingMode==='user'?'environment':'user';stopCamera();await startCamera();});
$('#af-reel-sound').addEventListener('click',()=>$('#af-reel-audio').click());
$('#af-reel-audio').addEventListener('change',()=>{soundFile=$('#af-reel-audio').files?.[0]||null;$('#af-reel-sound').textContent=soundFile?'♫ تم اختيار الصوت':'♫ إضافة صوت';});
$('#af-reel-file').addEventListener('change',()=>{const file=$('#af-reel-file').files?.[0];if(!file)return;if(!file.type.startsWith('video/')||file.size>MAX_SIZE){$('#af-reel-status').textContent='نوع الفيديو غير مدعوم أو حجمه أكبر من 150 ميجابايت.';$('#af-reel-file').value='';return;}recordedFile=file;if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);state.objectUrl=URL.createObjectURL(file);$('#af-reel-preview').src=state.objectUrl;$('#af-reel-preview').style.display='block';$('#af-reel-live').style.display='none';$('#af-reel-publish').hidden=false;$('#af-reel-status').textContent='تم اختيار الفيديو. راجع المعاينة ثم انشر.';});
$('#af-reel-record').addEventListener('click',()=>{if(!cameraStream){$('#af-reel-status').textContent='افتح الكاميرا أولاً.';return;}if(recorder?.state==='recording'){recorder.stop();return;}try{recordedChunks=[];recorder=new MediaRecorder(cameraStream);recorder.ondataavailable=e=>{if(e.data.size)recordedChunks.push(e.data)};recorder.onstop=()=>{const blob=new Blob(recordedChunks,{type:recorder.mimeType||'video/webm'});recordedFile=new File([blob],'afrodar-reel.webm',{type:blob.type});if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);state.objectUrl=URL.createObjectURL(blob);$('#af-reel-preview').src=state.objectUrl;$('#af-reel-preview').style.display='block';$('#af-reel-live').style.display='none';$('#af-reel-publish').hidden=false;$('#af-reel-status').textContent='اكتمل التسجيل. راجع الفيديو ثم انشره.';$('#af-reel-record').style.background='#e33';};recorder.start();$('#af-reel-record').style.background='#777';$('#af-reel-status').textContent='جارٍ التسجيل… اضغط الزر مرة تانية للإيقاف.';}catch(error){$('#af-reel-status').textContent='تعذّر بدء التسجيل في هذا الجهاز.';}});
$('#af-reel-capture').addEventListener('click',()=>{if(!cameraStream){$('#af-reel-status').textContent='افتح الكاميرا أولاً.';return;}if(recorder?.state==='recording'){recorder.stop();return;}try{recordedChunks=[];recorder=new MediaRecorder(cameraStream);recorder.ondataavailable=e=>{if(e.data.size)recordedChunks.push(e.data)};recorder.onstop=()=>{const blob=new Blob(recordedChunks,{type:recorder.mimeType||'video/webm'});recordedFile=new File([blob],'afrodar-reel-15s.webm',{type:blob.type});if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);state.objectUrl=URL.createObjectURL(blob);$('#af-reel-preview').src=state.objectUrl;$('#af-reel-preview').style.display='block';$('#af-reel-live').style.display='none';$('#af-reel-publish').hidden=false;$('#af-reel-status').textContent='اكتمل مقطع 15 ثانية. راجع الفيديو ثم انشره.';};recorder.start();$('#af-reel-status').textContent='جارٍ تصوير مقطع 15 ثانية…';setTimeout(()=>{if(recorder?.state==='recording')recorder.stop();},15000);}catch(error){$('#af-reel-status').textContent='تعذّر بدء التسجيل في هذا الجهاز.';}});
$('#af-reel-grid').addEventListener('click',()=>{$('#af-reel-live').style.objectFit=$('#af-reel-live').style.objectFit==='contain'?'cover':'contain';});
$('#af-reel-timer').addEventListener('click',()=>{$('#af-reel-status').textContent='المؤقت: اضغط زر التسجيل بعد تجهيز اللقطة.';});
$('#af-reel-flash').addEventListener('click',()=>{$('#af-reel-status').textContent='الفلاش يعتمد على دعم كاميرا الجهاز.';});

function makeAction(symbol, label, onClick){
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'af-tiktok-action';
  button.setAttribute('aria-label', label);
  const icon = document.createElement('span');
  icon.textContent = symbol;
  const text = document.createElement('small');
  text.textContent = label;
  button.append(icon, text);
  button.addEventListener('click', onClick);
  return button;
}

async function loadEngagement(reels){
  state.userId = null; state.userName = 'مستخدم أفرو دار';
  try {
    const { data: authData } = await supabase.auth.getUser();
    state.userId = authData?.user?.id || null;
    if (state.userId) {
      const { data: ownProfile } = await supabase.from('profiles').select('display_name').eq('id', state.userId).maybeSingle();
      if (ownProfile?.display_name) state.userName = ownProfile.display_name;
    }
  } catch {}
  const ids = reels.map(item => item.id).filter(Boolean);
  state.likes.clear(); state.comments.clear();
  if (!ids.length) return;
  const [likesResult, commentsResult] = await Promise.all([
    supabase.from('reel_likes').select('reel_id,user_id').in('reel_id', ids).limit(10000),
    supabase.from('reel_comments').select('id,reel_id,user_id,content,created_at').in('reel_id', ids).order('created_at', { ascending: true }).limit(1000)
  ]);
  if (likesResult.error) throw likesResult.error;
  if (commentsResult.error) throw commentsResult.error;
  for (const row of likesResult.data || []) {
    const current = state.likes.get(row.reel_id) || { count: 0, liked: false };
    current.count += 1;
    if (state.userId && row.user_id === state.userId) current.liked = true;
    state.likes.set(row.reel_id, current);
  }
  for (const row of commentsResult.data || []) {
    const list = state.comments.get(row.reel_id) || [];
    list.push({ ...row, name: row.user_id === state.userId ? state.userName : 'مستخدم أفرو دار' });
    state.comments.set(row.reel_id, list);
  }
}
function renderComments(card, reel, countNode){
  card.querySelector('.af-reel-comments')?.remove();
  const panel = document.createElement('section'); panel.className = 'af-reel-comments';
  const head = document.createElement('div'); head.className = 'af-reel-comments-head';
  const title = document.createElement('span'); title.textContent = 'التعليقات';
  const close = document.createElement('button'); close.type = 'button'; close.textContent = '✕'; close.setAttribute('aria-label','إغلاق التعليقات');
  close.addEventListener('click',()=>panel.remove()); head.append(title,close);
  const list = document.createElement('div'); list.className = 'af-reel-comments-list';
  const draw = () => {
    list.replaceChildren(); const rows = state.comments.get(reel.id) || [];
    if (!rows.length) { const empty=document.createElement('p'); empty.textContent='لسه ما في تعليقات. كن أول زول يعلّق.'; empty.style.cssText='font-size:12px;color:#718096;text-align:center;padding:10px'; list.append(empty); }
    for (const item of rows) {
      const node=document.createElement('div'); node.className='af-reel-comment';
      const author=document.createElement('small'); author.textContent=item.name || 'مستخدم أفرو دار';
      const body=document.createElement('span'); body.textContent=item.content; node.append(author,body); list.append(node);
    }
    title.textContent='التعليقات · '+rows.length; countNode.textContent=String(rows.length);
  };
  draw();
  const form=document.createElement('form');
  const input=document.createElement('input'); input.type='text'; input.maxLength=1000; input.placeholder='اكتب تعليقك...'; input.setAttribute('aria-label','اكتب تعليقك');
  const send=document.createElement('button'); send.type='submit'; send.textContent='إرسال'; form.append(input,send);
  form.addEventListener('submit',async event=>{
    event.preventDefault(); const content=input.value.trim(); if(!content)return;
    if(!state.userId){showToast('سجّل الدخول عشان تقدر تعلّق.');return;}
    send.disabled=true;
    try{
      const {data,error}=await supabase.from('reel_comments').insert({reel_id:reel.id,user_id:state.userId,content}).select('id,reel_id,user_id,content,created_at').single();
      if(error)throw error;
      const rows=state.comments.get(reel.id)||[]; rows.push({...data,name:state.userName}); state.comments.set(reel.id,rows); input.value=''; draw();
    }catch(error){console.error('[Afrodar reels] comment failed',error);showToast('تعذّر إرسال التعليق. حاول تاني.');}
    finally{send.disabled=false;}
  });
  panel.append(head,list,form); card.append(panel); input.focus();
}

function addReel(reel){
  if(!state.feed || state.feed.querySelector('[data-af-reel="' + reel.id + '"]')) return;
  const card = document.createElement('article');
  card.className = 'af-tiktok-card';
  card.dataset.afReel = reel.id;

  const video = document.createElement('video');
  video.className = 'af-tiktok-video';
  video.src = reel.url;
  video.playsInline = true;
  video.loop = true;
  video.muted = true;
  video.preload = 'none';
  video.setAttribute('webkit-playsinline','');
  video.addEventListener('click',()=>{
    if(video.paused) video.play().catch(()=>{});
    else video.pause();
  });
  const shade = document.createElement('div');
  shade.className = 'af-tiktok-shade';

  const top = document.createElement('div');
  top.className = 'af-tiktok-top';
  top.innerHTML = '<span>أتابع</span><strong>لك</strong>';

  const actions = document.createElement('div');
  actions.className = 'af-tiktok-side';
  const initialLike = state.likes.get(reel.id) || { count: 0, liked: false };
  let liked = initialLike.liked; let likeCount = initialLike.count;
  const like = makeAction(liked?'♥':'♡',liked?'إلغاء الإعجاب':'إعجاب',async()=>{
    if(!state.userId){showToast('سجّل الدخول عشان تقدر تعمل إعجاب.');return;}
    like.disabled=true;
    try{
      if(liked){
        const {error}=await supabase.from('reel_likes').delete().eq('reel_id',reel.id).eq('user_id',state.userId);
        if(error)throw error; liked=false; likeCount=Math.max(0,likeCount-1);
      }else{
        const {error}=await supabase.from('reel_likes').insert({reel_id:reel.id,user_id:state.userId});
        if(error && error.code!=='23505')throw error; liked=true; if(!error)likeCount+=1;
      }
      state.likes.set(reel.id,{count:likeCount,liked}); like.firstChild.textContent=liked?'♥':'♡';
      like.firstChild.style.color=liked?'#ff3158':'#fff'; like.lastChild.textContent=likeCount.toLocaleString('en-US')+' إعجاب';
    }catch(error){console.error('[Afrodar reels] like failed',error);showToast('تعذّر حفظ الإعجاب. حاول تاني.');}
    finally{like.disabled=false;}
  });
  like.lastChild.textContent=likeCount.toLocaleString('en-US')+' إعجاب'; like.firstChild.style.color=liked?'#ff3158':'#fff';
  const comments = makeAction('▢','تعليقات',()=>renderComments(card,reel,comments.lastChild));
  comments.lastChild.textContent=(state.comments.get(reel.id)||[]).length.toLocaleString('en-US')+' تعليق';
  const share = makeAction('↗','مشاركة',async()=>{
    try{
      if(navigator.share) await navigator.share({title:'ريل من أفرو دار',text:reel.caption || 'شاهد هذا الريل',url:reel.url});
      else if(navigator.clipboard){ await navigator.clipboard.writeText(reel.url); showToast('تم نسخ رابط الفيديو.'); }
      else showToast('المشاركة غير مدعومة في المتصفح ده.');
    }catch(error){ if(error?.name !== 'AbortError') showToast('تعذرت المشاركة حالياً.'); }
  });
  const sound = makeAction('♪','الصوت',()=>{
    video.muted = !video.muted;
    sound.firstChild.textContent = video.muted ? '♪' : '♫';
    sound.lastChild.textContent = video.muted ? 'الصوت' : 'كتم';
  });
  actions.append(like,comments,share,sound);

  const meta = document.createElement('div');
  meta.className = 'af-tiktok-meta';
  const author = document.createElement('div');
  author.className = 'af-tiktok-author';
  author.textContent = '@' + (reel.name || 'مستخدم أفرو دار').replace(/^@/,'');
  const caption = document.createElement('div');
  caption.className = 'af-tiktok-caption';
  caption.textContent = reel.caption || '';
  const audio = document.createElement('div');
  audio.className = 'af-tiktok-sound';
  audio.textContent = '♫ الصوت الأصلي · أفرو دار';
  meta.append(author,caption,audio);
  card.append(video,shade,top,actions,meta);
  state.feed.append(card);
  state.videos.set(card,video);
  if(state.observer) state.observer.observe(card);
}

function showToast(message){
  let toast=document.getElementById('af-reel-toast');
  if(!toast){toast=document.createElement('div');toast.id='af-reel-toast';toast.style.cssText='position:fixed;z-index:150;bottom:calc(105px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);background:#101827;color:#fff;padding:11px 16px;border-radius:999px;font-weight:800;font-size:13px;max-width:90vw;text-align:center';document.body.append(toast);}
  toast.textContent=message;toast.style.display='block';clearTimeout(toast._timer);toast._timer=setTimeout(()=>toast.style.display='none',2300);
}

function showEmpty(message='أول فيديوهات المنصة حتظهر هنا. ارفع أول ريل وابدأ شارك لحظاتك.'){
  if(!state.feed || state.feed.querySelector('[data-af-empty]')) return;
  state.feed.replaceChildren();
  const empty=document.createElement('div');
  empty.className='af-tiktok-empty';
  empty.dataset.afEmpty='1';
  empty.innerHTML='<div style="font-size:54px">▶</div><strong style="font-size:21px">الريلز بتاعت أفرو دار</strong><p data-af-empty-message style="max-width:270px;line-height:1.7;color:#d3dce9"></p><button type="button">＋ إنشاء أول ريل</button>';
  empty.querySelector('[data-af-empty-message]').textContent=message;
  empty.querySelector('button').addEventListener('click',openModal);
  state.feed.append(empty);
}

async function loadReels(){
  if(!state.feed || state.loaded) return;
  state.loaded=true;
  state.videos.clear();
  state.feed.replaceChildren();
  if(!supabase){
    showEmpty('خدمة الفيديو غير متصلة حالياً. حدّث التطبيق أو أعد المحاولة بعد استعادة الاتصال.');
    showToast('تعذر الاتصال بخدمة الريلز.');
    return;
  }
  try{
    const {data,error}=await supabase.from('reels').select('id,user_id,video_path,caption').eq('status','published').eq('visibility','everyone').order('created_at',{ascending:false}).limit(12);
    if(error) throw error;
    if(!data?.length){showEmpty();return;}
    const userIds=[...new Set(data.map(item=>item.user_id).filter(Boolean))];
    const profileNames=new Map();
    if(userIds.length){
      try{
        const {data:profiles,error:profileError}=await supabase.from('profiles').select('id,display_name').in('id',userIds);
        if(profileError)throw profileError;
        for(const profile of profiles||[]) if(profile.display_name) profileNames.set(profile.id,profile.display_name);
      }catch(error){console.warn('[Afrodar reels] profile names unavailable:',error);}
    }
    const rows=data.map(item=>({
      id:item.id,
      url:supabase.storage.from(BUCKET).getPublicUrl(item.video_path).data.publicUrl,
      caption:item.caption,
      name:profileNames.get(item.user_id)||'مستخدم أفرو دار'
    }));
    await loadEngagement(rows);
    for(const reel of rows) addReel(reel);
    if(!rows.length) showEmpty();
  }catch(error){
    console.error('Afrodar reels load failed:',error);
    state.loaded=false;
    showToast('تعذر تحميل الريلز. حدّث الصفحة وحاول تاني.');
  }
}

function configureFeed(feed){
  if(state.feed===feed) return;
  if(state.observer) state.observer.disconnect();
  state.feed=feed;
  state.loaded=false;
  feed.style.height='calc(100dvh - 175px)';
  feed.style.minHeight='480px';
  feed.style.maxHeight='none';
  feed.style.width='100%';
  feed.style.overflowY='auto';
  feed.style.overscrollBehaviorY='contain';
  feed.style.scrollSnapType='y mandatory';
  feed.style.scrollbarWidth='none';
  const frame=feed.parentElement;
  if(frame){
    frame.style.borderRadius='0';
    frame.style.boxShadow='none';
    frame.style.background='#000';
    frame.style.marginLeft='-4px';
    frame.style.marginRight='-4px';
  }
  state.observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const video=state.videos.get(entry.target);
      if(!video) continue;
      if(entry.isIntersecting && entry.intersectionRatio>=0.72){
        for(const [otherCard,otherVideo] of state.videos){if(otherVideo!==video)otherVideo.pause();}
        video.play().catch(()=>{});
      }else video.pause();
    }
  },{root:feed,threshold:[0,0.25,0.72,1]});
  loadReels();
}

function scan(){
  const candidate=[...document.querySelectorAll('.snap-y.snap-mandatory')].find(node=>node.clientHeight>300 && node.closest('#root'));
  if(candidate && candidate!==state.feed) configureFeed(candidate);
  if(candidate && state.loaded && !candidate.querySelector('[data-af-reel],[data-af-empty]')){
    state.loaded=false;
    loadReels();
  }
  createButton.style.display=candidate?'block':'none';
}
new MutationObserver(scan).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
scan();

$('#af-reel-publish').addEventListener('click',async()=>{
  const file=recordedFile||$('#af-reel-file').files?.[0],status=$('#af-reel-status'),publish=$('#af-reel-publish');
  if(!file){status.textContent='صوّر فيديو أو اختار ملفاً أولاً.';return;}
  if(!supabase || !afrodarAuth.isConfigured){status.textContent='الاتصال بقاعدة البيانات غير متاح.';return;}
  publish.disabled=true;publish.textContent='جاري رفع الفيديو…';
  try{
    const session=await afrodarAuth.getSession();
    if(!session?.user) throw new Error('سجّل الدخول أولاً.');
    if(file.size>MAX_SIZE || !file.type.startsWith('video/')) throw new Error('الريلز تقبل ملفات الفيديو فقط وبحد أقصى 150 ميجابايت.');
    const ext=(file.name.split('.').pop()||'mp4').toLowerCase().replace(/[^a-z0-9]/g,'')||'mp4';
    const path=session.user.id+'/'+crypto.randomUUID()+'.'+ext;
    const upload=await supabase.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false});
    if(upload.error) throw upload.error;
    const insert=await supabase.from('reels').insert({user_id:session.user.id,video_path:path,caption:$('#af-reel-caption').value.trim(),visibility:'everyone',status:'published',mime_type:file.type,file_size_bytes:file.size}).select('id,video_path,caption').single();
    if(insert.error){await supabase.storage.from(BUCKET).remove([path]);throw insert.error;}
    const url=supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    let name='مستخدم أفرو دار';
    try{const {data:profile}=await supabase.from('profiles').select('display_name').eq('id',session.user.id).maybeSingle();if(profile?.display_name)name=profile.display_name;}catch{}
    if(state.feed){
      state.feed.querySelector('[data-af-empty]')?.remove();
      addReel({id:insert.data.id,url,caption:insert.data.caption,name});
      const first=state.feed.querySelector('[data-af-reel]');
      if(first)state.feed.scrollTo({top:0,behavior:'smooth'});
    }
    status.textContent='تم نشر الريل بنجاح.';
    $('#af-reel-file').value='';
    $('#af-reel-caption').value='';
    recordedFile=null;
    $('#af-reel-preview').style.display='none';
    $('#af-reel-live').style.display='block';
    if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);
    state.objectUrl=null;
    setTimeout(closeModal,700);
  }catch(error){console.error(error);status.textContent=error.message||'تعذر نشر الريل.';}
  finally{publish.disabled=false;publish.textContent='نشر الريل';}
});
