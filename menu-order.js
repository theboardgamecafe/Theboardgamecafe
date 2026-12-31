// Match the current ordering session, including a kitchen paused during café hours.
(() => {
  const link = document.getElementById('order-in-app');
  const status = document.getElementById('order-hours');
  const api = ((link && link.dataset.orderApi) || '').trim().replace(/\/$/, '');
  if (!link || !api) return;
  let serial = 0;
  async function refresh() {
    const current = ++serial;
    link.hidden = true;
    if (status) status.hidden = true;
    try {
      const response = await fetch(api + '/api/ordering/menu', { cache:'no-store', headers:{Accept:'application/json'}, signal:AbortSignal.timeout(8000) });
      if (!response.ok) return;
      const menu = await response.json();
      if (current !== serial || menu?.live !== true || menu.preview) return;
      link.hidden = menu.open !== true;
      if (status && menu.open === false) {
        status.textContent = menu.closedMessage || 'Table ordering is paused.';
        status.hidden = false;
      }
    } catch (_) { /* The full café menu remains available. */ }
  }
  refresh();
  window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
