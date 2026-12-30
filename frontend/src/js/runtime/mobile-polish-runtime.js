/* Afrodar performance defaults: prioritize the first viewport, defer offscreen media. */
(() => {
  const configureImage = (img) => {
    if (!img || img.tagName !== 'IMG') return;
    if (img.hasAttribute('loading')) return;
    let visible = false;
    try {
      const rect = img.getBoundingClientRect();
      visible = rect.width > 0 && rect.height > 0 &&
        rect.bottom > 0 && rect.right > 0 &&
        rect.top < window.innerHeight * 1.25 &&
        rect.left < window.innerWidth;
    } catch (_) {}
    img.loading = visible ? 'eager' : 'lazy';
    img.decoding = 'async';
    if (visible && !img.hasAttribute('fetchpriority')) img.fetchPriority = 'high';
  };

  const start = () => {
    const root = document.getElementById('root');
    if (!root) return;
    root.querySelectorAll('img').forEach(configureImage);
    if (typeof MutationObserver !== 'function') return;
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.tagName === 'IMG') configureImage(node);
          node.querySelectorAll?.('img').forEach(configureImage);
        }
      }
    });
    observer.observe(root, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else start();

  document.addEventListener('click', (event) => {
    const target = event.target?.closest?.('[data-afrodar-haptic]');
    if (!target || target.disabled || typeof navigator.vibrate !== 'function') return;
    const duration = Number(target.getAttribute('data-afrodar-haptic')) || 8;
    navigator.vibrate(Math.min(15, Math.max(5, duration)));
  }, { passive: true });
})();
