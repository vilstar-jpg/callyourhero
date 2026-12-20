(() => {
  const API = window.API_BASE;
  const $ = (id) => document.getElementById(id);
  let token = sessionStorage.getItem('adminToken') || '';

  async function api(action, data = {}) {
    const r = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify({ action, ...data }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && action !== 'admin-login') { logout(); throw new Error('unauthorized'); }
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString('bg-BG', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  const fmtDur = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- auth ----------
  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('loginError').hidden = true;
    try {
      const r = await api('admin-login', { password: $('password').value });
      token = r.token;
      sessionStorage.setItem('adminToken', token);
      enter();
    } catch (err) {
      $('loginError').textContent = err.message;
      $('loginError').hidden = false;
    }
  });

  function logout() {
    token = '';
    sessionStorage.removeItem('adminToken');
    $('app').hidden = true;
    $('login').hidden = false;
  }
  $('logout').addEventListener('click', logout);

  function enter() {
    $('login').hidden = true;
    $('app').hidden = false;
    loadCalls();
    loadSettings();
    renderShare();
  }

  // ---------- tabs ----------
  document.querySelectorAll('.tab').forEach((b) =>
    b.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
      document.querySelectorAll('.panel').forEach((p) => (p.hidden = p.id !== `tab-${b.dataset.tab}`));
    }));

  // ---------- calls ----------
  async function loadCalls() {
    const list = $('callList');
    list.innerHTML = '<li class="muted">Зареждане…</li>';
    const { calls } = await api('admin-list-calls');
    if (!calls.length) {
      list.innerHTML = '<li class="muted">Все още няма разговори.</li>';
      return;
    }
    list.innerHTML = calls.map((c) => `
      <li data-id="${esc(c.callId)}">
        <div class="top"><span>${fmtDate(c.startedAt)}</span><span>${fmtDur(c.durationSec)}</span></div>
        <div class="prev">${esc(c.preview) || '<em>без реплики</em>'}</div>
        <div style="margin-top:8px">${c.hasRecording ? '<span class="badge">запис</span>' : '<span class="badge warn">без видео</span>'}</div>
      </li>`).join('');
    list.querySelectorAll('li[data-id]').forEach((li) => li.addEventListener('click', () => openCall(li)));
  }
  $('refreshCalls').addEventListener('click', loadCalls);

  async function openCall(li) {
    document.querySelectorAll('.call-list li').forEach((x) => x.classList.toggle('sel', x === li));
    const box = $('callDetail');
    box.innerHTML = '<p class="empty">Зареждане…</p>';
    const { call, recordingUrl } = await api('admin-get-call', { callId: li.dataset.id });
    if (!call) { box.innerHTML = '<p class="empty">Разговорът не е намерен.</p>'; return; }
    const reasons = { user: 'затворен от клиента', assistant: 'затворен от асистента', 'tab-closed': 'клиентът затвори страницата', disconnected: 'прекъсната връзка' };
    box.innerHTML = `
      ${recordingUrl ? `<video src="${esc(recordingUrl)}" controls playsinline preload="metadata"></video>` : '<p class="empty">Няма видео запис за този разговор.</p>'}
      <div class="meta">
        <span>Начало: ${fmtDate(call.startedAt)}</span>
        <span>Продължителност: ${fmtDur(call.durationSec || 0)}</span>
        ${call.endReason ? `<span>Край: ${esc(reasons[call.endReason] || call.endReason)}</span>` : ''}
        ${call.credits != null ? `<span>Кредити: ${esc(call.credits)}</span>` : ''}
        ${recordingUrl ? `<a href="${esc(recordingUrl)}" download>Изтегли видеото</a>` : ''}
      </div>
      <div class="turns">${(call.transcript || []).map((t) => `
        <div class="turn ${t.role}"><span class="who">${t.role === 'model' ? 'Асистент' : 'Клиент'}</span><span>${esc(t.text)}</span></div>`).join('') || '<p class="empty">Няма текст.</p>'}
      </div>`;
  }

  // ---------- settings ----------
  const form = $('settingsForm');
  let config = {};

  async function loadSettings() {
    ({ config } = await api('admin-get-config'));
    for (const el of form.elements) if (el.name && config[el.name] !== undefined) el.value = config[el.name];
    showPhoto(config.photoUrl);
  }

  function showPhoto(url) {
    $('photoPreview').hidden = !url;
    if (url) $('photoPreview').src = url;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const next = { ...config };
    for (const el of form.elements) if (el.name) next[el.name] = el.value;
    $('saveState').textContent = 'Запазване…';
    try {
      ({ config } = await api('admin-save-config', { config: next }));
      $('saveState').textContent = 'Запазено ✓';
    } catch (err) {
      $('saveState').textContent = 'Грешка: ' + err.message;
    }
  });

  $('photoInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    $('saveState').textContent = 'Качване на снимката…';
    try {
      const { uploadUrl, publicUrl } = await api('admin-photo-upload', { contentType: file.type });
      const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
      if (!put.ok) throw new Error('качването не успя');
      ({ config } = await api('admin-save-config', { config: { ...config, photoUrl: publicUrl } }));
      showPhoto(publicUrl);
      $('saveState').textContent = 'Снимката е запазена ✓';
    } catch (err) {
      $('saveState').textContent = 'Грешка: ' + err.message;
    }
  });

  // ---------- share ----------
  function renderShare() {
    const url = location.origin + '/';
    $('shareUrl').value = url;
    if (window.qrcode) {
      const qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      $('qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
    }
  }
  $('copyBtn').addEventListener('click', () => {
    navigator.clipboard.writeText($('shareUrl').value);
    $('copyBtn').textContent = 'Копирано';
    setTimeout(() => ($('copyBtn').textContent = 'Копирай'), 1500);
  });

  if (token) enter();
})();
