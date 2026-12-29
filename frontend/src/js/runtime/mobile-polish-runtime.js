/* Afrodar mobile runtime: native lazy image defaults + opt-in haptics. */
(() => {
  const applyImageDefaults = (root) => {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('img').forEach((img) => {
      if (!img.hasAttribute('loading')) img.loading = 'lazy';
      if (!img.hasAttribute('decoding')) img.decoding = 'async';
    });
  };

  const start = () => {
    applyImageDefaults(document);
    const root = document.getElementById('root');
    if (!root || typeof MutationObserver !== 'function') return;
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches?.('img')) {
            if (!node.hasAttribute('loading')) node.loading = 'lazy';
            if (!node.hasAttribute('decoding')) node.decoding = 'async';
          }
          applyImageDefaults(node);
        }
      }
    });
    observer.observe(root, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  // Haptics are strictly opt-in: only elements explicitly marked by a feature.
  document.addEventListener('click', (event) => {
    const target = event.target?.closest?.('[data-afrodar-haptic]');
    if (!target || target.disabled || typeof navigator.vibrate !== 'function') return;
    const duration = Number(target.getAttribute('data-afrodar-haptic')) || 8;
    navigator.vibrate(Math.min(15, Math.max(5, duration)));
  }, { passive: true });
})();
