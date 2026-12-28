import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      db: { schema: 'public' },
    })
  : null;

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
}
function safeLimit(value, fallback = 24) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(50, Math.max(1, Math.floor(number)));
}

export const afrodarAuth = {
  isConfigured: isSupabaseConfigured,
  async getSession() {
    requireClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session ?? null;
  },
  async signInWithEmail({ email, password }) {
    requireClient();
    if (!email || !password) throw new Error('Email and password are required.');
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    return data;
  },
  async signUpWithEmail({ email, password, displayName, countryCode }) {
    requireClient();
    if (!email || !password) throw new Error('Email and password are required.');
    const appHome = new URL(import.meta.env.BASE_URL || '/', window.location.origin).toString();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: appHome,
        data: { display_name: displayName?.trim() || null, country_code: countryCode || null },
      },
    });
    if (error) throw error;
    return data;
  },
  async requestPhoneOtp({ phone, shouldCreateUser = false }) {
    requireClient();
    if (!phone) throw new Error('A phone number is required.');
    const { data, error } = await supabase.auth.signInWithOtp({ phone: phone.trim(), options: { shouldCreateUser } });
    if (error) throw error;
    return data;
  },
  async verifyPhoneOtp({ phone, token }) {
    requireClient();
    if (!phone || !token) throw new Error('Phone number and verification code are required.');
    const { data, error } = await supabase.auth.verifyOtp({ phone: phone.trim(), token: token.trim(), type: 'sms' });
    if (error) throw error;
    return data;
  },
  async signOut() {
    requireClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
  onAuthStateChange(callback) {
    requireClient();
    return supabase.auth.onAuthStateChange(callback);
  },
};

