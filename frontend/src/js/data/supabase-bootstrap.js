import { afrodarAuth, afrodarData, isSupabaseConfigured } from './supabase-client.js?v=20261226-presence-privacy1';

const announce = (detail) => {
  window.dispatchEvent(new CustomEvent('afrodar:supabase-status', { detail }));
};

window.AfrodarData = afrodarData;
window.AfrodarAuth = afrodarAuth;

const status = isSupabaseConfigured
  ? { configured: true, connected: null, reason: 'deferred_until_requested' }
  : { configured: false, connected: false, reason: 'missing_environment' };

window.AfrodarSupabaseStatus = status;
announce(status);
