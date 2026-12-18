import { supabase } from './data/supabase-client.js';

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
function mapMessage(row, userId) {
  return {
    id: row.id,
    text: row.body,
    mine: row.sender_id === userId,
    created_at: row.created_at,
    time: timeLabel(row.created_at),
    status: row.sender_id === userId ? (row.read_at ? 'read' : 'sent') : undefined,
  };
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
      supabase.from('profiles').select('id,display_name').in('id', otherIds),
      supabase.from('messages').select('id,conversation_id,sender_id,body,created_at,read_at')
        .in('conversation_id', conversations.map(c => c.id)).order('created_at', { ascending: false }).limit(1000),
    ]);
    if (profileError) throw profileError;
    if (messageError) throw messageError;
    const names = new Map((profiles || []).map(p => [p.id, p.display_name || 'مستخدم أفرو دار']));
    const latest = new Map();
    const unread = new Map();
    for (const message of messages || []) {
      if (!latest.has(message.conversation_id)) latest.set(message.conversation_id, message);
      if (message.sender_id !== user.id && !message.read_at) unread.set(message.conversation_id, (unread.get(message.conversation_id) || 0) + 1);
    }
    return conversations.map(c => {
      const otherId = c.participant_one === user.id ? c.participant_two : c.participant_one;
      const last = latest.get(c.id);
      return {
        id: c.id,
        name: names.get(otherId) || 'مستخدم أفرو دار',
        last: last?.body || 'ابدأ المحادثة الآن',
        time: timeLabel(last?.created_at || c.last_message_at),
        unread: unread.get(c.id) || 0,
        kind: 'محادثة',
        presence: 'الحالة غير متاحة',
        online: false,
        lastStatus: last?.read_at ? 'read' : 'sent',
        lastMine: last?.sender_id === user.id,
      };
    });
  },
  async listMessages(conversationId) {
    const user = await requireUser();
    const { data, error } = await supabase.from('messages')
      .select('id,conversation_id,sender_id,body,created_at,read_at')
      .eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(500);
    if (error) throw error;
    return (data || []).map(row => mapMessage(row, user.id));
  },
  async sendMessage(conversationId, body) {
    const user = await requireUser();
    const text = String(body || '').trim();
    if (!text) throw new Error('اكتب رسالة أولاً.');
    if (text.length > 4000) throw new Error('الرسالة طويلة جداً؛ الحد الأقصى 4000 حرف.');
    const { data, error } = await supabase.from('messages')
      .insert({ conversation_id: conversationId, sender_id: user.id, body: text })
      .select('id,conversation_id,sender_id,body,created_at,read_at').single();
    if (error) throw error;
    return mapMessage(data, user.id);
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
  subscribeConversation(conversationId, callback) {
    if (!supabase || !conversationId) return () => {};
    let userId = null;
    let channel = null;
    let cancelled = false;
    void supabase.auth.getUser().then(({ data }) => {
      userId = data.user?.id || null;
      if (!userId || cancelled) return;
      channel = supabase.channel('afrodar-conversation-' + conversationId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'conversation_id=eq.' + conversationId }, payload => {
          if (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') return;
          const message = mapMessage(payload.new, userId);
          callback(message);
        })
        .subscribe();
    }).catch(error => console.error('[Afrodar messaging] realtime subscription failed', error));
    return () => { cancelled = true; if (channel) void supabase.removeChannel(channel); };
  },
};
window.AfrodarMessaging = afrodarMessaging;
window.dispatchEvent(new CustomEvent('afrodar:messaging-ready'));
