import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      db: { schema: 'public' },
    })
  : null;

function requireClient() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }
}

function safeLimit(value, fallback = 24) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(50, Math.max(1, Math.floor(number)));
}

export const afrodarData = {
  isConfigured: isSupabaseConfigured,

  async listPublicStores({ limit = 24, countryCode } = {}) {
    requireClient();
    let query = supabase
      .from('public_store_directory')
      .select('store_id,store_name,description,country_code,city,merchant_level,created_at')
      .order('created_at', { ascending: false })
      .limit(safeLimit(limit));

    if (countryCode) query = query.eq('country_code', countryCode);
    const { data, error } = await query;
    if (error) throw error;
    return data ?? [];
  },

  async listPublicProducts({ limit = 24, countryCode, category } = {}) {
    requireClient();
    let query = supabase
      .from('public_marketplace_products')
      .select('product_id,store_id,store_name,name,description,price,currency_code,product_condition,country_code,city,category,created_at')
      .order('created_at', { ascending: false })
      .limit(safeLimit(limit));

    if (countryCode) query = query.eq('country_code', countryCode);
    if (category) query = query.eq('category', category);
    const { data, error } = await query;
    if (error) throw error;
    return data ?? [];
  },

  async getCurrentProfile() {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('id,display_name,country_code,preferred_language,theme_preference,account_status')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (error) throw error;
    return data;
  },
};
