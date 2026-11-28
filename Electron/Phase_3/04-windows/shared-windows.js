// Used by BOTH index.html and child.html: window list + messaging.
window.windowsUi = {
  me: null,

  async init() {
    windowsUi.me = await window.winApi.whoami();
    windowsUi.renderList(await window.winApi.list());
    window.winApi.onList(windowsUi.renderList);
    window.winApi.onMessage(({ from, text }) => ui.log('#out', `📨 from window #${from}: ${text}`));
    ui.$('#send').addEventListener('click', () => {
      const id = ui.$('#target').value;
      if (!id) return ui.log('#out', 'open another window first');
      ui.run('#out', 'send', () => window.winApi.sendTo(id, ui.$('#msg').value));
    });
    return windowsUi.me;
  },

  renderList(list) {
    const meId = windowsUi.me?.id;
    ui.$('#list').innerHTML = list
      .map((w) => `<li>#${w.id} <span class="tag">${ui.esc(w.kind)}</span> ${w.id === meId ? '<span class="muted">(this one)</span>' : ''}</li>`)
      .join('');
    const others = list.filter((w) => w.id !== meId);
    ui.$('#target').innerHTML = others.length
      ? others.map((w) => `<option value="${w.id}">#${w.id} ${ui.esc(w.kind)}</option>`).join('')
      : '<option value="">(no other windows)</option>';
  },
};
