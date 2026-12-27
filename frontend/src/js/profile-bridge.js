import { supabase } from './data/supabase-client.js';

function requireClient() {
  if (!supabase) throw new Error('خدمة الملف الشخصي غير متصلة حالياً.');
}
async function requireUser() {
  requireClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('سجّل الدخول أولاً لفتح ملفك الشخصي.');
  return data.user;
}
async function profileRow(user) {
  const { data, error } = await supabase.from('profiles')
    .select('id,display_name,username,bio,avatar_path,cover_path,country_code,created_at')
    .eq('id', user.id).maybeSingle();
  if (error) throw error;
  if (data) return data;
  const { data: created, error: createError } = await supabase.from('profiles')
    .upsert({ id: user.id, display_name: user.user_metadata?.display_name || '' }, { onConflict: 'id' })
    .select('id,display_name,username,bio,avatar_path,cover_path,country_code,created_at').single();
  if (createError) throw createError;
  return created;
}
async function withAvatar(row) {
  let avatarUrl = null;
  let coverUrl = null;
  if (row?.cover_path) {
    // Profile covers are public profile media; avoid expiring signed URLs for the banner.
    coverUrl = supabase.storage.from('profile-covers').getPublicUrl(row.cover_path).data.publicUrl || null;
  }
  if (row?.avatar_path) {
    // Profile avatars are public profile media, matching the public cover bucket.
    avatarUrl = supabase.storage.from('profile-photos').getPublicUrl(row.avatar_path).data.publicUrl || null;
  }
  return { ...row, avatar_url: avatarUrl, cover_url: coverUrl };
}
export const afrodarProfile = {
  async getAvatar() {
    const user = await requireUser();
    const row = await profileRow(user);
    if (!row?.avatar_path) return null;
    return supabase.storage.from('profile-photos').getPublicUrl(row.avatar_path).data.publicUrl || null;
  },
  async getMine() {
    const user = await requireUser();
    const row = await profileRow(user);
    const [followers, following] = await Promise.all([
      supabase.from('profile_follows').select('follower_user_id', { count: 'exact', head: true }).eq('followed_user_id', user.id),
      supabase.from('profile_follows').select('followed_user_id', { count: 'exact', head: true }).eq('follower_user_id', user.id),
    ]);
    if (followers.error) throw followers.error;
    if (following.error) throw following.error;
    const { data: reels, error: reelsError } = await supabase.from('reels')
      .select('id,caption,video_path,created_at')
      .eq('user_id', user.id)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(100);
    if (reelsError) throw reelsError;
    const myReels = (reels || []).map(item => ({
      id: item.id,
      caption: item.caption || '',
      created_at: item.created_at,
      url: supabase.storage.from('reels').getPublicUrl(item.video_path).data.publicUrl
    }));
    const myReelIds = myReels.map(item => item.id);
    let receivedLikes = 0;
    if (myReelIds.length) {
      const { count, error } = await supabase.from('reel_likes').select('reel_id', { count: 'exact', head: true }).in('reel_id', myReelIds);
      if (error) throw error;
      receivedLikes = count || 0;
    }
    const { data: likedRows, error: likedError } = await supabase.from('reel_likes')
      .select('reel_id,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100);
    if (likedError) throw likedError;
    const likedIds = [...new Set((likedRows || []).map(item => item.reel_id))];
    let likedReels = [];
    if (likedIds.length) {
      const { data: likedVideoRows, error: likedVideosError } = await supabase.from('reels')
        .select('id,caption,video_path,created_at')
        .in('id', likedIds).eq('status', 'published').eq('visibility', 'everyone');
      if (likedVideosError) throw likedVideosError;
      const byId = new Map((likedVideoRows || []).map(item => [item.id, item]));
      likedReels = likedIds.map(id => byId.get(id)).filter(Boolean).map(item => ({
        id: item.id, caption: item.caption || '', created_at: item.created_at,
        url: supabase.storage.from('reels').getPublicUrl(item.video_path).data.publicUrl
      }));
    }
    return { ...(await withAvatar(row)), followers_count: followers.count || 0, following_count: following.count || 0, likes_count: receivedLikes, my_reels: myReels, liked_reels: likedReels, videos_count: myReels.length };
  },
  async deleteReel(reelId) {
    const user = await requireUser();
    if (!reelId) throw new Error('الريل المطلوب غير محدد.');
    const { data: reel, error: readError } = await supabase.from('reels')
      .select('id,video_path').eq('id', reelId).eq('user_id', user.id).maybeSingle();
    if (readError) throw readError;
    if (!reel) throw new Error('الريل غير موجود أو ما عندك صلاحية حذفه.');
    const { error: deleteError } = await supabase.from('reels').delete()
      .eq('id', reel.id).eq('user_id', user.id);
    if (deleteError) throw deleteError;
    if (reel.video_path) {
      const { error: storageError } = await supabase.storage.from('reels').remove([reel.video_path]);
      if (storageError) console.warn('[Afrodar profile] reel file cleanup failed:', storageError);
    }
    return { success: true, id: reel.id };
  },
  async updateMine({ displayName, username, bio }) {
    const user = await requireUser();
    const name = String(displayName || '').trim().slice(0, 60);
    const handle = String(username || '').trim().replace(/^@/, '');
    const about = String(bio || '').trim().slice(0, 160);
    if (!name) throw new Error('اكتب اسمك أولاً.');
    if (handle && !/^[A-Za-z0-9_.]{3,24}$/.test(handle)) throw new Error('اسم المستخدم من 3 إلى 24 حرفاً إنجليزياً أو رقماً أو _ أو نقطة.');
    const { data, error } = await supabase.from('profiles')
      .upsert({ id: user.id, display_name: name, username: handle || null, bio: about, updated_at: new Date().toISOString() }, { onConflict: 'id' })
      .select('id,display_name,username,bio,avatar_path,cover_path,country_code,created_at').single();
    if (error) {
      if (error.code === '23505') throw new Error('اسم المستخدم مستخدم بالفعل. جرّب اسماً تانياً.');
      throw error;
    }
    return withAvatar(data);
  },
  async uploadAvatar(file) {
    const user = await requireUser();
    if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('اختر صورة JPG أو PNG أو WEBP.');
    if (file.size > 5 * 1024 * 1024) throw new Error('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = user.id + '/' + crypto.randomUUID() + '.' + ext;
    const { error: uploadError } = await supabase.storage.from('profile-photos').upload(path, file, { contentType: file.type, upsert: false, cacheControl: '3600' });
    if (uploadError) throw uploadError;
    const { data, error } = await supabase.from('profiles').update({ avatar_path: path, updated_at: new Date().toISOString() }).eq('id', user.id)
      .select('id,display_name,username,bio,avatar_path,cover_path,country_code,created_at').single();
    if (error) {
      await supabase.storage.from('profile-photos').remove([path]).catch(() => {});
      throw error;
    }
    return withAvatar(data);
  },
  async uploadCover(file) {
    const user = await requireUser();
    if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('اختر صورة JPG أو PNG أو WEBP.');
    if (file.size > 8 * 1024 * 1024) throw new Error('حجم صورة الغلاف يجب ألا يتجاوز 8 ميجابايت.');
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = user.id + '/' + crypto.randomUUID() + '.' + ext;
    const { error: uploadError } = await supabase.storage.from('profile-covers').upload(path, file, { contentType: file.type, upsert: false, cacheControl: '3600' });
    if (uploadError) throw uploadError;
    const { data, error } = await supabase.from('profiles').update({ cover_path: path, updated_at: new Date().toISOString() }).eq('id', user.id)
      .select('id,display_name,username,bio,avatar_path,cover_path,country_code,created_at').single();
    if (error) {
      await supabase.storage.from('profile-covers').remove([path]).catch(() => {});
      throw error;
    }
    return withAvatar(data);
  },
  async follow(userId) {
    const user = await requireUser();
    if (!userId || userId === user.id) throw new Error('لا يمكنك متابعة حسابك.');
    const { error } = await supabase.from('profile_follows').upsert({ follower_user_id: user.id, followed_user_id: userId }, { onConflict: 'follower_user_id,followed_user_id', ignoreDuplicates: true });
    if (error) throw error;
  },
  async unfollow(userId) {
    const user = await requireUser();
    const { error } = await supabase.from('profile_follows').delete().eq('follower_user_id', user.id).eq('followed_user_id', userId);
    if (error) throw error;
  },
};
window.AfrodarProfile = afrodarProfile;
window.dispatchEvent(new CustomEvent('afrodar:profile-ready'));

// Build trigger: profile and voice feature integration.
