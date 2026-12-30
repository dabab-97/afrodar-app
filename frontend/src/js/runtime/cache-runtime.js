const isSupported = 'serviceWorker' in navigator;
const isSecure = window.isSecureContext || location.hostname === 'localhost';

if (isSupported && isSecure) {
  const register = () => navigator.serviceWorker.register('/afrodar-app/sw.js', { scope: '/afrodar-app/' }).catch(() => {});
  if ('requestIdleCallback' in window) window.requestIdleCallback(register, { timeout: 2500 });
  else window.setTimeout(register, 1200);
}
