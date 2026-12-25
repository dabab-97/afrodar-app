import { supabase } from './data/supabase-client.js';

const MEDIA_BUCKET = 'chat-media';
const MAX_MEDIA_BYTES = 150 * 1024 * 1024;

function requireClient() {
  if (!supabase) throw new Error('خدمة الرسائل غير متصلة حالياً.');
}
async function requireUser() {
  requireClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('سجّل الدخول أولاً لاستخدام الرسائل.');
  return data.user;
}
function timeLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' });
}
async function mapMessage(row, userId) {
  let attachment;
  if (row.message_type === 'location') {
    attachment = { type: 'location', latitude: row.metadata?.latitude, longitude: row.metadata?.longitude, name: row.metadata?.label || 'موقع مباشر' };
  } else if (['image', 'video', 'audio'].includes(row.message_type) && row.media_path) {
    const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(row.media_path, 60 * 60);
    if (error) console.warn('[Afrodar messaging] media URL unavailable', error);
    attachment = { type: row.message_type, url: data?.signedUrl || null, name: row.metadata?.name || '', mimeType: row.metadata?.mimeType || '', size: row.metadata?.size || 0, duration: row.metadata?.duration || 0 };
  }
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    text: row.body || '',
    mine: row.sender_id === userId,
    created_at: row.created_at,
    time: timeLabel(row.created_at),
    status: row.sender_id === userId ? (row.read_at ? 'read' : 'sent') : undefined,
    kind: row.message_type === 'audio' ? 'voice' : undefined,
    duration: row.metadata?.duration || 0,
    attachment,
  };
}
async function mapMessages(rows, userId) {
  return Promise.all((rows || []).map(row => mapMessage(row, userId)));
}
async function insertTypedMessage(conversationId, user, values) {
  const { data, error } = await supabase.from('messages')
    .insert({ conversation_id: conversationId, sender_id: user.id, ...values })
    .select('id,conversation_id,sender_id,body,message_type,media_path,metadata,created_at,read_at').single();
  if (error) throw error;
  return mapMessage(data, user.id);
}
export const afrodarMessaging = {
  async listConversations() {
    const user = await requireUser();
    const { data: conversations, error } = await supabase
      .from('conversations')
      .select('id,participant_one,participant_two,created_at,last_message_at')
      .order('last_message_at', { ascending: false });
    if (error) throw error;
    if (!conversations?.length) return [];
    const otherIds = [...new Set(conversations.map(c => c.participant_one === user.id ? c.participant_two : c.participant_one))];
    const [{ data: profiles, error: profileError }, { data: messages, error: messageError }] = await Promise.all([
      supabase.from('profiles').select('id,display_name,avatar_path').in('id', otherIds),
      supabase.from('messages').select('id,conversation_id,sender_id,body,message_type,created_at,read_at')
        .in('conversation_id', conversations.map(c => c.id)).order('created_at', { ascending: false }).limit(1000),
    ]);
    if (profileError) throw profileError;
    if (messageError) throw messageError;
    const profileMap = new Map((profiles || []).map(p => [p.id, {
      name: p.display_name || 'مستخدم أفرو دار',
      avatar_url: p.avatar_path ? (supabase.storage.from('profile-photos').getPublicUrl(p.avatar_path).data.publicUrl || null) : null,
    }]));
    const latest = new Map();
    const unread = new Map();
    for (const message of messages || []) {
      if (!latest.has(message.conversation_id)) latest.set(message.conversation_id, message);
      if (message.sender_id !== user.id && !message.read_at) unread.set(message.conversation_id, (unread.get(message.conversation_id) || 0) + 1);
    }
    const preview = m => !m ? 'ابدأ المحادثة الآن' : m.body || ({ image: '📷 صورة', video: '🎬 فيديو', audio: '🎤 رسالة صوتية', location: '📍 موقع' }[m.message_type] || 'مرفق');
    return conversations.map(c => {
      const otherId = c.participant_one === user.id ? c.participant_two : c.participant_one;
      const last = latest.get(c.id);
      return {
        id: c.id, name: profileMap.get(otherId)?.name || 'مستخدم أفرو دار', avatar_url: profileMap.get(otherId)?.avatar_url || null,
        last: preview(last), time: timeLabel(last?.created_at || c.last_message_at),
        unread: unread.get(c.id) || 0, kind: 'محادثة', presence: 'الحالة غير متاحة',
        online: false, lastStatus: last?.read_at ? 'read' : 'sent', lastMine: last?.sender_id === user.id,
      };
    });
  },
  async listMessages(conversationId) {
    const user = await requireUser();
    const { data, error } = await supabase.from('messages')
      .select('id,conversation_id,sender_id,body,message_type,media_path,metadata,created_at,read_at')
      .eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(500);
    if (error) throw error;
    return mapMessages(data, user.id);
  },
  async sendMessage(conversationId, body) {
    const user = await requireUser();
    const text = String(body || '').trim();
    if (!text) throw new Error('اكتب رسالة أولاً.');
    if (text.length > 4000) throw new Error('الرسالة طويلة جداً؛ الحد الأقصى 4000 حرف.');
    return insertTypedMessage(conversationId, user, { body: text, message_type: 'text' });
  },
  async sendMedia(conversationId, file, type, duration = 0) {
    const user = await requireUser();
    if (!file || !['image','video','audio'].includes(type)) throw new Error('ملف الوسائط غير صالح.');
    if (file.size > MAX_MEDIA_BYTES) throw new Error('حجم الملف أكبر من 150 ميجابايت.');
    const allowed = type === 'image' ? file.type.startsWith('image/') : type === 'video' ? file.type.startsWith('video/') : file.type.startsWith('audio/');
    if (!allowed) throw new Error('نوع الملف لا يطابق نوع المرفق.');
    const ext = (file.name?.split('.').pop() || file.type.split('/')[1] || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
    const path = conversationId + '/' + user.id + '/' + crypto.randomUUID() + '.' + ext;
    const { error: uploadError } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
      contentType: type === 'audio' ? (file.type.includes('mp4') ? 'audio/mp4' : 'audio/webm') : (file.type || 'application/octet-stream'), upsert: false, cacheControl: '3600',
    });
    if (uploadError) throw uploadError;
    try {
      return await insertTypedMessage(conversationId, user, {
        body: null, message_type: type, media_path: path,
        metadata: { name: file.name || (type === 'audio' ? 'رسالة صوتية' : 'مرفق'), mimeType: file.type, size: file.size, duration: Math.max(0, Number(duration) || 0) },
      });
    } catch (error) {
      await supabase.storage.from(MEDIA_BUCKET).remove([path]).catch(() => {});
      throw error;
    }
  },
  async sendLocation(conversationId, latitude, longitude, label = 'موقعي الحالي') {
    const user = await requireUser();
    const lat = Number(latitude), lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('إحداثيات الموقع غير صحيحة.');
    return insertTypedMessage(conversationId, user, {
      body: null, message_type: 'location', metadata: { latitude: lat, longitude: lng, label: String(label).slice(0, 120) },
    });
  },
  async searchAccounts(query) {
    await requireUser();
    const { data, error } = await supabase.rpc('search_accounts_for_block', { p_query: String(query || '').trim() });
    if (error) throw error;
    return data || [];
  },
  async createConversation(targetUserId) {
    await requireUser();
    const { data, error } = await supabase.rpc('create_direct_conversation', { p_target_user_id: targetUserId });
    if (error) throw error;
    return data;
  },
  async markRead(conversationId) {
    await requireUser();
    const { error } = await supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId });
    if (error) throw error;
  },
  subscribeIncoming(callback) {
    if (!supabase || typeof callback !== 'function') return () => {};
    let userId = null, channel = null, cancelled = false;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (error) throw error;
      userId = data.user?.id || null;
      if (!userId || cancelled) return;
      channel = supabase.channel('afrodar-incoming-messages-' + userId)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async payload => {
          if (!payload.new || payload.new.sender_id === userId) return;
          try { callback(await mapMessage(payload.new, userId)); }
          catch (error) { console.error('[Afrodar messaging] incoming notification failed', error); }
        }).subscribe();
    }).catch(error => console.error('[Afrodar messaging] incoming subscription failed', error));
    return () => { cancelled = true; if (channel) void supabase.removeChannel(channel); };
  },
  subscribeConversation(conversationId, callback) {
    if (!supabase || !conversationId) return () => {};
    let userId = null, channel = null, cancelled = false;
    void supabase.auth.getUser().then(({ data }) => {
      userId = data.user?.id || null;
      if (!userId || cancelled) return;
      channel = supabase.channel('afrodar-conversation-' + conversationId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'conversation_id=eq.' + conversationId }, async payload => {
          if (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') return;
          try { callback(await mapMessage(payload.new, userId)); }
          catch (error) { console.error('[Afrodar messaging] message mapping failed', error); }
        }).subscribe();
    }).catch(error => console.error('[Afrodar messaging] realtime subscription failed', error));
    return () => { cancelled = true; if (channel) void supabase.removeChannel(channel); };
  },
};
window.AfrodarMessaging = afrodarMessaging;
window.dispatchEvent(new CustomEvent('afrodar:messaging-ready'));
