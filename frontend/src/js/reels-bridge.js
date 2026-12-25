import { supabase, afrodarAuth } from './data/supabase-client.js';

const BUCKET = 'reels';
const MAX_SIZE = 150 * 1024 * 1024;
const state = { feed: null, loaded: false, observer: null, videos: new Map(), objectUrl: null, userId: null, userName: 'مستخدم أفرو دار', likes: new Map(), comments: new Map(), tab: 'for-you', reels: [], followingIds: new Set() };

const style = document.createElement('style');
style.textContent = `
#af-create-reel{position:fixed;z-index:85;bottom:calc(88px + env(safe-area-inset-bottom));left:16px;background:#b18b25;color:#071f45;border:0;border-radius:999px;padding:12px 17px;font-weight:900;box-shadow:0 8px 25px #0006;display:none}
#af-reel-modal{position:fixed;inset:0;z-index:120;background:#000b;display:none;align-items:flex-end;justify-content:center;padding:12px}
#af-reel-modal.open{display:flex}
#af-reel-panel{width:min(100%,520px);max-height:92dvh;overflow:auto;background:#fff;color:#071f45;border-radius:24px;padding:20px;direction:rtl}
#af-reel-panel label{display:block;font-weight:800;margin:12px 0 6px}
#af-reel-panel input,#af-reel-panel textarea,#af-reel-panel select{width:100%;padding:12px;border:1px solid #dbe2ea;border-radius:12px;background:white;color:#071f45;font:inherit}
#af-reel-preview{width:100%;max-height:36dvh;object-fit:contain;background:#000;border-radius:14px;margin-top:10px}
#af-reel-publish{width:100%;padding:14px;margin-top:14px;background:#071f45;color:#fff;border:0;border-radius:14px;font-weight:900}
.af-tiktok-card{position:relative!important;display:block!important;width:100%!important;height:100%!important;min-height:100%!important;max-height:none!important;flex:0 0 100%!important;overflow:hidden!important;scroll-snap-align:start!important;background:#000!important;color:#fff!important}
.af-tiktok-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.af-tiktok-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,#0008 0%,transparent 18%,transparent 54%,#000b 100%)}
.af-tiktok-top{position:absolute;z-index:4;top:12px;left:0;right:0;display:flex;justify-content:center;gap:24px;color:#ffffffb8;font-weight:800;font-size:15px;text-shadow:0 1px 4px #000}
.af-tiktok-top strong{color:#fff;border-bottom:2px solid #b18b25;padding-bottom:7px}
.af-tiktok-tabs{position:sticky;top:0;z-index:10;display:flex;justify-content:center;align-items:center;gap:28px;height:42px;margin-bottom:-42px;pointer-events:none;background:linear-gradient(180deg,#0008,transparent)}
.af-tiktok-tab{pointer-events:auto;border:0;background:transparent;color:#ffffffb8;padding:7px 2px;font:inherit;font-size:15px;font-weight:900;text-shadow:0 1px 4px #000}
.af-tiktok-tab[aria-selected=true]{color:#fff;border-bottom:2px solid #b18b25}
.af-tiktok-author-row{display:flex;align-items:center;justify-content:flex-start;gap:12px;margin-bottom:7px}
.af-tiktok-author{font-size:15px;font-weight:900;margin:0}
.af-tiktok-follow{border:1px solid #d6b66b;border-radius:999px;padding:4px 12px;background:#b18b25;color:#071f45;font-size:12px;font-weight:900;white-space:nowrap}
.af-tiktok-follow.is-following{background:#071f45;color:#fff;border-color:#ffffffa6}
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
modal.innerHTML = `<section id="af-reel-panel" role="dialog" aria-modal="true"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:20px;font-weight:900">إنشاء ريل جديد</h2><button id="af-reel-close" type="button" aria-label="إغلاق">✕</button></div><label>اختار فيديو من الاستديو</label><input id="af-reel-file" type="file" accept="video/*"><video id="af-reel-preview" controls playsinline hidden></video><label>وصف الريل</label><textarea id="af-reel-caption" rows="3" maxlength="1200" placeholder="اكتب وصف الفيديو..."></textarea><label>من يشاهد الريل؟</label><select id="af-reel-visibility"><option value="everyone">الجميع</option><option value="private">أنا فقط</option></select><p id="af-reel-status" role="status">MP4 أو WebM أو MOV · الحد الأقصى 150 ميجابايت.</p><button id="af-reel-publish" type="button">نشر الريل</button></section>`;
document.body.append(modal);
const $ = selector => modal.querySelector(selector);
function openModal(){ modal.classList.add('open'); }
function closeModal(){ modal.classList.remove('open'); }
createButton.addEventListener('click', openModal);
$('#af-reel-close').addEventListener('click', closeModal);
modal.addEventListener('click', event => { if(event.target === modal) closeModal(); });
$('#af-reel-file').addEventListener('change', () => {
  const file = $('#af-reel-file').files?.[0];
  if(state.objectUrl) URL.revokeObjectURL(state.objectUrl);
  state.objectUrl = null;
  if(!file) return;
  if(!file.type.startsWith('video/') || file.size > MAX_SIZE){
    $('#af-reel-status').textContent = 'نوع الفيديو غير مدعوم أو حجمه أكبر من 150 ميجابايت.';
    $('#af-reel-file').value = '';
    return;
  }
  state.objectUrl = URL.createObjectURL(file);
  $('#af-reel-preview').src = state.objectUrl;
  $('#af-reel-preview').hidden = false;
  $('#af-reel-status').textContent = 'تم اختيار الفيديو. راجع المعاينة ثم انشر.';
});

function renderTabs(){
  if(!state.feed) return;
  let tabs=state.feed.querySelector('.af-tiktok-tabs');
  if(!tabs){
    tabs=document.createElement('nav');
    tabs.className='af-tiktok-tabs';
    tabs.setAttribute('aria-label','تبويبات الريلز');
    tabs.innerHTML='<button type="button" class="af-tiktok-tab" data-af-tab="following">أتابع</button><button type="button" class="af-tiktok-tab" data-af-tab="for-you">لك</button>';
    state.feed.prepend(tabs);
    tabs.querySelectorAll('[data-af-tab]').forEach(button=>button.addEventListener('click',()=>{
      state.tab=button.dataset.afTab;
      updateTabs();
      renderActiveFeed();
    }));
  }
  updateTabs();
}
function updateTabs(){
  state.feed?.querySelectorAll('[data-af-tab]').forEach(button=>{
    button.setAttribute('aria-selected',String(button.dataset.afTab===state.tab));
  });
}
function renderActiveFeed(){
  if(!state.feed) return;
  state.feed.querySelectorAll('[data-af-reel],[data-af-empty]').forEach(node=>node.remove());
  state.videos.clear();
  const visible=state.tab==='following'
    ? state.reels.filter(reel=>state.followingIds.has(reel.user_id))
    : state.reels;
  if(!visible.length){
    showEmpty(state.tab==='following'
      ? (state.userId?'لسه ما في فيديوهات من الحسابات البتتابعها. تابع حسابات جديدة عشان تظهر هنا.':'سجّل الدخول عشان تشوف فيديوهات الحسابات البتتابعها.')
      : 'أول فيديوهات المنصة حتظهر هنا. ارفع أول ريل وابدأ شارك لحظاتك.');
    return;
  }
  for(const reel of visible) addReel(reel);
}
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
  video.preload = 'metadata';
  video.setAttribute('webkit-playsinline','');
  video.addEventListener('click',()=>{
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
  const authorRow = document.createElement('div');
  authorRow.className = 'af-tiktok-author-row';
  const author = document.createElement('div');
  author.className = 'af-tiktok-author';
  author.textContent = '@' + (reel.username || reel.name || 'مستخدم أفرو دار').replace(/^@/,'');
  if(reel.user_id && reel.user_id!==state.userId){
    const follow=document.createElement('button');
    follow.type='button';
    follow.className='af-tiktok-follow';
    const syncFollow=()=>{
      const active=state.followingIds.has(reel.user_id);
      follow.textContent=active?'متابَع':'＋ متابعة';
      follow.classList.toggle('is-following',active);
      follow.setAttribute('aria-pressed',String(active));
    };
    syncFollow();
    follow.addEventListener('click',async()=>{
      if(!state.userId){showToast('سجّل الدخول عشان تتابع الحسابات.');return;}
      follow.disabled=true;
      try{
        if(state.followingIds.has(reel.user_id)){
          const {error}=await supabase.from('profile_follows').delete().eq('follower_user_id',state.userId).eq('followed_user_id',reel.user_id);
          if(error)throw error;
          state.followingIds.delete(reel.user_id);
          showToast('تم إلغاء المتابعة.');
        }else{
          const {error}=await supabase.from('profile_follows').upsert({follower_user_id:state.userId,followed_user_id:reel.user_id},{onConflict:'follower_user_id,followed_user_id',ignoreDuplicates:true});
          if(error)throw error;
          state.followingIds.add(reel.user_id);
          showToast('بدأت متابعة الحساب.');
        }
        syncFollow();
        if(state.tab==='following') renderActiveFeed();
      }catch(error){
        console.error('[Afrodar reels] follow failed',error);
        showToast(error?.message||'تعذّرت المتابعة حالياً. حاول تاني.');
      }finally{follow.disabled=false;}
    });
    authorRow.append(author,follow);
  }else authorRow.append(author);
  const caption = document.createElement('div');
  caption.className = 'af-tiktok-caption';
  caption.textContent = reel.caption || '';
  const audio = document.createElement('div');
  audio.className = 'af-tiktok-sound';
  audio.textContent = '♫ الصوت الأصلي · أفرو دار';
  meta.append(authorRow,caption,audio);
  card.append(video,shade,actions,meta);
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
  const tabs=state.feed.querySelector('.af-tiktok-tabs');
  state.feed.replaceChildren();
  if(tabs) state.feed.append(tabs);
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
  state.reels=[];
  state.followingIds.clear();
  renderTabs();
  if(!supabase){
    showEmpty('خدمة الفيديو غير متصلة حالياً. حدّث التطبيق أو أعد المحاولة بعد استعادة الاتصال.');
    showToast('تعذر الاتصال بخدمة الريلز.');
    return;
  }
  try{
    const {data,error}=await supabase.from('reels').select('id,user_id,video_path,caption').eq('status','published').eq('visibility','everyone').order('created_at',{ascending:false}).limit(50);
    if(error) throw error;
    if(!data?.length){showEmpty();return;}
    const rows=[];
    for(const item of data){
      const url=supabase.storage.from(BUCKET).getPublicUrl(item.video_path).data.publicUrl;
      let name='مستخدم أفرو دار';
      let username='';
      try{const {data:profile}=await supabase.from('profiles').select('display_name,username').eq('id',item.user_id).maybeSingle();if(profile?.display_name)name=profile.display_name;username=profile?.username||'';}catch{}
      rows.push({id:item.id,user_id:item.user_id,url,caption:item.caption,name,username});
    }
    await loadEngagement(rows);
    if(state.userId){
      const {data:followRows,error:followError}=await supabase.from('profile_follows').select('followed_user_id').eq('follower_user_id',state.userId);
      if(followError) throw followError;
      state.followingIds=new Set((followRows||[]).map(row=>row.followed_user_id));
    }
    state.reels=rows;
    renderActiveFeed();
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
  const file=$('#af-reel-file').files?.[0],status=$('#af-reel-status'),publish=$('#af-reel-publish');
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
    let name='مستخدم أفرو دار',username='';
    try{const {data:profile}=await supabase.from('profiles').select('display_name,username').eq('id',session.user.id).maybeSingle();if(profile?.display_name)name=profile.display_name;username=profile?.username||'';}catch{}
    if(state.feed){
      state.feed.querySelector('[data-af-empty]')?.remove();
      const created={id:insert.data.id,user_id:session.user.id,url,caption:insert.data.caption,name,username};
      state.reels.unshift(created);
      if(state.tab==='for-you') addReel(created);
      const first=state.feed.querySelector('[data-af-reel]');
      if(first)state.feed.scrollTo({top:0,behavior:'smooth'});
    }
    status.textContent='تم نشر الريل بنجاح.';
    $('#af-reel-file').value='';
    $('#af-reel-caption').value='';
    $('#af-reel-preview').hidden=true;
    if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);
    state.objectUrl=null;
    setTimeout(closeModal,700);
  }catch(error){console.error(error);status.textContent=error.message||'تعذر نشر الريل.';}
  finally{publish.disabled=false;publish.textContent='نشر الريل';}
});