export const afrodarData = {
  isConfigured: isSupabaseConfigured,
  async listPublicStores({ limit = 24, countryCode } = {}) {
    requireClient();
    let query = supabase.from('public_store_directory')
      .select('store_id,store_name,description,country_code,city,merchant_level,created_at,logo_path')
      .order('created_at', { ascending: false }).limit(safeLimit(limit));
    if (countryCode) query = query.eq('country_code', countryCode);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((store) => ({
      ...store,
      logo_url: store.logo_path
        ? supabase.storage.from('store-logos').getPublicUrl(store.logo_path).data.publicUrl
        : null,
    }));
  },
  async getMyStore() {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('سجّل الدخول أولاً لعرض متجرك.');
    const { data, error } = await supabase.from('business_profiles')
      .select('id,store_name,description,country_code,city,merchant_level,publication_status,store_latitude,store_longitude,store_location_accuracy_meters,created_at')
      .eq('user_id', userData.user.id).maybeSingle();
    if (error) throw error;
    return data;
  },
  async listPublicProducts({ limit = 24, countryCode, category, search } = {}) {
    requireClient();
    let query = supabase.from('public_marketplace_products')
      .select('product_id,store_id,store_name,merchant_user_id,name,description,price,currency_code,product_condition,country_code,city,category,created_at,image_urls,store_logo_path,quantity,min_order,wholesale_price,retail_price')
      .order('created_at', { ascending: false }).limit(safeLimit(limit));
    if (countryCode) query = query.eq('country_code', countryCode);
    if (category) query = query.eq('category', category);
    const term = typeof search === 'string' ? search.trim().slice(0, 80) : '';
    if (term) query = query.ilike('name', `%${term}%`);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((product) => ({
      ...product,
      store_logo_url: product.store_logo_path
        ? supabase.storage.from('store-logos').getPublicUrl(product.store_logo_path).data.publicUrl
        : null,
    }));
  },

  async quoteStoreDelivery({ businessId, deliveryLatitude, deliveryLongitude } = {}) {
    requireClient();
    if (deliveryLatitude == null || deliveryLongitude == null) throw new Error('حدد موقع التوصيل أولاً.');
    const { data, error } = await supabase.functions.invoke('delivery-checkout', {
      body: { action: 'quote', business_id: businessId, delivery_latitude: deliveryLatitude, delivery_longitude: deliveryLongitude },
    });
    if (error) {
      let message = error.message || 'تعذّر حساب رسوم التوصيل.';
      try { const detail = await error.context?.json?.(); if (detail?.error) message = detail.error; } catch {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data.quote;
  },

  async placeStoreOrder({ businessId, items, customerName, customerPhone, countryCode, city, deliveryAddress, deliveryNotes = '', deliveryLatitude = null, deliveryLongitude = null, deliveryLocationAccuracyMeters = null } = {}) {
    requireClient();
    if (!Array.isArray(items) || items.length === 0) throw new Error('السلة فارغة.');
    const payload = items.map(item => ({ product_id: String(item.productId), quantity: Number(item.quantity) }));
    const { data, error } = await supabase.functions.invoke('delivery-checkout', {
      body: {
        action: 'create_order', business_id: businessId, items: payload,
        customer_name: customerName, customer_phone: customerPhone, country_code: countryCode,
        city, delivery_address: deliveryAddress, delivery_notes: deliveryNotes,
        delivery_latitude: deliveryLatitude, delivery_longitude: deliveryLongitude,
        delivery_location_accuracy_meters: deliveryLocationAccuracyMeters,
      },
    });
    if (error) {
      let message = error.message || 'تعذّر تسجيل الطلب.';
      try { const detail = await error.context?.json?.(); if (detail?.error) message = detail.error; } catch {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  },
  async listMyInvoices({ limit = 50 } = {}) {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('سجّل الدخول أولاً لعرض الفواتير.');
    const { data: store, error: storeError } = await supabase.from('business_profiles')
      .select('id,store_name,country_code,city').eq('user_id', userData.user.id).maybeSingle();
    if (storeError) throw storeError;
    if (!store) return [];
    const { data, error } = await supabase.from('orders')
      .select('id,order_number,status,customer_name,customer_phone,country_code,city,delivery_address,payment_method,payment_status,payment_received_at,currency_code,subtotal,delivery_fee,created_at,order_items(id,product_name,unit_price,quantity,line_total)')
      .eq('business_id', store.id).eq('status', 'delivered').order('created_at', { ascending: false }).limit(safeLimit(limit, 50));
    if (error) throw error;
    return (data || []).map(order => {
      const items = order.order_items || [];
      const date = new Date(order.created_at);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
      const dateLabel = sameDay(date, today) ? 'اليوم' : sameDay(date, yesterday) ? 'أمس' : date.toLocaleDateString('ar');
      return {
        id: order.id,
        number: order.order_number,
        customer: [order.customer_name, order.city].filter(Boolean).join(' — '),
        date: dateLabel,
        amount: Number(order.subtotal || 0) + Number(order.delivery_fee || 0),
        currency: order.currency_code || 'SDG',
        status: order.payment_status === 'paid' ? 'مدفوعة' : order.payment_status === 'refunded' ? 'مستردة' : 'معلقة',
        paymentStatus: order.payment_status || 'pending',
        paymentMethod: order.payment_method,
        paymentReceivedAt: order.payment_received_at,
        orderStatus: order.status,
        productType: items.map(item => item.product_name + ' × ' + item.quantity).join('، ') || 'طلب بدون تفاصيل',
        purchaseDate: date.toLocaleString('ar'),
        merchantName: store.store_name || 'متجري',
        country: order.country_code || store.country_code || '—',
        itemCount: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
        eta: 'يحدد حسب حالة التوصيل',
        city: order.city,
        address: order.delivery_address,
        items,
      };
    });
  },
  async updateStoreOrderPaymentStatus(orderId, paymentStatus) {
    requireClient();
    const { data, error } = await supabase.rpc('set_store_order_payment_status', {
      p_order_id: orderId,
      p_payment_status: paymentStatus,
    });
    if (error) throw error;
    return data;
  },
  async listMerchantOrders({ limit = 50 } = {}) {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('سجّل الدخول أولاً.');
    const { data: store, error: storeError } = await supabase.from('business_profiles')
      .select('id').eq('user_id', userData.user.id).maybeSingle();
    if (storeError) throw storeError;
    if (!store) return [];
    const { data, error } = await supabase.from('orders')
      .select('id,order_number,buyer_user_id,status,customer_name,customer_phone,country_code,city,delivery_address,delivery_notes,delivery_latitude,delivery_longitude,delivery_location_accuracy_meters,delivery_distance_km,delivery_fee,payment_method,currency_code,subtotal,created_at,order_items(id,product_name,unit_price,quantity,line_total)')
      .eq('business_id', store.id).order('created_at', { ascending: false }).limit(safeLimit(limit, 50));
    if (error) throw error;
    return data || [];
  },
  async updateStoreOrderStatus(orderId, status) {
    requireClient();
    const { data, error } = await supabase.rpc('update_store_order_status', {
      p_order_id: orderId,
      p_status: status,
    });
    if (error) throw error;
    return data;
  },
  async listMyOrders({ limit = 30 } = {}) {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('سجّل الدخول أولاً.');
    const { data, error } = await supabase.from('orders')
      .select('id,order_number,business_id,status,customer_name,customer_phone,country_code,city,delivery_address,delivery_latitude,delivery_longitude,delivery_location_accuracy_meters,delivery_distance_km,delivery_fee,payment_method,currency_code,subtotal,created_at,order_items(id,product_name,unit_price,quantity,line_total)')
      .eq('buyer_user_id', userData.user.id).order('created_at', { ascending: false }).limit(safeLimit(limit, 30));
    if (error) throw error;
    return data || [];
  },
  async confirmBuyerOrderReceived(orderId) {
    requireClient();
    if (!orderId) throw new Error('رقم الطلب غير صالح.');
    const { data, error } = await supabase.rpc('confirm_buyer_order_received', {
      p_order_id: orderId,
    });
    if (error) throw error;
    return data;
  },

  async saveCurrentProfile({ displayName, countryCode, preferredLanguage = 'ar', themePreference = 'system' } = {}) {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('You must be signed in to save a profile.');
    const profile = {
      id: userData.user.id,
      display_name: displayName?.trim() || userData.user.user_metadata?.display_name || '',
      country_code: countryCode || null,
      preferred_language: preferredLanguage,
      theme_preference: themePreference,
    };
    const { data, error } = await supabase.from('profiles').upsert(profile, { onConflict: 'id' })
      .select('id,display_name,country_code,preferred_language,theme_preference,hide_last_seen,account_status').single();
    if (error) throw error;
    return data;
  },
  async updateCurrentProfile({ displayName, countryCode, preferredLanguage, themePreference, hideLastSeen } = {}) {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('You must be signed in to update a profile.');
    const existing = await this.getCurrentProfile();
    const next = {
      id: userData.user.id,
      display_name: displayName === undefined ? (existing?.display_name || '') : String(displayName).trim(),
      country_code: countryCode === undefined ? (existing?.country_code || null) : countryCode,
      preferred_language: preferredLanguage === undefined ? (existing?.preferred_language || 'ar') : preferredLanguage,
      theme_preference: themePreference === undefined ? (existing?.theme_preference || 'system') : themePreference,
      hide_last_seen: hideLastSeen === undefined ? Boolean(existing?.hide_last_seen) : Boolean(hideLastSeen),
    };
    if (!['ar', 'en'].includes(next.preferred_language)) throw new Error('اللغة المختارة غير مدعومة حالياً.');
    if (!['system', 'light', 'dark'].includes(next.theme_preference)) throw new Error('خيار المظهر غير صالح.');
    if (next.country_code && !/^[A-Z]{2}$/.test(next.country_code)) throw new Error('رمز الدولة غير صالح.');
    const { data, error } = await supabase.from('profiles').upsert(next, { onConflict: 'id' })
      .select('id,display_name,country_code,preferred_language,theme_preference,account_status').single();
    if (error) throw error;
    return data;
  },
  async getCurrentProfile() {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) return null;
    const { data, error } = await supabase.from('profiles')
      .select('id,display_name,country_code,preferred_language,theme_preference,hide_last_seen,account_status')
      .eq('id', userData.user.id).maybeSingle();
    if (error) throw error;
    return data;
  },
  async getCurrentAppearance() {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) return null;
    const userId = userData.user.id;
    const [profileResult, settingsResult] = await Promise.all([
      supabase.from('profiles').select('theme_preference,hide_last_seen').eq('id', userId).maybeSingle(),
      supabase.from('merchant_settings').select('font_size').eq('user_id', userId).maybeSingle(),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (settingsResult.error) throw settingsResult.error;
    const themePreference = profileResult.data?.theme_preference;
    return {
      darkMode: themePreference === 'dark',
      hideLastSeen: Boolean(profileResult.data?.hide_last_seen),
      themePreference: ['dark', 'light', 'system'].includes(themePreference) ? themePreference : 'light',
      fontSize: ['small', 'medium', 'large'].includes(settingsResult.data?.font_size)
        ? settingsResult.data.font_size
        : 'medium',
      themeConfigured: ['dark', 'light'].includes(themePreference),
      fontSizeConfigured: Boolean(settingsResult.data),
    };
  },
  async updateCurrentAppearance({ darkMode, fontSize, hideLastSeen } = {}) {
    requireClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('سجّل الدخول أولاً لحفظ إعدادات المظهر.');
    if (darkMode !== undefined) {
      if (typeof darkMode !== 'boolean') throw new Error('قيمة الوضع المختار غير صالحة.');
      await this.updateCurrentProfile({ themePreference: darkMode ? 'dark' : 'light' });
    }
    if (hideLastSeen !== undefined) {
      if (typeof hideLastSeen !== 'boolean') throw new Error('قيمة إعداد آخر ظهور غير صالحة.');
      await this.updateCurrentProfile({ hideLastSeen });
    }
    if (fontSize !== undefined) {
      if (!['small', 'medium', 'large'].includes(fontSize)) throw new Error('حجم الخط المختار غير صالح.');
      const userId = userData.user.id;
      const { data: existing, error: readError } = await supabase
        .from('merchant_settings').select('user_id').eq('user_id', userId).maybeSingle();
      if (readError) throw readError;
      if (existing) {
        const { error } = await supabase.from('merchant_settings')
          .update({ font_size: fontSize }).eq('user_id', userId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('merchant_settings')
          .insert({ user_id: userId, font_size: fontSize });
        if (error) throw error;
      }
    }
    return await this.getCurrentAppearance();
  },

};
