import { supabase } from './data/supabase-client.js';

const RTC_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};
const CALL_TIMEOUT_MS = 45_000;
let userId = null;
let incomingChannel = null;
let activeCall = null;
let incomingCallId = null;

const $ = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (key === 'text') node.textContent = value;
    else if (key === 'class') node.className = value;
    else if (key === 'style') Object.assign(node.style, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value !== undefined && value !== null) node.setAttribute(key, String(value));
  });
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
};

function addStyles() {
  if (document.getElementById('afrodar-call-styles')) return;
  const style = $('style', { id: 'afrodar-call-styles' });
  style.textContent = `
    .af-call-layer{position:fixed;inset:0;z-index:99999;background:#07111f;color:#fff;display:flex;align-items:center;justify-content:center;padding:env(safe-area-inset-top) 18px env(safe-area-inset-bottom);font-family:inherit}
    .af-call-panel{width:min(100%,460px);min-height:min(760px,92dvh);display:flex;flex-direction:column;align-items:center;text-align:center;position:relative}
    .af-call-label{font-size:12px;font-weight:800;color:#a5c7e8;background:#ffffff16;border-radius:30px;padding:8px 14px;margin-top:18px}
    .af-call-name{font-size:25px;font-weight:900;margin:18px 0 6px;overflow-wrap:anywhere}
    .af-call-status{font-size:14px;color:#a9c7e6;font-weight:700;min-height:24px}
    .af-call-avatar{width:116px;height:116px;border-radius:50%;background:linear-gradient(135deg,#0ea5e9,#2563eb);display:grid;place-items:center;font-size:42px;font-weight:900;margin-top:56px;box-shadow:0 18px 50px #0008}
    .af-call-video{width:100%;max-height:54dvh;object-fit:cover;background:#000;border-radius:22px;margin-top:22px}
    .af-call-local{position:absolute;right:8px;top:88px;width:104px;height:142px;object-fit:cover;background:#111;border:2px solid #ffffff80;border-radius:14px;z-index:2}
    .af-call-actions{display:flex;align-items:center;justify-content:center;gap:16px;margin-top:auto;padding:38px 0 22px;flex-wrap:wrap}
    .af-call-btn{border:0;border-radius:50%;width:58px;height:58px;font-size:22px;font-weight:900;color:white;background:#ffffff20;box-shadow:0 6px 20px #0004}
    .af-call-btn:disabled{opacity:.45}
    .af-call-btn.end{background:#dc2626;width:66px;height:66px}
    .af-call-btn.accept{background:#16a34a;width:66px;height:66px}
    .af-call-error{color:#fecaca;font-size:13px;max-width:340px;margin-top:12px}
  `;
  document.head.append(style);
}

function button(label, className, onClick, aria) {
  return $('button', { type: 'button', class: 'af-call-btn ' + (className || ''), text: label, onclick: onClick, 'aria-label': aria || label });
}

