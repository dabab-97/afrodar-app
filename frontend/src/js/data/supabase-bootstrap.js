import { afrodarAuth, afrodarData, isSupabaseConfigured } from './supabase-client.js?v=20261226-presence-privacy1';

const announce = (detail) => {
  window.dispatchEvent(new CustomEvent('afrodar:supabase-status', { detail }));
};

window.AfrodarData = afrodarData;
window.AfrodarAuth = afrodarAuth;

if (!isSupabaseConfigured) {
  const status = {
    configured: false,
    connected: false,
    reason: 'missing_environment',
  };
  window.AfrodarSupabaseStatus = status;
  announce(status);
} else {
  try {
    const stores = await afrodarData.listPublicStores({ limit: 1 });
    const status = {
      configured: true,
      connected: true,
      checkedAt: new Date().toISOString(),
      catalogReadable: true,
      sampleCount: stores.length,
    };
    window.AfrodarSupabaseStatus = status;
    announce(status);
    console.info('[Afrodar] Supabase connection ready.');
  } catch (error) {
    const status = {
      configured: true,
      connected: false,
      checkedAt: new Date().toISOString(),
      reason: error?.message ?? 'connection_failed',
    };
    window.AfrodarSupabaseStatus = status;
    announce(status);
    console.error('[Afrodar] Supabase connection failed:', error);
  }
}
