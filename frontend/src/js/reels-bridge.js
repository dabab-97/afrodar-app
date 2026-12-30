import { supabase, afrodarAuth } from './data/supabase-client.js';

const BUCKET = 'reels';
const MAX_SIZE = 150 * 1024 * 1024;
const state = { feed: null, loaded: false, observer: null, videos: new Map(), objectUrl: null, selectedFile: null, userId: null, userName: 'مستخدم أفرو دار', likes: new Map(), comments: new Map(), reposts: new Map(), saves: new Set(), audioEnabled: false };

const style = document.createElement('style');
style.textContent = `
#af-create-reel{position:fixed;z-index:85;bottom:calc(88px + env(safe-area-inset-bottom));left:16px;background:#b18b25;color:#071f45;border:0;border-radius:999px;padding:12px 17px;font-weight:900;box-shadow:0 8px 25px #0006;display:none}
#af-reel-modal{position:fixed;inset:0;z-index:120;background:#000;display:none;align-items:stretch;justify-content:center;padding:0;color:#fff}
#af-reel-modal.open{display:flex}
#af-reel-panel{position:relative;width:100%;height:100dvh;max-height:100dvh;overflow:auto;background:#05070b;color:#fff;border-radius:0;padding:0 16px calc(16px + env(safe-area-inset-bottom));direction:rtl}
#af-reel-panel label{display:block;font-weight:800;margin:12px 0 6px}
#af-reel-panel input,#af-reel-panel textarea,#af-reel-panel select{width:100%;padding:12px;border:1px solid #ffffff30;border-radius:12px;background:#111827;color:#fff;font:inherit}
#af-reel-preview{display:block;width:100%;height:46dvh;object-fit:contain;background:#000;border-radius:16px;margin-top:10px}
#af-reel-heading{position:sticky;top:0;z-index:3;display:flex;justify-content:space-between;align-items:center;padding:calc(12px + env(safe-area-inset-top)) 0 12px;background:#05070b}
#af-reel-choose{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}
#af-reel-choose button{padding:14px 10px;border:1px solid #ffffff35;border-radius:14px;background:#17243a;color:#fff;font-weight:900}
#af-reel-filters{display:flex;gap:8px;overflow-x:auto;padding:8px 0 12px;scrollbar-width:none}
#af-reel-filters button{flex:0 0 auto;padding:8px 12px;border:1px solid #ffffff40;border-radius:999px;background:#17243a;color:#fff;font-size:12px;font-weight:800}
#af-reel-filters button.active{background:#d4af37;color:#071f45;border-color:#d4af37}
#af-reel-status{color:#cbd5e1;font-size:12px;text-align:center;margin:10px 0}
#af-reel-publish{width:100%;padding:14px;margin-top:14px;background:#071f45;color:#fff;border:0;border-radius:14px;font-weight:900}
.af-tiktok-card{position:relative!important;display:block!important;width:100%!important;height:100%!important;min-height:100%!important;max-height:none!important;flex:0 0 100%!important;overflow:hidden!important;scroll-snap-align:start!important;background:#000!important;color:#fff!important}
.af-tiktok-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.af-tiktok-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,#0008 0%,transparent 18%,transparent 54%,#000b 100%)}
.af-tiktok-top{position:absolute;z-index:4;top:12px;left:0;right:0;display:flex;justify-content:center;gap:24px;color:#ffffffb8;font-weight:800;font-size:15px;text-shadow:0 1px 4px #000}
.af-tiktok-top strong{color:#fff;border-bottom:2px solid #b18b25;padding-bottom:7px}
.af-tiktok-side{position:absolute;z-index:5;right:10px;bottom:112px;display:flex;flex-direction:column;align-items:center;gap:13px}
.af-tiktok-action{width:50px;min-height:58px;border:0;background:transparent;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px;font-size:10px;font-weight:800;text-shadow:0 1px 3px #000;padding:0}
.af-tiktok-action-icon{width:40px;height:40px;display:grid;place-items:center;border:1px solid #ffffff55;border-radius:50%;background:rgba(8,19,36,.62);backdrop-filter:blur(10px);box-shadow:0 4px 14px #0005;transition:transform .18s ease,background .18s ease,border-color .18s ease}
.af-tiktok-action-icon svg{width:20px;height:20px;display:block;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.af-tiktok-action:active .af-tiktok-action-icon{transform:scale(.91)}
.af-tiktok-action small{font-size:10px;line-height:1.2;color:#fff;white-space:nowrap}
.af-tiktok-action[aria-pressed=true] .af-tiktok-action-icon{background:#d4af37;color:#071f45;border-color:#f3d77d}
.af-tiktok-meta{position:absolute;z-index:5;left:16px;right:78px;bottom:24px;color:white;text-align:right;text-shadow:0 1px 4px #000;direction:rtl}
.af-tiktok-author{font-size:15px;font-weight:900;margin-bottom:7px}
.af-tiktok-caption{font-size:14px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}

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
modal.innerHTML = `<section id="af-reel-panel" role="dialog" aria-modal="true" aria-label="رفع ريل"><div id="af-reel-heading"><h2 style="font-size:20px;font-weight:900">إنشاء ريل</h2><button id="af-reel-close" type="button" aria-label="إغلاق" style="font-size:24px;background:transparent;color:white;border:0">×</button></div><div id="af-reel-choose"><button id="af-reel-camera" type="button">◉ CAMERA · تصوير فيديو</button><button id="af-reel-gallery" type="button">▣ CREATE · من الاستديو</button></div><input id="af-reel-file" type="file" accept="video/*" hidden><input id="af-reel-camera-file" type="file" accept="video/*" capture="environment" hidden><video id="af-reel-preview" controls playsinline hidden></video><label>الفلاتر · 20 فقط</label><div id="af-reel-filters" aria-label="فلاتر الريلز"></div><label>وصف الريل</label><textarea id="af-reel-caption" rows="2" maxlength="1200" placeholder="اكتب وصف الفيديو..."></textarea><label>من يشاهد الريل؟</label><select id="af-reel-visibility"><option value="everyone">الجميع</option><option value="private">أنا فقط</option></select><p id="af-reel-status" role="status">صوّر فيديو أو اختار مقطعاً من الاستديو. الحد الأقصى 150 ميجابايت.</p><button id="af-reel-publish" type="button">نشر الريل</button></section>`;
document.body.append(modal);
const $ = selector => modal.querySelector(selector);
function openModal(){ modal.classList.add('open'); }
function closeModal(){ modal.classList.remove('open'); }
createButton.addEventListener('click', openModal);
$('#af-reel-close').addEventListener('click', closeModal);
modal.addEventListener('click', event => { if(event.target === modal) closeModal(); });
const filterPresets=[['طبيعي','none'],['دافئ','sepia(.22) saturate(1.2)'],['بارد','saturate(.85) hue-rotate(12deg)'],['سينما','contrast(1.18) saturate(.82)'],['ناعم','brightness(1.08) saturate(.9)'],['ذهبي','sepia(.35) saturate(1.3)'],['أبيض وأسود','grayscale(1)'],['حيوي','saturate(1.4)'],['هادئ','contrast(.9) brightness(1.04)'],['ليلي','brightness(.82) contrast(1.15)'],['وردي','sepia(.15) hue-rotate(310deg)'],['أزرق','hue-rotate(185deg) saturate(1.1)'],['قديم','sepia(.45) contrast(1.08)'],['مشرق','brightness(1.15)'],['درامي','contrast(1.3)'],['باهت','saturate(.65)'],['طبيعي+','saturate(1.12)'],['غروب','sepia(.25) hue-rotate(345deg)'],['ثلجي','saturate(.75) brightness(1.08)'],['داكن','brightness(.78)']];
let selectedFilter='none';
const filterBox=$('#af-reel-filters');
filterPresets.slice(0,20).forEach(([label,value])=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.classList.toggle('active',value===selectedFilter);button.addEventListener('click',()=>{selectedFilter=value;$('#af-reel-preview').style.filter=value;filterBox.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b===button));});filterBox.append(button);});
$('#af-reel-camera').addEventListener('click',()=>$('#af-reel-camera-file').click());
$('#af-reel-gallery').addEventListener('click',()=>$('#af-reel-file').click());
function acceptReelFile(file){if(!file)return;if(!file.type.startsWith('video/')||file.size>MAX_SIZE){$('#af-reel-status').textContent='نوع الفيديو غير مدعوم أو حجمه أكبر من 150 ميجابايت.';return;}state.selectedFile=file;if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);state.objectUrl=URL.createObjectURL(file);$('#af-reel-preview').src=state.objectUrl;$('#af-reel-preview').hidden=false;$('#af-reel-preview').style.filter=selectedFilter;$('#af-reel-status').textContent='تم اختيار الفيديو. راجع المعاينة ثم انشر.';}
$('#af-reel-file').addEventListener('change',()=>acceptReelFile($('#af-reel-file').files?.[0]));
$('#af-reel-camera-file').addEventListener('change',()=>acceptReelFile($('#af-reel-camera-file').files?.[0]));

function makeAction(symbol, label, onClick){
  const paths={
    'إعجاب':'<path d="M20.8 8.7c0 5.2-8.8 10.2-8.8 10.2S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.1a4.7 4.7 0 0 1 8.8 2.6Z"/>',
    'إلغاء الإعجاب':'<path d="M20.8 8.7c0 5.2-8.8 10.2-8.8 10.2S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.1a4.7 4.7 0 0 1 8.8 2.6Z" fill="currentColor"/>',
    'تعليقات':'<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-9.5A7.5 7.5 0 0 1 10.5 4H12a8 8 0 0 1 8 7.5Z"/><path d="M8 11h8M8 14.5h5"/>',
    'إعادة النشر':'<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    'مشاركة':'<path d="M12 16V3"/><path d="m7 8 5-5 5 5"/><path d="M5 13v7h14v-7"/>',
    'حفظ':'<path d="M6 3.5h12v17l-6-4-6 4z"/>',
    'محفوظ':'<path d="M6 3.5h12v17l-6-4-6 4z" fill="currentColor"/>'
  };
  const button=document.createElement('button');button.type='button';button.className='af-tiktok-action';button.setAttribute('aria-label',label);if(['إعجاب','إلغاء الإعجاب','إعادة النشر','حفظ','محفوظ'].includes(label))button.setAttribute('data-afrodar-haptic','8');
  const wrap=document.createElement('span');wrap.className='af-tiktok-action-icon';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.innerHTML=paths[label]||'<circle cx="12" cy="12" r="8"/>';
  wrap.append(svg);const text=document.createElement('small');text.textContent=label;button.append(wrap,text);button.addEventListener('click',onClick);return button;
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
  state.reposts.clear(); state.saves.clear();
  if (!ids.length) return;

  // Fetch counts only; never download every like/comment just to draw the feed.
  const countResults = await Promise.all(ids.map(reelId =>
    supabase.from('reel_likes').select('id', { count: 'exact', head: true }).eq('reel_id', reelId)
  ));
  const failedCount = countResults.find(result => result.error);
  if (failedCount) throw failedCount.error;

  const [myLikesResult, repostsResult, savesResult] = await Promise.all([
    state.userId
      ? supabase.from('reel_likes').select('reel_id').eq('user_id', state.userId).in('reel_id', ids)
      : Promise.resolve({data:[],error:null}),
    state.userId
      ? supabase.from('reel_reposts').select('reel_id').eq('user_id',state.userId).in('reel_id',ids)
      : Promise.resolve({data:[],error:null}),
    state.userId
      ? supabase.from('reel_saves').select('reel_id').eq('user_id',state.userId).in('reel_id',ids)
      : Promise.resolve({data:[],error:null})
  ]);
  if (myLikesResult.error) throw myLikesResult.error;
  if (repostsResult.error) throw repostsResult.error;
  if (savesResult.error) throw savesResult.error;

  ids.forEach((id,index) => state.likes.set(id, {
    count: countResults[index].count || 0,
    liked: false
  }));
  for(const row of myLikesResult.data||[]) {
    const current=state.likes.get(row.reel_id);
    if(current) current.liked=true;
  }
  for(const row of repostsResult.data||[]) state.reposts.set(row.reel_id,true);
  for(const row of savesResult.data||[]) state.saves.add(row.reel_id);
}

function renderComments(card, reel, countNode){
  card.querySelector('.af-reel-comments')?.remove();
  const panel = document.createElement('section'); panel.className = 'af-reel-comments'; panel.setAttribute('data-afrodar-sheet','');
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
  list.textContent='جارٍ تحميل التعليقات…';
  supabase.from('reel_comments')
    .select('id,reel_id,user_id,content,created_at')
    .eq('reel_id',reel.id)
    .order('created_at',{ascending:true})
    .limit(50)
    .then(({data,error})=>{
      if(error) throw error;
      state.comments.set(reel.id,(data||[]).map(item=>({...item,name:item.user_id===state.userId?state.userName:'مستخدم أفرو دار'})));
      draw();
    })
    .catch(error=>{
      console.error('[Afrodar reels] comments load failed',error);
      list.textContent='تعذّر تحميل التعليقات. حاول تاني.';
    });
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
  video.muted = !state.audioEnabled;
  video.defaultMuted = !state.audioEnabled;
  video.preload = 'none';
  video.setAttribute('webkit-playsinline','');
  video.setAttribute('playsinline','');
  video.addEventListener('click',()=>{
    if(!state.audioEnabled){
      state.audioEnabled = true;
      for(const otherVideo of state.videos.values()) otherVideo.muted = false;
      video.muted = false;
      video.play().then(()=>showToast('تم تشغيل صوت الريلز.')).catch(error=>{
        console.warn('[Afrodar reels] audio playback needs another tap:',error);
        showToast('المس الفيديو مرة تانية لتشغيل الصوت.');
      });
      return;
    }
    if(video.paused) video.play().catch(()=>{});
    else video.pause();
  });
  const shade = document.createElement('div');
  shade.className = 'af-tiktok-shade';

  const actions = document.createElement('div');
  actions.className = 'af-tiktok-side';
  const initialLike = state.likes.get(reel.id) || { count: 0, liked: false };
  let liked = initialLike.liked; let likeCount = initialLike.count;
  const like = makeAction(liked?'♥':'♡',liked?'إلغاء الإعجاب':'إعجاب',async()=>{
    if(!state.userId){showToast('سجّل الدخول عشان تقدر تعمل إعجاب.');return;}
    if(like.disabled)return;
    const previous={liked,likeCount};
    liked=!liked;
    likeCount=Math.max(0,likeCount+(liked?1:-1));
    state.likes.set(reel.id,{count:likeCount,liked});
    like.setAttribute('aria-pressed',String(liked));
    like.firstChild.style.color=liked?'#ff4b6e':'#fff';
    like.lastChild.textContent=likeCount.toLocaleString('en-US')+' إعجاب';
    like.disabled=true;
    try{
      if(liked){
        const {error}=await supabase.from('reel_likes').insert({reel_id:reel.id,user_id:state.userId});
        if(error&&error.code!=='23505')throw error;
      }else{
        const {error}=await supabase.from('reel_likes').delete().eq('reel_id',reel.id).eq('user_id',state.userId);
        if(error)throw error;
      }
    }catch(error){
      liked=previous.liked;likeCount=previous.likeCount;
      state.likes.set(reel.id,{count:likeCount,liked});
      like.setAttribute('aria-pressed',String(liked));
      like.firstChild.style.color=liked?'#ff4b6e':'#fff';
      like.lastChild.textContent=likeCount.toLocaleString('en-US')+' إعجاب';
      console.error('[Afrodar reels] like failed',error);showToast('تعذّر حفظ الإعجاب. رجعنا الحالة زي ما كانت.');
    }finally{like.disabled=false;}
  });
  like.lastChild.textContent=likeCount.toLocaleString('en-US')+' إعجاب'; like.setAttribute('aria-pressed',String(liked)); like.firstChild.style.color=liked?'#ff4b6e':'#fff';
  const comments = makeAction('▢','تعليقات',()=>renderComments(card,reel,comments.lastChild));
  comments.lastChild.textContent=(state.comments.get(reel.id)||[]).length.toLocaleString('en-US')+' تعليق';
  const reposted=state.reposts.has(reel.id);
  let repostCount=reposted?1:0;
  const repost=makeAction('🔁','إعادة النشر',async()=>{
    if(!state.userId){showToast('سجّل الدخول عشان تعيد نشر الريل.');return;}
    if(repost.disabled)return;
    const wasReposted=state.reposts.has(reel.id);
    const nextReposted=!wasReposted;
    if(nextReposted)state.reposts.set(reel.id,true);else state.reposts.delete(reel.id);
    repost.lastChild.textContent=nextReposted?'تمت إعادة النشر':'إعادة النشر';
    repost.disabled=true;
    try{
      if(nextReposted){
        const {error}=await supabase.from('reel_reposts').insert({reel_id:reel.id,user_id:state.userId});
        if(error&&error.code!=='23505')throw error;
      }else{
        const {error}=await supabase.from('reel_reposts').delete().eq('reel_id',reel.id).eq('user_id',state.userId);
        if(error)throw error;
      }
      showToast(nextReposted?'أعدت نشر الريل.':'تم إلغاء إعادة النشر.');
    }catch(error){
      if(wasReposted)state.reposts.set(reel.id,true);else state.reposts.delete(reel.id);
      repost.lastChild.textContent=wasReposted?'تمت إعادة النشر':'إعادة النشر';
      console.error('[Afrodar reels] repost failed',error);showToast('تعذّرت إعادة النشر. رجعنا الحالة زي ما كانت.');
    }finally{repost.disabled=false;}
  });
  const share=makeAction('➤','مشاركة',()=>openShareSheet(reel));
  const saved=state.saves.has(reel.id);
  const save=makeAction(saved?'🔖':'♧','حفظ',async()=>{
    if(!state.userId){showToast('سجّل الدخول عشان تحفظ الريل.');return;}
    if(save.disabled)return;
    const wasSaved=state.saves.has(reel.id);
    const nextSaved=!wasSaved;
    if(nextSaved)state.saves.add(reel.id);else state.saves.delete(reel.id);
    save.firstChild.textContent=nextSaved?'🔖':'♧';
    save.lastChild.textContent=nextSaved?'محفوظ':'حفظ';
    save.disabled=true;
    try{
      if(nextSaved){
        const {error}=await supabase.from('reel_saves').insert({reel_id:reel.id,user_id:state.userId});
        if(error&&error.code!=='23505')throw error;
      }else{
        const {error}=await supabase.from('reel_saves').delete().eq('reel_id',reel.id).eq('user_id',state.userId);
        if(error)throw error;
      }
      showToast(nextSaved?'تم حفظ الريل.':'تم إلغاء الحفظ.');
    }catch(error){
      if(wasSaved)state.saves.add(reel.id);else state.saves.delete(reel.id);
      save.firstChild.textContent=wasSaved?'🔖':'♧';
      save.lastChild.textContent=wasSaved?'محفوظ':'حفظ';
      console.error('[Afrodar reels] save failed',error);showToast('تعذّر حفظ الريل. رجعنا الحالة زي ما كانت.');
    }finally{save.disabled=false;}
  });
  actions.append(like,comments,repost,share,save);

  const meta = document.createElement('div');
  meta.className = 'af-tiktok-meta';
  const author = document.createElement('div');
  author.className = 'af-tiktok-author';
  author.textContent = '@' + (reel.name || 'مستخدم أفرو دار').replace(/^@/,'');
  const caption = document.createElement('div');
  caption.className = 'af-tiktok-caption';
  caption.textContent = reel.caption || '';
  meta.append(author,caption);
  card.append(video,shade,actions,meta);
  state.feed.append(card);
  state.videos.set(card,video);
  if(state.observer) state.observer.observe(card);
}

function openShareSheet(reel){
  document.getElementById('af-reel-share-sheet')?.remove();
  const sheet=document.createElement('div');sheet.id='af-reel-share-sheet';
  sheet.style.cssText='position:fixed;inset:0;z-index:160;background:#0009;display:flex;align-items:flex-end;justify-content:center;padding:12px';
  const panel=document.createElement('section');panel.dir='rtl';panel.setAttribute('data-afrodar-sheet','');
  panel.style.cssText='width:min(100%,520px);max-height:70dvh;overflow:auto;background:#fff;color:#10233f;border-radius:22px 22px 14px 14px;padding:18px';
  const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;justify-content:space-between;font-weight:900;font-size:18px;margin-bottom:14px';
  const title=document.createElement('span');title.textContent='مشاركة الريل';
  const close=document.createElement('button');close.type='button';close.textContent='×';close.style.cssText='border:0;background:#eef1f5;border-radius:50%;width:34px;height:34px;font-size:22px';
  close.onclick=()=>sheet.remove();head.append(title,close);
  const external=document.createElement('button');external.type='button';external.textContent='✈ مشاركة عبر التطبيقات الأخرى';external.style.cssText='width:100%;padding:13px;border:0;border-radius:13px;background:#10284f;color:white;font-weight:900;margin-bottom:12px';
  external.onclick=async()=>{try{if(navigator.share)await navigator.share({title:'ريل من أفرو دار',text:reel.caption||'شاهد هذا الريل',url:reel.url});else if(navigator.clipboard){await navigator.clipboard.writeText(reel.url);showToast('تم نسخ رابط الريل.');}else showToast('المشاركة غير مدعومة في المتصفح.');}catch(error){if(error?.name!=='AbortError')showToast('تعذّرت المشاركة حالياً.');}};
  const chatTitle=document.createElement('p');chatTitle.textContent='إرسال إلى دردشات أفرو دار';chatTitle.style.cssText='font-weight:900;margin:12px 0 8px';
  const list=document.createElement('div');list.style.cssText='display:flex;flex-direction:column;gap:8px';
  panel.append(head,external,chatTitle,list);sheet.append(panel);sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.remove();});document.body.append(sheet);
  if(!window.AfrodarMessaging){list.textContent='خدمة الدردشات غير متاحة حالياً.';return;}
  list.replaceChildren();
  for(let index=0;index<3;index++){const placeholder=document.createElement('div');placeholder.className='af-skeleton af-skeleton-line';placeholder.style.cssText='height:48px;margin:0;border-radius:12px';placeholder.setAttribute('aria-hidden','true');list.append(placeholder);}
  window.AfrodarMessaging.listConversations().then(rows=>{
    list.replaceChildren();
    if(!rows.length){list.textContent='ما عندك دردشات لسه.';return;}
    rows.forEach(conversation=>{
      const item=document.createElement('button');item.type='button';item.textContent='💬 '+conversation.name;
      item.style.cssText='width:100%;text-align:right;padding:12px;border:1px solid #e1e6ee;border-radius:12px;background:#f8fafc;color:#10233f;font-weight:800';
      item.onclick=async()=>{item.disabled=true;try{await window.AfrodarMessaging.sendMessage(conversation.id,(reel.caption?reel.caption+'\n':'')+'شاهد هذا الريل من أفرو دار: '+reel.url);window.dispatchEvent(new Event('afrodar:messages-changed'));sheet.remove();showToast('تم إرسال الريل إلى '+conversation.name);}catch(error){item.disabled=false;showToast(error?.message||'تعذّر إرسال الريل.');}};
      list.append(item);
    });
  }).catch(error=>{list.textContent=error?.message||'تعذّر تحميل المحادثات.';});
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
        video.muted = !state.audioEnabled;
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
  const file=state.selectedFile || $('#af-reel-file').files?.[0] || $('#af-reel-camera-file').files?.[0],status=$('#af-reel-status'),publish=$('#af-reel-publish');
  if(!file){status.textContent='اختار فيديو أولاً.';return;}
  if(!supabase || !afrodarAuth.isConfigured){status.textContent='الاتصال بقاعدة البيانات غير متاح.';return;}
  publish.disabled=true;publish.textContent='جاري رفع الفيديو…';
  try{
    const session=await afrodarAuth.getSession();
    if(!session?.user) throw new Error('سجّل الدخول أولاً.');
    if(file.size>MAX_SIZE || !file.type.startsWith('video/')) throw new Error('نوع الفيديو أو حجمه غير مقبول.');
    const ext=(file.name.split('.').pop()||'mp4').toLowerCase().replace(/[^a-z0-9]/g,'')||'mp4';
    const path=session.user.id+'/'+crypto.randomUUID()+'.'+ext;
    const upload=await supabase.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false});
    if(upload.error) throw upload.error;
    const insert=await supabase.from('reels').insert({user_id:session.user.id,video_path:path,caption:$('#af-reel-caption').value.trim(),visibility:$('#af-reel-visibility').value,status:'published',mime_type:file.type,file_size_bytes:file.size}).select('id,video_path,caption').single();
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
    $('#af-reel-camera-file').value='';
    state.selectedFile=null;
    $('#af-reel-caption').value='';
    $('#af-reel-preview').hidden=true;
    if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);
    state.objectUrl=null;
    setTimeout(closeModal,700);
  }catch(error){console.error(error);status.textContent=error.message||'تعذر نشر الريل.';}
  finally{publish.disabled=false;publish.textContent='نشر الريل';}
});