function showLayer({ name, type, status, incoming = false }) {
  addStyles();
  document.getElementById('afrodar-call-layer')?.remove();
  const layer = $('div', { id: 'afrodar-call-layer', class: 'af-call-layer', role: 'dialog', 'aria-modal': 'true', 'aria-label': type === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية' });
  const panel = $('div', { class: 'af-call-panel' });
  const label = $('div', { class: 'af-call-label', text: type === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية' });
  const avatar = $('div', { class: 'af-call-avatar', text: (name || '؟').slice(0, 1) });
  const title = $('div', { class: 'af-call-name', text: name || 'مستخدم أفرو دار' });
  const state = $('div', { class: 'af-call-status', text: status || '' });
  const error = $('div', { class: 'af-call-error', text: '' });
  const remoteVideo = $('video', { class: 'af-call-video', autoplay: true, playsinline: true, hidden: true });
  const localVideo = $('video', { class: 'af-call-local', autoplay: true, playsinline: true, muted: true, hidden: true });
  const remoteAudio = $('audio', { autoplay: true, playsinline: true, hidden: true });
  const actions = $('div', { class: 'af-call-actions' });
  panel.append(label, avatar, title, state, remoteVideo, localVideo, remoteAudio, error, actions);
  layer.append(panel);
  document.body.append(layer);
  return { layer, panel, avatar, state, error, remoteVideo, localVideo, remoteAudio, actions };
}

function setStatus(call, value) {
  if (call?.ui?.state) call.ui.state.textContent = value;
}
function setError(call, value) {
  if (call?.ui?.error) call.ui.error.textContent = value || '';
}
function cleanupCall(call, message = 'انتهت المكالمة') {
  if (!call || call.cleaned) return;
  call.cleaned = true;
  clearTimeout(call.timeout);
  clearInterval(call.clock);
  try { call.pc?.close(); } catch {}
  for (const track of call.localStream?.getTracks?.() || []) track.stop();
  if (call.signalChannel) void supabase.removeChannel(call.signalChannel);
  if (call.stateChannel) void supabase.removeChannel(call.stateChannel);
  if (call.ui?.layer?.isConnected) {
    setStatus(call, message);
    window.setTimeout(() => call.ui?.layer?.remove(), 900);
  }
  if (activeCall?.id === call.id) activeCall = null;
  if (incomingCallId === call.id) incomingCallId = null;
}
async function subscribeReady(channel) {
  await new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('تعذّر الاتصال بخدمة المكالمات. تحقق من الإنترنت وحاول مجدداً.')), 12_000);
    channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') {
        clearTimeout(timeout);
        resolve();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        clearTimeout(timeout);
        reject(error || new Error('تعذّر فتح قناة الاتصال.'));
      }
    });
  });
}
async function getLocalMedia(type) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('المتصفح لا يدعم تشغيل المايك والكاميرا. افتح أفرو دار من اتصال آمن HTTPS.');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: type === 'video' ? { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } } : false,
    });
  } catch (error) {
    if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
      throw new Error(type === 'video' ? 'اسمح لأفرو دار باستخدام المايك والكاميرا من إعدادات المتصفح.' : 'اسمح لأفرو دار باستخدام المايك من إعدادات المتصفح.');
    }
    if (error?.name === 'NotFoundError') throw new Error('ما لقينا مايك أو كاميرا متاحة في الجهاز.');
    if (error?.name === 'NotReadableError') throw new Error('المايك أو الكاميرا مستخدمة في تطبيق تاني. اقفل التطبيق التاني وحاول.');
    throw error;
  }
}
function attachMedia(call, stream) {
  const hasVideo = call.type === 'video';
  if (hasVideo) {
    call.ui.remoteVideo.hidden = false;
    call.ui.localVideo.hidden = false;
    call.ui.avatar.hidden = true;
    call.ui.remoteVideo.srcObject = stream;
    call.ui.localVideo.srcObject = call.localStream;
    call.ui.remoteVideo.play().catch(() => {});
    call.ui.localVideo.play().catch(() => {});
  } else {
    call.ui.remoteAudio.srcObject = stream;
    call.ui.remoteAudio.play().catch(() => {});
  }
}
function renderControls(call, incoming = false) {
  call.ui.actions.replaceChildren();
  if (incoming) {
    call.ui.actions.append(
      button('✕', 'end', () => rejectIncoming(call), 'رفض المكالمة'),
      button('✓', 'accept', () => acceptIncoming(call), 'قبول المكالمة'),
    );
    return;
  }
  const mic = button('🎙', '', () => {
    const track = call.localStream?.getAudioTracks?.()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    mic.textContent = track.enabled ? '🎙' : '🔇';
    mic.setAttribute('aria-label', track.enabled ? 'كتم المايك' : 'تشغيل المايك');
  }, 'كتم المايك');
  call.ui.actions.append(mic);
  if (call.type === 'video') {
    const camera = button('📷', '', () => {
      const track = call.localStream?.getVideoTracks?.()[0];
      if (!track) return;
      track.enabled = !track.enabled;
      camera.textContent = track.enabled ? '📷' : '🚫';
      camera.setAttribute('aria-label', track.enabled ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا');
    }, 'إيقاف الكاميرا');
    const flip = button('↻', '', () => switchCamera(call), 'تبديل الكاميرا');
    call.ui.actions.append(camera, flip);
  }
  call.ui.actions.append(button('☎', 'end', () => endCall(call), 'إنهاء المكالمة'));
}
async function switchCamera(call) {
  try {
    const oldTrack = call.localStream?.getVideoTracks?.()[0];
    if (!oldTrack) return;
    const current = oldTrack.getSettings?.().facingMode || 'user';
    const next = current === 'environment' ? 'user' : 'environment';
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: next } }, audio: false });
    const newTrack = stream.getVideoTracks()[0];
    const sender = call.pc.getSenders().find(item => item.track?.kind === 'video');
    if (sender) await sender.replaceTrack(newTrack);
    oldTrack.stop();
    call.localStream.removeTrack(oldTrack);
    call.localStream.addTrack(newTrack);
    call.ui.localVideo.srcObject = call.localStream;
  } catch (error) {
    setError(call, 'تعذّر تبديل الكاميرا: ' + (error?.message || 'حاول مرة تانية.'));
  }
}
async function makePeer(call) {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  call.pc = pc;
  call.pendingCandidates = [];
  call.remoteDescriptionReady = false;
  for (const track of call.localStream.getTracks()) pc.addTrack(track, call.localStream);
  pc.ontrack = event => {
    const stream = event.streams?.[0] || new MediaStream([event.track]);
    attachMedia(call, stream);
    setStatus(call, 'المكالمة متصلة');
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') setStatus(call, 'المكالمة متصلة');
    if (['failed','disconnected'].includes(pc.connectionState)) setStatus(call, 'الاتصال ضعيف أو انقطع. جاري محاولة الاستعادة...');
    if (pc.connectionState === 'closed' && !call.cleaned) cleanupCall(call);
  };
  pc.onicecandidate = async event => {
    if (!event.candidate || call.cleaned) return;
    const { error } = await supabase.from('call_signals').insert({
      call_id: call.id, sender_id: userId, signal_type: 'ice', payload: event.candidate.toJSON(),
    });
    if (error) console.warn('[Afrodar calls] ICE signal failed', error);
  };
  return pc;
}
async function addRemoteCandidate(call, payload) {
  if (!payload) return;
  const candidate = new RTCIceCandidate(payload);
  if (!call.remoteDescriptionReady) call.pendingCandidates.push(candidate);
  else await call.pc.addIceCandidate(candidate).catch(error => console.warn('[Afrodar calls] ICE candidate rejected', error));
}
async function flushCandidates(call) {
  call.remoteDescriptionReady = true;
  for (const candidate of call.pendingCandidates.splice(0)) {
    await call.pc.addIceCandidate(candidate).catch(error => console.warn('[Afrodar calls] queued ICE candidate rejected', error));
  }
}
async function subscribeSignals(call) {
  const channel = supabase.channel('afrodar-call-signals-' + call.id);
  call.signalChannel = channel;
  channel.on('postgres_changes', {
    event: 'INSERT', schema: 'public', table: 'call_signals', filter: 'call_id=eq.' + call.id,
  }, async payload => {
    const signal = payload.new;
    if (!signal || signal.sender_id === userId || signal.signal_type !== 'ice' || call.cleaned) return;
    try { await addRemoteCandidate(call, signal.payload); }
    catch (error) { console.warn('[Afrodar calls] ICE candidate processing failed', error); }
  });
  await subscribeReady(channel);
}
async function subscribeCallState(call, onChange) {
  const channel = supabase.channel('afrodar-call-state-' + call.id);
  call.stateChannel = channel;
  channel.on('postgres_changes', {
    event: 'UPDATE', schema: 'public', table: 'call_sessions', filter: 'id=eq.' + call.id,
  }, payload => onChange(payload.new));
  await subscribeReady(channel);
}
async function loadConversationPartner(conversationId) {
  const { data, error } = await supabase.from('conversations')
    .select('id,participant_one,participant_two').eq('id', conversationId).single();
  if (error) throw error;
  if (![data.participant_one, data.participant_two].includes(userId)) throw new Error('المحادثة دي ما تابعة لحسابك.');
  return data.participant_one === userId ? data.participant_two : data.participant_one;
}
async function startCall({ conversationId, type, displayName }) {
  if (!supabase) throw new Error('خدمة المكالمات غير متصلة.');
  if (activeCall) throw new Error('عندك مكالمة شغالة بالفعل.');
  if (!['voice','video'].includes(type)) throw new Error('نوع المكالمة غير معروف.');
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error('سجّل الدخول أولاً لإجراء مكالمة.');
  userId = auth.user.id;
  const calleeId = await loadConversationPartner(conversationId);
  const localStream = await getLocalMedia(type);
  let row;
  try {
    const result = await supabase.from('call_sessions').insert({
      conversation_id: conversationId, caller_id: userId, callee_id: calleeId, call_type: type, status: 'ringing',
    }).select('*').single();
    if (result.error) throw result.error;
    row = result.data;
  } catch (error) {
    for (const track of localStream.getTracks()) track.stop();
    throw error;
  }
  const call = activeCall = {
    id: row.id, conversationId, type, name: displayName || 'مستخدم أفرو دار', role: 'caller',
    localStream, pc: null, signalChannel: null, stateChannel: null, cleaned: false,
  };
  call.ui = showLayer({ name: call.name, type, status: 'جارٍ الاتصال...' });
  renderControls(call);
  call.timeout = window.setTimeout(() => endCall(call, 'لم يتم الرد على المكالمة'), CALL_TIMEOUT_MS);
  try {
    if (type === 'video') {
      call.ui.localVideo.hidden = false;
      call.ui.localVideo.srcObject = call.localStream;
      call.ui.localVideo.play().catch(() => {});
    }
    await makePeer(call);
    await Promise.all([subscribeSignals(call), subscribeCallState(call, async updated => {
      if (call.cleaned) return;
      if (updated.status === 'accepted' && updated.answer && !call.pc.currentRemoteDescription) {
        try {
          await call.pc.setRemoteDescription(new RTCSessionDescription(updated.answer));
          await flushCandidates(call);
          clearTimeout(call.timeout);
          setStatus(call, 'تم قبول المكالمة · جاري الربط...');
        } catch (e) { setError(call, e.message); }
      } else if (['rejected','ended','missed'].includes(updated.status)) {
        cleanupCall(call, updated.status === 'rejected' ? 'تم رفض المكالمة' : 'انتهت المكالمة');
      }
    })]);
    const offer = await call.pc.createOffer();
    await call.pc.setLocalDescription(offer);
    const { error: offerError } = await supabase.from('call_sessions').update({ offer: call.pc.localDescription.toJSON() }).eq('id', call.id);
    if (offerError) throw offerError;
  } catch (e) {
    await supabase.from('call_sessions').update({ status: 'ended' }).eq('id', call.id).catch(() => {});
    cleanupCall(call, 'تعذّر بدء المكالمة');
    throw e;
  }
}
async function acceptIncoming(call) {
  if (activeCall && activeCall.id !== call.id) return setError(call, 'أنهِ المكالمة الحالية أولاً.');
  activeCall = call;
  call.role = 'callee';
  call.ui.actions.replaceChildren();
  setStatus(call, 'جارٍ تشغيل المايك والكاميرا...');
  try {
    call.localStream = await getLocalMedia(call.type);
    if (call.type === 'video') {
      call.ui.localVideo.hidden = false;
      call.ui.localVideo.srcObject = call.localStream;
      call.ui.localVideo.play().catch(() => {});
    }
    await makePeer(call);
    await Promise.all([subscribeSignals(call), subscribeCallState(call, updated => {
      if (['ended','rejected','missed'].includes(updated.status)) cleanupCall(call);
    })]);
    const { data: latestCall, error: latestCallError } = await supabase.from('call_sessions')
      .select('offer,status').eq('id', call.id).single();
    if (latestCallError) throw latestCallError;
    if (latestCall.status !== 'ringing' || !latestCall.offer) throw new Error('بيانات المكالمة غير مكتملة. اطلب من المتصل إعادة الاتصال.');
    call.offer = latestCall.offer;
    await call.pc.setRemoteDescription(new RTCSessionDescription(call.offer));
    const { data: queuedSignals, error: queuedSignalsError } = await supabase.from('call_signals')
      .select('payload').eq('call_id', call.id).eq('signal_type', 'ice').neq('sender_id', userId).order('created_at', { ascending: true });
    if (queuedSignalsError) throw queuedSignalsError;
    for (const signal of queuedSignals || []) {
      await call.pc.addIceCandidate(new RTCIceCandidate(signal.payload)).catch(error => console.warn('[Afrodar calls] queued ICE candidate rejected', error));
    }
    await flushCandidates(call);
    const answer = await call.pc.createAnswer();
    await call.pc.setLocalDescription(answer);
    const { error } = await supabase.from('call_sessions').update({
      answer: call.pc.localDescription.toJSON(), status: 'accepted', accepted_at: new Date().toISOString(),
    }).eq('id', call.id);
    if (error) throw error;
    clearTimeout(call.timeout);
    renderControls(call);
    setStatus(call, 'تم الرد · جاري ربط الاتصال...');
  } catch (error) {
    setError(call, error?.message || 'تعذّر قبول المكالمة.');
    await supabase.from('call_sessions').update({ status: 'ended' }).eq('id', call.id).catch(() => {});
    cleanupCall(call, 'تعذّر الاتصال');
  }
}
async function rejectIncoming(call) {
  await supabase.from('call_sessions').update({ status: 'rejected' }).eq('id', call.id);
  cleanupCall(call, 'تم رفض المكالمة');
}
async function endCall(call, message = 'أنهيت المكالمة') {
  if (!call || call.cleaned) return;
  await supabase.from('call_sessions').update({ status: 'ended' }).eq('id', call.id).catch(() => {});
  cleanupCall(call, message);
}
async function onIncomingRow(row) {
  if (!row || row.callee_id !== userId || row.status !== 'ringing' || row.id === activeCall?.id || row.id === incomingCallId) return;
  if (Date.now() - new Date(row.created_at).getTime() > CALL_TIMEOUT_MS) return;
  if (activeCall) {
    await supabase.from('call_sessions').update({ status: 'rejected' }).eq('id', row.id);
    return;
  }
  incomingCallId = row.id;
  const { data: profile } = await supabase.from('profiles').select('display_name').eq('id', row.caller_id).maybeSingle();
  const call = {
    id: row.id, conversationId: row.conversation_id, type: row.call_type,
    name: profile?.display_name || 'مستخدم أفرو دار', role: 'callee', offer: row.offer,
    localStream: null, pc: null, signalChannel: null, stateChannel: null, cleaned: false,
  };
  call.ui = showLayer({ name: call.name, type: call.type, status: 'مكالمة واردة', incoming: true });
  renderControls(call, true);
  call.timeout = window.setTimeout(() => {
    if (!call.cleaned && activeCall?.id !== call.id) void rejectIncoming(call);
  }, CALL_TIMEOUT_MS);
  if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
}
async function listenForCalls(nextUserId) {
  if (incomingChannel) await supabase.removeChannel(incomingChannel);
  incomingChannel = null;
  userId = nextUserId;
  if (!userId) return;
  const channel = supabase.channel('afrodar-incoming-calls-' + userId);
  incomingChannel = channel;
  channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_sessions' }, payload => {
    void onIncomingRow(payload.new);
  }).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'call_sessions' }, payload => {
    const row = payload.new;
    if (row?.id === incomingCallId && ['ended','rejected','missed'].includes(row.status)) {
      if (activeCall?.id !== row.id) {
        cleanupCall({ id: row.id, cleaned: false, ui: { layer: document.getElementById('afrodar-call-layer') } }, 'انتهت المكالمة');
      }
    }
  });
  channel.subscribe();
  const { data: pending } = await supabase.from('call_sessions')
    .select('*').eq('callee_id', userId).eq('status', 'ringing').order('created_at', { ascending: false }).limit(1);
  if (pending?.[0]) await onIncomingRow(pending[0]);
}

if (supabase) {
  supabase.auth.getSession().then(({ data }) => listenForCalls(data.session?.user?.id || null)).catch(() => {});
  supabase.auth.onAuthStateChange((_event, session) => {
    void listenForCalls(session?.user?.id || null);
  });
}

window.AfrodarCalls = {
  startCall,
  async hangUp() { if (activeCall) await endCall(activeCall); },
};
