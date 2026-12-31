'use strict';
function bindPreferences() {
  const glyphs = {
    language: 'globe',
    keys: 'logs',
    launch: 'power',
    latency: 'pulse',
    routing: 'route',
    connection: 'signal',
    title: 'picture',
    appearance: 'sun',
    effects: 'moon',
    device: 'shield',
    schedule: 'clock',
    core: 'cpu',
    about: 'settings'
  };
  for (const h of $$('#view-settings .card h3[data-i18n]')) {
    const title = el('span');
    title.dataset.i18n = h.dataset.i18n;
    delete h.dataset.i18n;
    h.innerHTML = svg(glyphs[title.dataset.i18n.split('.').pop()] || 'settings');
    h.append(title);
  }
  $('#pref-city').onclick = () => $('#wall-btn').click();
  $('#btn-versions').onclick = async () => {
    const { version, electron, core } = app.info;
    const number = core?.match(/\b\d+\.\d+\.\d+\b/)?.[0] || '—';
    await bridge.writeClipboard(
      ['Flux Next ' + version, 'Electron ' + electron, 'sing-box ' + number, 'Windows x64'].join('\n')
    );
    toast(t('pref.copied'));
  };
  const install = $('#btn-install');
  install.onclick = async () => {
    if (!(await ask('pref.confirm', t('pref.details'), 'pref.install'))) return;
    install.disabled = true;
    install.textContent = t('pref.wait');
    try {
      const result = await bridge.installCore();
      if (!result) return toast(t('pref.error'));
      app.core = result;
      await version();
      renderStatus();
      toast(t('messages.coreFound'));
    } finally {
      install.disabled = false;
      install.textContent = t('pref.install');
    }
  };

  const box = $('.pref-search'),
    query = $('#pref-query'),
    results = $('#pref-results');
  function close() {
    results.hidden = true;
    results.replaceChildren();
    query.value = '';
  }
  function jump(target) {
    close();
    switchTab(target.closest('.settings-pane').dataset.pane);
    const row =
      target.closest('label,.wall-grid,#accent-row,#theme-seg,.info-row') ||
      (target.matches('h3,h4') ? target.closest('.card') : target);
    row.tabIndex = -1;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center' });
    if (!document.body.classList.contains('no-anim'))
      row.animate([{ backgroundColor: 'var(--soft)' }, { backgroundColor: 'transparent' }], 1100);
  }
  const normal = (s) => s.toLowerCase().replaceAll('ё', 'е').trim();
  query.oninput = () => {
    const term = normal(query.value);
    results.replaceChildren();
    results.hidden = !term;
    if (!term) return;
    const matches = [];
    for (const target of $$('.settings-pane :is(label,h3,h4,button,.info-row)')) {
      if (target.hidden || target.id === 'pref-city' || target.dataset.accent) continue;
      const label = target.querySelector('b,span')?.textContent || target.textContent;
      const hint = target.querySelector('small')?.textContent || '';
      const row = target.closest('.settings-pane').dataset.pane;
      if (!normal(label + ' ' + hint).includes(term)) continue;
      const button = el('button');
      button.append(el('span', '', label.trim()), el('small', '', t('settings.tabs.' + row)));
      button.onclick = () => jump(target);
      matches.push({ button, rank: normal(label).includes(term) ? 0 : 1 });
    }
    for (const match of matches.sort((a, b) => a.rank - b.rank)) results.append(match.button);
    if (!matches.length) results.append(el('p', '', t('pref.none')));
    results.scrollTop = 0;
  };
  box.onkeydown = (e) => {
    const items = [query, ...$$('#pref-results button')];
    const index = items.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      close();
      query.focus();
    } else if (e.key === 'Enter' && index === 0) {
      e.preventDefault();
      items[1]?.click();
    } else if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      items[(index + items.length + (e.key === 'ArrowUp' ? -1 : 1)) % items.length].focus();
    }
    e.stopPropagation();
  };
  box.onfocusout = (e) => {
    if (!box.contains(e.relatedTarget)) close();
  };
  document.addEventListener('keydown', (e) => {
    if (view === 'settings' && e.ctrlKey && e.code === 'KeyF' && !$('dialog[open]')) {
      e.preventDefault();
      query.focus();
      query.select();
    }
  });
}
