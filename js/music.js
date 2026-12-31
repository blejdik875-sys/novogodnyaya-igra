'use strict';

/* ==================== ФОНОВАЯ МУЗЫКА И ПЛЕЙЛИСТ ==================== */
const bgMusic = (() => {
  const DB_NAME = 'ny_svoya_igra_media';
  const STORE = 'files';
  const LEGACY_KEY = 'bg-audio';
  const MAX_FILE = 30 * 1024 * 1024;
  const AUDIO_EXT_RE = /\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|weba|webm)$/i;
  const AUDIO_ACCEPT = 'audio/*,.mp3,.ogg,.oga,.wav,.m4a,.aac,.flac,.opus,.weba,.webm';

  const fileUrls = {};           // id трека -> blob: URL
  const knownFileKeys = new Set(); // все ключи IndexedDB, которые мы создавали в этой сессии
  const failedKeys = new Set();  // ключи треков, которые не загрузились
  let unlocked = false;
  let blocked = false;
  let ctx = null;
  let master = null;
  let timerId = null;
  let melodyPlaying = false;
  let melodyIdx = 0;
  let melodyNextT = 0;
  let activeOsc = [];
  let audioEl = null;

  /* ---------- IndexedDB для аудиофайлов ---------- */
  function openDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB недоступен')); return; }
      let req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (err) { reject(err); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Ошибка IndexedDB'));
    });
  }
  async function dbPut(key, val) {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Ошибка записи'));
        tx.onabort = () => reject(tx.error || new Error('Ошибка записи'));
      });
    } finally { db.close(); }
  }
  async function dbGet(key) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } finally { db.close(); }
  }
  async function dbDel(key) {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally { db.close(); }
  }

  /* ---------- Встроенная мелодия (Jingle Bells, общественное достояние) ---------- */
  const N = {
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99
  };
  const UNIT = 0.31;
  const MELODY = [
    [N.E4, 1], [N.E4, 1], [N.E4, 2],
    [N.E4, 1], [N.E4, 1], [N.E4, 2],
    [N.E4, 1], [N.G4, 1], [N.C4, 1.5], [N.D4, 0.5], [N.E4, 4],
    [N.F4, 1], [N.F4, 1], [N.F4, 1.5], [N.F4, 0.5],
    [N.F4, 1], [N.E4, 1], [N.E4, 1], [N.E4, 0.5], [N.E4, 0.5],
    [N.E4, 1], [N.D4, 1], [N.D4, 1], [N.E4, 1], [N.D4, 2], [N.G4, 2],
    [N.E4, 1], [N.E4, 1], [N.E4, 2],
    [N.E4, 1], [N.E4, 1], [N.E4, 2],
    [N.E4, 1], [N.G4, 1], [N.C4, 1.5], [N.D4, 0.5], [N.E4, 4],
    [N.F4, 1], [N.F4, 1], [N.F4, 1.5], [N.F4, 0.5],
    [N.F4, 1], [N.E4, 1], [N.E4, 1], [N.E4, 0.5], [N.E4, 0.5],
    [N.G4, 1], [N.G4, 1], [N.F4, 1], [N.D4, 1], [N.C4, 4]
  ];

  function volumeLevel() {
    const v = state && state.settings ? Number(state.settings.bgVolume) || 0 : 30;
    return Math.max(0, Math.min(100, v)) / 100;
  }
  function masterVolume() {
    return volumeLevel() * 0.34;
  }

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = masterVolume();
        master.connect(ctx.destination);
      } catch (err) {
        ctx = null; master = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (err) { /* ignore */ }
    }
    return ctx;
  }

  function playTone(freq, when, dur) {
    if (!ctx || !master) return;
    try {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      const g2 = ctx.createGain();
      o1.type = 'triangle';
      o1.frequency.value = freq;
      o2.type = 'sine';
      o2.frequency.value = freq * 2;
      g2.gain.value = 0.22;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.6, when + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.1, dur));
      o2.connect(g2);
      g2.connect(g);
      o1.connect(g);
      g.connect(master);
      o1.start(when);
      o2.start(when);
      o1.stop(when + dur + 0.06);
      o2.stop(when + dur + 0.06);
      activeOsc.push(o1, o2);
      o1.onended = () => { activeOsc = activeOsc.filter(n => n !== o1 && n !== o2); };
    } catch (err) { /* ignore */ }
  }

  function scheduleMelody() {
    if (!ctx || !melodyPlaying) return;
    const horizon = ctx.currentTime + 0.55;
    let guard = 0;
    while (melodyNextT < horizon && guard < 64) {
      const note = MELODY[melodyIdx];
      const dur = note[1] * UNIT;
      playTone(note[0], melodyNextT, Math.max(0.12, dur * 0.96));
      melodyNextT += dur;
      melodyIdx = (melodyIdx + 1) % MELODY.length;
      guard++;
    }
  }

  function startMelody() {
    if (!ensureCtx()) return;
    if (melodyPlaying) return;
    melodyPlaying = true;
    melodyIdx = 0;
    melodyNextT = ctx.currentTime + 0.1;
    scheduleMelody();
    timerId = setInterval(scheduleMelody, 130);
  }

  function stopMelody() {
    melodyPlaying = false;
    if (timerId) { clearInterval(timerId); timerId = null; }
    activeOsc.forEach(n => { try { n.stop(); } catch (err) { /* ignore */ } });
    activeOsc = [];
  }

  /* ---------- Плейлист ---------- */
  function playlist() {
    return state && state.settings && Array.isArray(state.settings.bgPlaylist) ? state.settings.bgPlaylist : [];
  }
  function customList() {
    return playlist().filter(t => t.type !== 'builtin');
  }
  function trackById(id) {
    return playlist().find(t => t.id === id) || null;
  }
  function currentTrack() {
    const list = playlist();
    if (!list.length) return { id: 'builtin', type: 'builtin', name: 'Встроенная мелодия' };
    return list.find(t => t.id === (state && state.settings && state.settings.bgCurrentId)) || list[0];
  }
  function keyForId(id) {
    return id === 'legacy-file' ? LEGACY_KEY : 'bg-file-' + id;
  }
  function displayName(t) {
    if (!t) return 'Встроенная мелодия';
    if (t.name) return t.name;
    if (t.type === 'file') return 'Аудиофайл';
    if (t.type === 'url') return 'Музыка по ссылке';
    return 'Встроенная мелодия';
  }
  function resolveSrc(t) {
    if (!t) return '';
    if (t.type === 'file') return fileUrls[t.id] || '';
    if (t.type === 'url') return t.url || '';
    return '';
  }
  function trackInfo() {
    return currentTrack();
  }

  /* ---------- Воспроизведение ---------- */
  function ensureAudioEl() {
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.preload = 'auto';
      audioEl.addEventListener('error', () => {
        if (!audioEl.dataset.active) return;
        const key = audioEl.dataset.key || '';
        if (key) failedKeys.add(key);
        stopCustom();
        updateMusicUI();
        toast('Не удалось воспроизвести аудио. Проверьте ссылку или выберите другой трек.', 'error', 4000);
        advanceAfterFailure();
      });
      audioEl.addEventListener('ended', onTrackEnded);
    }
    return audioEl;
  }

  function stopCustom() {
    if (!audioEl) return;
    delete audioEl.dataset.active;
    try { audioEl.pause(); } catch (err) { /* ignore */ }
    if (audioEl.dataset.key) {
      delete audioEl.dataset.key;
      try { audioEl.removeAttribute('src'); audioEl.load(); } catch (err) { /* ignore */ }
    }
  }

  function syncPlayback(forcePlay) {
    if (!state || !state.settings) return;
    const want = !!state.settings.bgMusic;
    const t = currentTrack();
    if (!t || t.type === 'builtin') {
      stopCustom();
      if (want && (unlocked || forcePlay)) {
        unlocked = unlocked || !!forcePlay;
        startMelody();
      } else {
        stopMelody();
      }
      return;
    }
    stopMelody();
    const src = resolveSrc(t);
    if (!src) {
      stopCustom();
      blocked = false;
      updateMusicUI();
      return;
    }
    const el = ensureAudioEl();
    const key = t.id + '|' + src;
    el.loop = customList().length < 2;
    if (failedKeys.has(key)) {
      stopCustom();
      updateMusicUI();
      return;
    }
    if (el.dataset.key !== key) {
      try { el.pause(); } catch (err) { /* ignore */ }
      el.dataset.key = key;
      el.src = src;
      try { el.load(); } catch (err) { /* ignore */ }
    }
    el.volume = volumeLevel();
    if (want && (unlocked || forcePlay)) {
      unlocked = unlocked || !!forcePlay;
      el.dataset.active = '1';
      let p = null;
      try { p = el.play(); } catch (err) { p = null; }
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (audioEl && audioEl.dataset.active && audioEl.dataset.key === key) {
            blocked = true;
            try { audioEl.pause(); } catch (err) { /* ignore */ }
            updateMusicUI();
          }
        });
      }
    } else {
      delete el.dataset.active;
      try { el.pause(); } catch (err) { /* ignore */ }
    }
  }

  function onTrackEnded() {
    if (!audioEl || !audioEl.dataset.active) return;
    const customs = customList();
    if (customs.length < 2) return;
    const cur = currentTrack();
    const idx = customs.findIndex(t => t.id === cur.id);
    if (idx < 0) return;
    const next = customs[(idx + 1) % customs.length];
    if (next) playTrack(next.id, true, true);
  }

  function advanceAfterFailure() {
    const customs = customList();
    if (customs.length < 2) return;
    const cur = currentTrack();
    const idx = customs.findIndex(t => t.id === cur.id);
    for (let step = 1; step < customs.length; step++) {
      const cand = customs[(idx + step) % customs.length];
      const key = cand.id + '|' + resolveSrc(cand);
      if (resolveSrc(cand) && !failedKeys.has(key)) {
        state.settings.bgCurrentId = cand.id;
        saveStateNow();
        syncPlayback(unlocked || !!state.settings.bgMusic);
        updateMusicUI();
        syncEditorIfOpen();
        return;
      }
    }
  }

  function playTrack(id, play, auto) {
    const t = trackById(id);
    if (!t) return false;
    state.settings.bgCurrentId = t.id;
    if (play) {
      state.settings.bgMusic = true;
      unlocked = true;
      blocked = false;
      failedKeys.delete(t.id + '|' + resolveSrc(t));
    }
    saveStateNow();
    syncPlayback(!!play);
    updateMusicUI();
    if (!auto) syncEditorIfOpen();
    return true;
  }

  function selectTrack(id, play) {
    return playTrack(id, play, false);
  }

  function nextTrack(step) {
    const list = playlist();
    if (list.length < 2) return;
    const cur = currentTrack();
    let idx = list.findIndex(t => t.id === cur.id);
    if (idx < 0) idx = 0;
    const n = list.length;
    const target = list[((idx + step) % n + n) % n];
    selectTrack(target.id, !!state.settings.bgMusic);
  }

  /* ---------- UI ---------- */
  function volumeIcon(v) {
    return v <= 0 ? '🔇' : v < 34 ? '🔈' : v < 67 ? '🔉' : '🔊';
  }

  function updateMusicUI() {
    const s = state && state.settings ? state.settings : null;
    const on = !!(s && s.bgMusic);
    const vol = s ? Math.max(0, Math.min(100, Number(s.bgVolume) || 0)) : 0;
    const list = playlist();
    const cur = currentTrack();
    const idx = Math.max(0, list.findIndex(t => t.id === cur.id));

    const toggle = $('#musicToggle');
    if (toggle) {
      toggle.textContent = on ? '🎵' : '🔇';
      toggle.classList.toggle('on', on);
      toggle.title = on ? 'Выключить фоновую музыку' : 'Включить фоновую музыку';
      toggle.setAttribute('aria-label', toggle.title);
      toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const dock = $('#musicDock');
    if (dock) dock.classList.toggle('is-off', !on);

    const label = $('#musicLabel');
    if (label) {
      const name = displayName(cur);
      label.textContent = list.length > 1 ? name + ' · ' + (idx + 1) + '/' + list.length : name;
      label.title = name;
    }
    const prev = $('#musicPrev');
    const next = $('#musicNext');
    if (prev) prev.disabled = list.length < 2;
    if (next) next.disabled = list.length < 2;

    const volEl = $('#musicVolume');
    if (volEl && document.activeElement !== volEl) volEl.value = String(vol);
    const volVal = $('#musicVolumeVal');
    if (volVal) volVal.textContent = vol + '%';
    const volIcon = $('#musicVolIcon');
    if (volIcon) volIcon.textContent = volumeIcon(vol);

    const edRange = document.querySelector('#editorBody [data-setting="bgVolume"]');
    if (edRange && document.activeElement !== edRange) edRange.value = String(vol);
    const edVal = $('#edBgVolVal');
    if (edVal) edVal.textContent = vol + '%';
  }

  function syncEditorIfOpen() {
    const overlay = $('#editorOverlay');
    if (!overlay || overlay.classList.contains('hidden')) return;
    if (typeof editorTab !== 'undefined' && editorTab === 'settings' && typeof renderEditor === 'function') {
      renderEditor();
    }
  }

  function setVolume(v, fromEditor) {
    if (!state || !state.settings) return;
    let n = Math.round(Number(v));
    if (!Number.isFinite(n)) n = 30;
    n = Math.max(0, Math.min(100, n));
    state.settings.bgVolume = n;
    if (master) master.gain.value = masterVolume();
    if (audioEl) audioEl.volume = n / 100;
    updateMusicUI();
    if (fromEditor) {
      const dockRange = $('#musicVolume');
      if (dockRange) dockRange.value = String(n);
    } else {
      const edRange = document.querySelector('#editorBody [data-setting="bgVolume"]');
      if (edRange) edRange.value = String(n);
    }
  }

  function onGesture(e) {
    const inDock = e.target && e.target.closest ? e.target.closest('#musicDock') : null;
    if (inDock) { unlocked = true; return; }
    if (!unlocked) {
      unlocked = true;
      syncPlayback(true);
      return;
    }
    if (blocked && state && state.settings && state.settings.bgMusic) {
      blocked = false;
      syncPlayback(true);
    }
  }

  function armUnlock() {
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => {
      document.addEventListener(ev, onGesture, { capture: true, passive: true });
    });
  }

  function bindDock() {
    const toggle = $('#musicToggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const s = state.settings;
        s.bgMusic = !s.bgMusic;
        unlocked = true;
        blocked = false;
        if (s.bgMusic) {
          const ct = currentTrack();
          failedKeys.delete(ct.id + '|' + resolveSrc(ct));
        }
        saveStateNow();
        syncPlayback(true);
        updateMusicUI();
        if (typeof sound !== 'undefined' && sound.click) sound.click();
        toast(s.bgMusic ? 'Фоновая музыка включена 🎵' : 'Фоновая музыка выключена', s.bgMusic ? 'success' : 'info');
      });
    }
    const prev = $('#musicPrev');
    const next = $('#musicNext');
    if (prev) prev.addEventListener('click', () => { nextTrack(-1); if (typeof sound !== 'undefined' && sound.click) sound.click(); });
    if (next) next.addEventListener('click', () => { nextTrack(1); if (typeof sound !== 'undefined' && sound.click) sound.click(); });
    const vol = $('#musicVolume');
    if (vol) {
      vol.addEventListener('input', () => {
        setVolume(parseInt(vol.value, 10), false);
        scheduleSave();
      });
    }
  }

  /* ---------- Управление плейлистом ---------- */
  async function addFiles(files) {
    const arr = Array.from(files || []);
    const result = { added: [], skipped: [], storedAll: true };
    for (const file of arr) {
      if (!file) continue;
      const name = String(file.name || 'Аудиофайл');
      const okName = AUDIO_EXT_RE.test(name);
      const okType = !!file.type && file.type.indexOf('audio/') === 0;
      if (!(okName || okType)) {
        result.skipped.push({ name, reason: 'это не аудиофайл' });
        continue;
      }
      if (!file.size) {
        result.skipped.push({ name, reason: 'файл пустой' });
        continue;
      }
      if (file.size > MAX_FILE) {
        result.skipped.push({ name, reason: 'файл больше 30 МБ' });
        continue;
      }
      const id = 'pl-' + uid();
      try {
        fileUrls[id] = URL.createObjectURL(file);
      } catch (err) {
        result.skipped.push({ name, reason: 'не удалось открыть файл' });
        continue;
      }
      const key = keyForId(id);
      knownFileKeys.add(key);
      try { await dbPut(key, file); } catch (err) { result.storedAll = false; }
      const track = { id, type: 'file', name: name.trim().slice(0, 80) || 'Аудиофайл' };
      playlist().push(track);
      result.added.push(track);
    }
    if (result.added.length) {
      const first = result.added[0];
      state.settings.bgCurrentId = first.id;
      state.settings.bgMusic = true;
      unlocked = true;
      blocked = false;
      failedKeys.delete(first.id + '|' + resolveSrc(first));
      saveStateNow();
      syncPlayback(true);
      updateMusicUI();
    }
    return result;
  }

  function addUrl(url, name) {
    url = String(url || '').trim();
    if (!/^https?:\/\//i.test(url)) throw new Error('Ссылка должна начинаться с http:// или https://');
    const id = 'pl-' + uid();
    const track = {
      id,
      type: 'url',
      name: String(name || '').trim().slice(0, 80) || 'Музыка по ссылке',
      url: url.slice(0, 2000)
    };
    playlist().push(track);
    state.settings.bgCurrentId = id;
    state.settings.bgMusic = true;
    unlocked = true;
    blocked = false;
    failedKeys.delete(id + '|' + track.url);
    saveStateNow();
    syncPlayback(true);
    updateMusicUI();
    return track;
  }

  async function removeTrack(id) {
    if (id === 'builtin') return false;
    const list = state.settings.bgPlaylist;
    const idx = list.findIndex(t => t.id === id);
    if (idx < 0) return false;
    const t = list[idx];
    const wasCurrent = state.settings.bgCurrentId === id;
    list.splice(idx, 1);
    if (t.type === 'file') {
      if (fileUrls[id]) { try { URL.revokeObjectURL(fileUrls[id]); } catch (err) { /* ignore */ } delete fileUrls[id]; }
      Array.from(failedKeys).forEach(k => { if (k.indexOf(id + '|') === 0) failedKeys.delete(k); });
      try { await dbDel(keyForId(id)); } catch (err) { /* ignore */ }
    } else if (t.type === 'url') {
      failedKeys.delete(id + '|' + (t.url || ''));
    }
    if (wasCurrent) {
      const next = list[idx] || list[idx - 1] || list[0];
      state.settings.bgCurrentId = next ? next.id : 'builtin';
    }
    saveStateNow();
    syncPlayback(unlocked);
    updateMusicUI();
    return true;
  }

  function moveTrack(id, dir) {
    const list = state.settings.bgPlaylist;
    const i = list.findIndex(t => t.id === id);
    if (i < 0) return false;
    const ni = i + dir;
    if (ni < 0 || ni >= list.length) return false;
    [list[i], list[ni]] = [list[ni], list[i]];
    saveStateNow();
    updateMusicUI();
    return true;
  }

  function renameTrack(id, name) {
    const t = trackById(id);
    if (!t) return;
    t.name = String(name == null ? '' : name).slice(0, 80);
    updateMusicUI();
    scheduleSave();
  }

  function revokeAllFileUrls() {
    Object.keys(fileUrls).forEach(id => {
      try { URL.revokeObjectURL(fileUrls[id]); } catch (err) { /* ignore */ }
      delete fileUrls[id];
    });
  }

  /* ---------- Загрузка и синхронизация с состоянием ---------- */
  async function loadPlaylistBlobs(list) {
    const keep = [];
    let changed = false;
    for (const t of list) {
      if (t.type !== 'file') { keep.push(t); continue; }
      const key = keyForId(t.id);
      let blob = null;
      try { blob = await dbGet(key); } catch (err) { blob = null; }
      if (blob && typeof Blob !== 'undefined' && blob instanceof Blob) {
        if (fileUrls[t.id]) { try { URL.revokeObjectURL(fileUrls[t.id]); } catch (err) { /* ignore */ } }
        try { fileUrls[t.id] = URL.createObjectURL(blob); } catch (err) { fileUrls[t.id] = ''; }
        knownFileKeys.add(key);
        if (fileUrls[t.id]) keep.push(t);
        else changed = true;
      } else {
        changed = true;
      }
    }
    return { keep, changed };
  }

  function fixPlaylistAfterLoad(keep) {
    const list = keep.length ? keep : [{ id: 'builtin', type: 'builtin', name: 'Встроенная мелодия' }];
    if (!list.some(t => t.type === 'builtin')) list.unshift({ id: 'builtin', type: 'builtin', name: 'Встроенная мелодия' });
    state.settings.bgPlaylist = list;
    if (!list.some(t => t.id === state.settings.bgCurrentId)) {
      state.settings.bgCurrentId = list[0].id;
    }
  }

  async function init() {
    armUnlock();
    bindDock();
    updateMusicUI();
    const list = playlist();
    if (!list.length) {
      fixPlaylistAfterLoad(list);
      saveStateNow();
      return;
    }
    const res = await loadPlaylistBlobs(list);
    if (res.changed) {
      fixPlaylistAfterLoad(res.keep);
      saveStateNow();
    }
    updateMusicUI();
    syncPlayback(unlocked);
  }

  async function refresh() {
    if (!state || !state.settings) return;
    // убираем blob-URL треков, которых больше нет в плейлисте
    Object.keys(fileUrls).forEach(id => {
      if (!playlist().some(t => t.id === id)) {
        try { URL.revokeObjectURL(fileUrls[id]); } catch (err) { /* ignore */ }
        delete fileUrls[id];
      }
    });
    let changed = false;
    const res = await loadPlaylistBlobs(playlist());
    if (res.changed) {
      fixPlaylistAfterLoad(res.keep);
      changed = true;
    }
    const list = playlist();
    if (!list.some(t => t.type === 'builtin')) {
      list.unshift({ id: 'builtin', type: 'builtin', name: 'Встроенная мелодия' });
      changed = true;
    }
    if (!list.some(t => t.id === state.settings.bgCurrentId)) {
      state.settings.bgCurrentId = list[0].id;
      changed = true;
    }
    if (changed) saveStateNow();
    blocked = false;
    failedKeys.clear();
    syncPlayback(unlocked);
    updateMusicUI();
  }

  async function resetAll() {
    stopMelody();
    stopCustom();
    revokeAllFileUrls();
    const keys = new Set(knownFileKeys);
    keys.add(LEGACY_KEY);
    knownFileKeys.clear();
    for (const k of keys) {
      try { await dbDel(k); } catch (err) { /* ignore */ }
    }
    failedKeys.clear();
    blocked = false;
    syncPlayback(unlocked);
    updateMusicUI();
  }

  return {
    init, refresh, resetAll, setVolume,
    addFiles, addUrl, removeTrack, moveTrack, renameTrack,
    selectTrack, nextTrack, trackInfo, updateUI: updateMusicUI,
    accept: AUDIO_ACCEPT
  };
})();
