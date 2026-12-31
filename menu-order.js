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
  window.addEventListener('online', refresh);
  window.addEventListener('offline', () => {
    ++serial;
    link.hidden = true;
    if (status) {
      status.textContent = 'Offline. You can still browse the menu.';
      status.hidden = false;
    }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();

// Keep direct category links and a browsable menu without JavaScript. Search stays on this device.
(() => {
  // On a slow connection leave native category links in place until the filters can respond.
  const template = document.getElementById('catalogue-filters');
  if (!template) return;
  const controls = document.importNode(template.content, true);
  const tools = controls.getElementById('catalogue-tools');
  const query = controls.getElementById('catalogue-search');
  const category = controls.getElementById('catalogue-select');
  const status = document.getElementById('catalogue-count');
  const reset = document.getElementById('catalogue-reset');
  const fallback = document.getElementById('catalogue-fallback');
  const sections = [...document.querySelectorAll('.catalogue-category')].map(section => {
    const heading = section.querySelector('h3').textContent;
    category.add(new Option(heading, section.id));
    const items = [...section.querySelectorAll('.catalogue-item')].map(item => ({
      item, text: (heading + ' ' + item.querySelector('.catalogue-item-heading').textContent + ' ' +
        item.querySelector('.catalogue-item-copy > p')?.textContent).toLowerCase()
    }));
    return { section, items, lists: [...section.querySelectorAll('.catalogue-items')] };
  });
  function update(scroll = true) {
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const { section, items, lists } of sections) {
      const relevant = !category.value || category.value === section.id;
      let visible = 0;
      for (const { item, text } of items) {
        item.hidden = !relevant || !words.every(word => text.includes(word));
        if (!item.hidden) visible++;
      }
      for (const list of lists) {
        list.hidden = !list.querySelector('li:not([hidden])');
        if (list.previousElementSibling?.matches('.catalogue-subheading')) list.previousElementSibling.hidden = list.hidden;
      }
      section.hidden = !visible;
      count += visible;
    }
    status.textContent = count === 0 ? 'No matches. Try another name or category.'
      : words.length ? count + (count === 1 ? ' item found' : ' items found') : '';
    reset.hidden = count > 0;
    if (scroll && document.getElementById('menu-prices').getBoundingClientRect().top < 0) {
      tools.parentElement.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
  function clear() {
    category.value = query.value = '';
    update();
  }
  query.addEventListener('input', update);
  category.addEventListener('change', update);
  reset.addEventListener('click', () => { clear(); query.focus(); });
  window.addEventListener('hashchange', () => {
    const target = sections.find(({section}) => '#' + section.id === location.hash);
    if (target) { clear(); target.section.scrollIntoView(); }
  });
  // WebKit can reset search fields after pageshow and its first animation frame.
  window.addEventListener('pageshow', () => setTimeout(() => update(false), 0));
  if (fallback.open) {
    fallback.addEventListener('toggle', () => { if (!fallback.open) fallback.hidden = true; });
  } else fallback.hidden = true;
  tools.hidden = false;
  template.replaceWith(controls);
  update(false);
})();
