(() => {
  const API = window.API_BASE;
  const $ = (id) => document.getElementById(id);

  const api = (action, data = {}) =>
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...data }) })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
        return j;
      });

  // ---------- Live client that also feeds the assistant's voice into the recording ----------
  // Same playback as the SDK, plus a second connection to `this.tap`.
  class RecordingLive extends OpenKBS.Live {
    _play(b64) {
      const ctx = this.playCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const pcm = new Int16Array(bytes.buffer, 0, Math.floor(bytes.byteLength / 2));
      const buf = ctx.createBuffer(1, pcm.length, 24000);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      if (this.tap) src.connect(this.tap);
      const at = Math.max(ctx.currentTime + 0.02, this.nextPlayAt);
      src.start(at);
      this.nextPlayAt = at + buf.duration;
      this.sources.add(src);
      src.onended = () => this.sources.delete(src);
      this._setState('speaking');
    }
  }

  // ---------- state ----------
  let cfg = {};
  let live, camStream, audioCtx, analyser, recDest, recorder, recChunks = [], recMime = '';
  let callId, sig, startedAt, timerInt, saveInt, drawInt, levelRaf;
  let transcript = [];
  let ended = false, endRequested = false, closedInfo = null;
  let photoImg = null;

  // ---------- lobby ----------
  function initials(name) {
    return (name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  }

  async function loadLobby() {
    try {
      cfg = await api('config');
    } catch {
      cfg = {};
    }
    document.title = `Видео разговор · ${cfg.companyName || ''}`;
    $('lobbyCompany').textContent = cfg.companyName || '';
    $('lobbyName').textContent = cfg.assistantName || 'Видео консултант';
    $('lobbyRole').textContent = cfg.role || '';
    $('lobbyDisclosure').textContent = cfg.disclosure || '';
    $('callName').textContent = cfg.assistantName || '';
    $('lobbyInitials').textContent = $('avatarInitials').textContent = initials(cfg.assistantName);
    if (cfg.photoUrl) {
      for (const el of [$('lobbyPhoto'), $('avatarPhoto')]) {
        el.src = cfg.photoUrl;
        el.hidden = false;
      }
      $('lobbyInitials').hidden = $('avatarInitials').hidden = true;
      photoImg = $('avatarPhoto');
    }
  }

  // ---------- call ----------
  async function startCall() {
    const btn = $('startBtn');
    btn.disabled = true;
    $('lobbyError').hidden = true;
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      btn.disabled = false;
      return showLobbyError('Нямаме достъп до камерата или микрофона. Разрешете ги от настройките на браузъра и опитайте пак.');
    }

    // One audio context for playback + recording (created inside the click so it may play sound).
    audioCtx = new AudioContext();
    recDest = audioCtx.createMediaStreamDestination();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    const tap = audioCtx.createGain();
    tap.connect(recDest);
    tap.connect(analyser);
    audioCtx.createMediaStreamSource(camStream).connect(recDest); // the client's voice into the recording only

    let data;
    try {
      data = await api('live-session');
    } catch (e) {
      cleanupMedia();
      btn.disabled = false;
      return showLobbyError('Асистентът не е достъпен в момента. Моля, опитайте отново след малко.');
    }
    callId = data.callId;
    sig = data.sig;

    $('lobby').hidden = true;
    $('call').hidden = false;
    $('selfView').srcObject = camStream;

    live = new RecordingLive({ session: data.session });
    live.playCtx = audioCtx;
    live.tap = tap;
    wireLive();

    // The SDK opens its own microphone; hand it a clone of ours so the phone has one capture.
    const realGUM = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async () => new MediaStream([camStream.getAudioTracks()[0].clone()]);
    try {
      await live.start();
    } catch (e) {
      navigator.mediaDevices.getUserMedia = realGUM;
      setStatus('Връзката не успя');
      return endCall('connect-failed');
    }
    navigator.mediaDevices.getUserMedia = realGUM;

    startRecording();
    startedAt = Date.now();
    timerInt = setInterval(tick, 1000);
    saveInt = setInterval(() => saveCall(false), 20000);
    levelLoop();
    // Start the conversation: the instruction tells the assistant how to greet.
    live.sendText('(Клиентът се свърза по видео. Започни разговора.)');
  }

  function wireLive() {
    live.on('state', (s) => {
      $('avatar').dataset.state = s;
      if (s === 'listening') setStatus('Слуша');
      if (s === 'speaking') setStatus('Говори');
    });
    live.on('transcript', ({ role, text }) => {
      if (!text?.trim()) return;
      const last = transcript[transcript.length - 1];
      // Captions arrive in fragments; glue consecutive fragments of the same speaker.
      if (last && last.role === role && Date.now() - last.t < 4000) {
        last.text = (last.text + ' ' + text.trim()).replace(/\s+/g, ' ');
        last.t = Date.now();
      } else {
        transcript.push({ role, text: text.trim(), at: new Date().toISOString(), t: Date.now() });
      }
      renderCaptions();
    });
    live.on('tool', ({ name }) => {
      if (name === 'end_call') {
        endRequested = true;
        setTimeout(() => endCall('assistant'), 8000); // fallback if no turn_complete arrives
        return { status: 'ok', message: 'Разговорът ще бъде затворен след довиждането.' };
      }
    });
    live.on('turn_complete', () => {
      if (endRequested) setTimeout(() => endCall('assistant'), 1500);
    });
    live.on('closed', (m) => {
      closedInfo = m;
      endCall(m?.reason || 'closed');
    });
    live.on('close', () => endCall('disconnected'));
    live.on('error', (e) => console.warn('[live]', e.message));
  }

  function renderCaptions() {
    const box = $('captions');
    box.innerHTML = '';
    for (const t of transcript.slice(-2)) {
      const div = document.createElement('div');
      div.className = 'cap ' + t.role;
      div.textContent = t.text.length > 220 ? '…' + t.text.slice(-220) : t.text;
      box.appendChild(div);
    }
  }

  // Speaking glow driven by the assistant's real voice level.
  function levelLoop() {
    const buf = new Uint8Array(analyser.fftSize);
    const glow = $('avatarGlow');
    const step = () => {
      if (ended) return;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
      const lvl = Math.min(1, Math.sqrt(sum / buf.length) * 4);
      glow.style.boxShadow = `inset 0 0 ${40 + lvl * 80}px ${lvl * 6}px rgba(61,220,151,${(lvl * 0.45).toFixed(2)})`;
      levelRaf = requestAnimationFrame(step);
    };
    step();
  }

  function tick() {
    const s = Math.floor((Date.now() - startedAt) / 1000);
    $('callTimer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function setStatus(t) { $('callStatus').textContent = t; }

  // ---------- recording: assistant full frame + client picture-in-picture ----------
  function startRecording() {
    const W = 720, H = 1280;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    const self = $('selfView');

    const cover = (src, sw, sh, x, y, w, h) => {
      const r = Math.max(w / sw, h / sh);
      const cw = w / r, ch = h / r;
      g.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, x, y, w, h);
    };
    const draw = () => {
      g.fillStyle = '#0b0f14';
      g.fillRect(0, 0, W, H);
      if (photoImg?.complete && photoImg.naturalWidth) cover(photoImg, photoImg.naturalWidth, photoImg.naturalHeight, 0, 0, W, H);
      else {
        g.fillStyle = '#1f6f5c';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#fff';
        g.font = '700 160px sans-serif';
        g.textAlign = 'center';
        g.fillText(initials(cfg.assistantName), W / 2, H / 2);
      }
      if (self.videoWidth && camStream.getVideoTracks()[0]?.enabled) {
        g.save();
        g.translate(W - 24, 24);
        g.scale(-1, 1);
        cover(self, self.videoWidth, self.videoHeight, 0, 0, 220, 293);
        g.restore();
      }
      g.fillStyle = 'rgba(0,0,0,.5)';
      g.fillRect(0, H - 60, W, 60);
      g.fillStyle = '#fff';
      g.font = '24px sans-serif';
      g.textAlign = 'left';
      g.fillText(`${new Date().toLocaleString('bg-BG')}  ·  ${callId}`, 20, H - 22);
    };
    draw();
    drawInt = setInterval(draw, 1000 / 20); // setInterval keeps drawing when the tab is in the background

    const stream = new MediaStream([...canvas.captureStream(20).getVideoTracks(), ...recDest.stream.getAudioTracks()]);
    recMime = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a', 'video/mp4']
      .find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
    try {
      recorder = new MediaRecorder(stream, { ...(recMime && { mimeType: recMime }), videoBitsPerSecond: 900_000 });
    } catch (e) {
      console.warn('recording not supported', e);
      return;
    }
    recMime = recorder.mimeType || recMime || 'video/webm';
    recorder.ondataavailable = (e) => e.data?.size && recChunks.push(e.data);
    recorder.start(5000);
  }

  function stopRecording() {
    return new Promise((resolve) => {
      if (!recorder || recorder.state === 'inactive') return resolve(null);
      recorder.onstop = () => resolve(new Blob(recChunks, { type: recMime }));
      recorder.stop();
    });
  }

  // ---------- saving ----------
  function payload(final, extra = {}) {
    return {
      callId, sig, final,
      transcript: transcript.map(({ role, text, at }) => ({ role, text, at })),
      durationSec: startedAt ? Math.round((Date.now() - startedAt) / 1000) : 0,
      userAgent: navigator.userAgent,
      ...extra,
    };
  }

  function saveCall(final, extra) {
    if (!callId) return Promise.resolve();
    return api('save-call', payload(final, extra)).catch((e) => console.warn('save failed', e));
  }

  function uploadBlob(url, blob, type) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url);
      xhr.setRequestHeader('Content-Type', type);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) $('uploadProgress').firstElementChild.style.width = `${(e.loaded / e.total) * 100}%`;
      };
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}`)));
      xhr.onerror = () => reject(new Error('upload failed'));
      xhr.send(blob);
    });
  }

  async function endCall(reason) {
    if (ended) return;
    ended = true;
    clearInterval(timerInt);
    clearInterval(saveInt);
    cancelAnimationFrame(levelRaf);

    const blob = await stopRecording();
    clearInterval(drawInt);
    try { live?.stop(); } catch {}
    cleanupMedia();

    $('call').hidden = true;
    $('ended').hidden = false;

    let recordingKey;
    try {
      if (blob?.size) {
        const up = await api('recording-upload', { callId, sig, mimeType: recMime });
        await uploadBlob(up.uploadUrl, blob, up.contentType);
        recordingKey = up.key;
      }
      await saveCall(true, { recordingKey, endReason: reason, credits: closedInfo?.credits });
      $('endedText').textContent = 'Благодарим ви за разговора!';
    } catch (e) {
      console.error(e);
      await saveCall(true, { endReason: reason, credits: closedInfo?.credits });
      $('endedText').textContent = 'Благодарим ви за разговора! (записът не можа да бъде качен)';
    }
    $('uploadProgress').hidden = true;
    $('againBtn').hidden = false;
  }

  function cleanupMedia() {
    camStream?.getTracks().forEach((t) => t.stop());
    audioCtx?.close().catch(() => {});
  }

  function showLobbyError(msg) {
    $('lobbyError').textContent = msg;
    $('lobbyError').hidden = false;
  }

  // ---------- controls ----------
  $('startBtn').addEventListener('click', startCall);
  $('endBtn').addEventListener('click', () => endCall('user'));
  $('againBtn').addEventListener('click', () => location.reload());
  $('micBtn').addEventListener('click', (e) => {
    const muted = !live?.muted;
    live?.setMuted(muted);
    camStream.getAudioTracks().forEach((t) => (t.enabled = !muted));
    e.currentTarget.classList.toggle('muted', muted);
  });
  $('camBtn').addEventListener('click', (e) => {
    const track = camStream.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    e.currentTarget.classList.toggle('muted', !track.enabled);
    $('selfView').classList.toggle('off', !track.enabled);
  });
  $('ccBtn').addEventListener('click', (e) => {
    const on = e.currentTarget.classList.toggle('active');
    $('captions').classList.toggle('hide', !on);
  });

  // Closing the tab mid-call: keep at least the transcript.
  window.addEventListener('pagehide', () => {
    if (callId && !ended) {
      navigator.sendBeacon(API, new Blob([JSON.stringify({ action: 'save-call', ...payload(true, { endReason: 'tab-closed' }) })], { type: 'text/plain' }));
    }
  });

  loadLobby();
})();
