'use strict';

/* ==================== УТИЛИТЫ ==================== */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const STORAGE_KEY = 'ny_svoya_igra_v1';
const PLAYER_COLORS = ['#ff6b6b', '#4fc3f7', '#ffd166', '#3ddc97', '#b388ff', '#ff9f68', '#f48fb1', '#80deea'];
const EMOJI_PALETTE = ['🎅', '🤶', '❄️', '⛄', '🦌', '🎁', '🎄', '⭐', '🍊', '🥂', '🔔', '🧦'];

function uid() {
  return 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}
function formatScore(n) {
  return Number(n || 0).toLocaleString('ru-RU');
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ==================== СОСТОЯНИЕ ==================== */
let state = null;
let saveTimer = null;

function createDefaultState() {
  const D = window.NY_DEFAULTS;
  return {
    version: 1,
    quiz: { title: D.quizTitle, categories: deepClone(D.categories) },
    players: [],
    lottery: { tickets: deepClone(D.tickets), drawnIds: [], currentId: null },
    extras: { crocWords: deepClone(D.crocWords) },
    settings: {
      questionTimer: 45, crocTimer: 60, rotateTurn: true, sound: true,
      bgMusic: true, bgVolume: 30,
      bgPlaylist: [{ id: 'builtin', type: 'builtin', name: 'Встроенная мелодия' }],
      bgCurrentId: 'builtin'
    },
    game: { usedQuestionIds: [], activePlayerId: null }
  };
}

function normalizeQuestion(q) {
  q = q && typeof q === 'object' ? q : {};
  return {
    id: typeof q.id === 'string' && q.id ? q.id : uid(),
    value: Number.isFinite(Number(q.value)) && Number(q.value) >= 0 ? Math.round(Number(q.value)) : 100,
    text: typeof q.text === 'string' ? q.text : '',
    answer: typeof q.answer === 'string' ? q.answer : '',
    image: typeof q.image === 'string' ? q.image : ''
  };
}
function normalizeCategory(c, index) {
  c = c && typeof c === 'object' ? c : {};
  return {
    id: typeof c.id === 'string' && c.id ? c.id : uid(),
    emoji: typeof c.emoji === 'string' && c.emoji ? c.emoji : '🎄',
    name: typeof c.name === 'string' ? c.name : 'Категория ' + (index + 1),
    questions: Array.isArray(c.questions) ? c.questions.filter(q => q && typeof q === 'object').map(normalizeQuestion) : []
  };
}

function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return createDefaultState();
  const s = createDefaultState();

  if (raw.quiz && typeof raw.quiz === 'object') {
    if (typeof raw.quiz.title === 'string' && raw.quiz.title.trim()) s.quiz.title = raw.quiz.title;
    if (Array.isArray(raw.quiz.categories)) {
      s.quiz.categories = raw.quiz.categories.filter(c => c && typeof c === 'object').map(normalizeCategory);
    }
  }

  if (Array.isArray(raw.players)) {
    s.players = raw.players.filter(p => p && typeof p === 'object').map((p, i) => ({
      id: typeof p.id === 'string' && p.id ? p.id : uid(),
      name: typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, 24) : 'Игрок ' + (i + 1),
      emoji: typeof p.emoji === 'string' && p.emoji ? p.emoji : EMOJI_PALETTE[i % EMOJI_PALETTE.length],
      color: typeof p.color === 'string' && p.color ? p.color : PLAYER_COLORS[i % PLAYER_COLORS.length],
      score: Number.isFinite(Number(p.score)) ? Math.round(Number(p.score)) : 0
    }));
  }

  if (raw.lottery && typeof raw.lottery === 'object') {
    if (Array.isArray(raw.lottery.tickets)) {
      s.lottery.tickets = raw.lottery.tickets.filter(t => t && typeof t === 'object').map((t, i) => ({
        id: typeof t.id === 'string' && t.id ? t.id : uid(),
        number: t.number !== undefined && t.number !== null ? String(t.number) : String(i + 1),
        title: typeof t.title === 'string' ? t.title : 'НОВЫЙ БИЛЕТ',
        gift: typeof t.gift === 'string' ? t.gift : '',
        task: typeof t.task === 'string' ? t.task : '',
        wish: typeof t.wish === 'string' ? t.wish : '',
        image: typeof t.image === 'string' ? t.image : ''
      }));
    }
    const ids = new Set(s.lottery.tickets.map(t => t.id));
    if (Array.isArray(raw.lottery.drawnIds)) {
      s.lottery.drawnIds = [...new Set(raw.lottery.drawnIds.filter(id => ids.has(id)))];
    }
    if (typeof raw.lottery.currentId === 'string' && s.lottery.drawnIds.includes(raw.lottery.currentId)) {
      s.lottery.currentId = raw.lottery.currentId;
    } else if (s.lottery.drawnIds.length) {
      s.lottery.currentId = s.lottery.drawnIds[s.lottery.drawnIds.length - 1];
    }
  }

  if (raw.extras && typeof raw.extras === 'object' && Array.isArray(raw.extras.crocWords)) {
    const words = raw.extras.crocWords.map(w => String(w).trim()).filter(Boolean);
    if (words.length) s.extras.crocWords = words;
  }

  if (raw.settings && typeof raw.settings === 'object') {
    const st = raw.settings;
    if (Number.isFinite(Number(st.questionTimer))) s.settings.questionTimer = Math.max(0, Math.min(600, Math.round(Number(st.questionTimer))));
    if (Number.isFinite(Number(st.crocTimer))) s.settings.crocTimer = Math.max(15, Math.min(600, Math.round(Number(st.crocTimer))));
    if (typeof st.rotateTurn === 'boolean') s.settings.rotateTurn = st.rotateTurn;
    if (typeof st.sound === 'boolean') s.settings.sound = st.sound;
    if (typeof st.bgMusic === 'boolean') s.settings.bgMusic = st.bgMusic;
    if (Number.isFinite(Number(st.bgVolume))) s.settings.bgVolume = Math.max(0, Math.min(100, Math.round(Number(st.bgVolume))));

    if (Array.isArray(st.bgPlaylist)) {
      const seen = new Set();
      const list = [];
      st.bgPlaylist.forEach(item => {
        if (!item || typeof item !== 'object') return;
        const type = item.type;
        if (type !== 'builtin' && type !== 'file' && type !== 'url') return;
        let id = typeof item.id === 'string' ? item.id.trim().slice(0, 60) : '';
        if (type === 'builtin') {
          id = 'builtin';
          if (seen.has('builtin')) return;
        } else {
          if (!id || seen.has(id) || id === 'builtin') id = 'pl-' + uid();
          while (seen.has(id)) id = 'pl-' + uid();
        }
        const rawName = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
        if (type === 'url') {
          const url = typeof item.url === 'string' ? item.url.trim() : '';
          if (!/^https?:\/\//i.test(url)) return;
          seen.add(id);
          list.push({ id, type, name: rawName || 'Музыка по ссылке', url: url.slice(0, 2000) });
          return;
        }
        seen.add(id);
        list.push({ id, type, name: rawName || (type === 'builtin' ? 'Встроенная мелодия' : 'Аудиофайл') });
      });
      if (!seen.has('builtin')) list.unshift({ id: 'builtin', type: 'builtin', name: 'Встроенная мелодия' });
      s.settings.bgPlaylist = list;
      s.settings.bgCurrentId = (typeof st.bgCurrentId === 'string' && list.some(t => t.id === st.bgCurrentId)) ? st.bgCurrentId : 'builtin';
    } else {
      // миграция старого формата (один трек: встроенный / файл / ссылка)
      const list = [{ id: 'builtin', type: 'builtin', name: 'Встроенная мелодия' }];
      let cur = 'builtin';
      const legacyName = typeof st.bgName === 'string' ? st.bgName.trim().slice(0, 80) : '';
      if (st.bgSource === 'url' && typeof st.bgUrl === 'string' && /^https?:\/\//i.test(st.bgUrl.trim())) {
        list.push({ id: 'pl-' + uid(), type: 'url', name: legacyName || 'Музыка по ссылке', url: st.bgUrl.trim().slice(0, 2000) });
        cur = list[1].id;
      } else if (st.bgSource === 'file') {
        list.push({ id: 'legacy-file', type: 'file', name: legacyName || 'Аудиофайл' });
        cur = 'legacy-file';
      }
      s.settings.bgPlaylist = list;
      s.settings.bgCurrentId = cur;
    }
  }

  const allQids = new Set();
  s.quiz.categories.forEach(c => c.questions.forEach(q => allQids.add(q.id)));
  if (raw.game && typeof raw.game === 'object') {
    if (Array.isArray(raw.game.usedQuestionIds)) {
      s.game.usedQuestionIds = [...new Set(raw.game.usedQuestionIds.filter(id => allQids.has(id)))];
    }
    if (typeof raw.game.activePlayerId === 'string' && s.players.some(p => p.id === raw.game.activePlayerId)) {
      s.game.activePlayerId = raw.game.activePlayerId;
    }
  }
  if (!s.game.activePlayerId && s.players.length) s.game.activePlayerId = s.players[0].id;
  return s;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return normalizeState(JSON.parse(raw));
  } catch (err) {
    console.warn('Не удалось загрузить сохранённые данные', err);
    return createDefaultState();
  }
}

function saveStateNow() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.warn('Ошибка сохранения', err);
    toast('Не удалось сохранить: хранилище браузера переполнено. Уменьшите или удалите картинки.', 'error', 5000);
    return false;
  }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveStateNow();
  }, 250);
}

/* ==================== УВЕДОМЛЕНИЯ ==================== */
function toast(message, type = 'info', duration = 2600) {
  const box = $('#toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 320);
  }, duration);
}

/* ==================== ЗВУК ==================== */
const sound = (() => {
  let ctx = null;
  function getCtx() {
    if (!state || !state.settings.sound) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (err) {
      return null;
    }
  }
  function tone(freq, dur = 0.12, type = 'sine', vol = 0.12, when = 0, slideTo = null) {
    const c = getCtx();
    if (!c) return;
    try {
      const t0 = c.currentTime + when;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch (err) { /* звук не критичен */ }
  }
  return {
    click() { tone(700, 0.05, 'triangle', 0.07); },
    select() { tone(520, 0.08, 'sine', 0.1); tone(780, 0.1, 'sine', 0.08, 0.06); },
    reveal() { tone(660, 0.12, 'triangle', 0.1); tone(880, 0.18, 'triangle', 0.09, 0.1); },
    correct() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.16, 'triangle', 0.11, i * 0.09)); },
    wrong() { tone(220, 0.25, 'sawtooth', 0.08, 0, 140); },
    tick() { tone(1000, 0.04, 'square', 0.04); },
    buzz() { tone(160, 0.5, 'sawtooth', 0.1, 0, 90); },
    drum() { for (let i = 0; i < 9; i++) tone(120 + i * 12, 0.06, 'triangle', 0.08, i * 0.085); },
    win() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, i * 0.11)); }
  };
})();

/* ==================== КОНФЕТТИ ==================== */
function burstConfetti(x, y, count = 70) {
  const colors = ['#ffcf5c', '#ff5e6c', '#3ddc97', '#4fc3f7', '#b388ff', '#ff8a65', '#ffffff', '#f6b73c'];
  const pieces = [];
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    const angle = Math.random() * Math.PI * 2;
    const dist = 100 + Math.random() * 430;
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.width = (6 + Math.random() * 8) + 'px';
    p.style.height = (8 + Math.random() * 9) + 'px';
    if (Math.random() < 0.4) p.style.borderRadius = '50%';
    p.style.setProperty('--dx', (Math.cos(angle) * dist).toFixed(1) + 'px');
    p.style.setProperty('--dy', (Math.sin(angle) * dist - 110 + Math.random() * 140).toFixed(1) + 'px');
    p.style.setProperty('--rot', (Math.random() * 900 - 450).toFixed(0) + 'deg');
    p.style.animationDuration = (0.9 + Math.random() * 0.8).toFixed(2) + 's';
    p.style.animationDelay = (Math.random() * 0.08).toFixed(2) + 's';
    document.body.appendChild(p);
    pieces.push(p);
  }
  setTimeout(() => pieces.forEach(p => p.remove()), 2400);
}

/* ==================== СНЕГ ==================== */
function initSnow() {
  const canvas = $('#snowCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let w = 0, h = 0, flakes = [], rafId = null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  function makeFlake(initial) {
    const r = Math.random() * 2.8 + 1.1;
    return {
      x: Math.random() * w,
      y: initial ? Math.random() * h : -14,
      r,
      speed: (0.5 + r * 0.32) * (0.75 + Math.random() * 0.6),
      drift: (Math.random() - 0.5) * 0.55,
      phase: Math.random() * Math.PI * 2,
      wob: 0.3 + Math.random() * 0.9,
      alpha: 0.36 + Math.random() * 0.54,
      star: Math.random() < 0.18
    };
  }
  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const target = Math.max(85, Math.min(210, Math.round((w * h) / 9000)));
    flakes = Array.from({ length: target }, () => makeFlake(true));
  }
  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.speed;
      f.phase += 0.012;
      f.x += Math.sin(f.phase) * f.wob * 0.35 + f.drift;
      if (f.y > h + 14) {
        Object.assign(f, makeFlake(false));
        f.y = -12;
      }
      if (f.x < -16) f.x = w + 12;
      else if (f.x > w + 16) f.x = -12;
      ctx.globalAlpha = f.alpha;
      if (f.star) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.phase * 0.5);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          const len = f.r * 2.2;
          ctx.moveTo(-Math.cos(a) * len, -Math.sin(a) * len);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(draw);
  }
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!rafId) {
      rafId = requestAnimationFrame(draw);
    }
  });
  resize();
  rafId = requestAnimationFrame(draw);
}

/* ==================== ФАЙЛЫ И КАРТИНКИ ==================== */
function pickFile(accept, cb) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = accept;
  inp.style.display = 'none';
  inp.addEventListener('change', () => {
    const file = inp.files && inp.files[0];
    inp.remove();
    if (file) cb(file);
  });
  document.body.appendChild(inp);
  inp.click();
}
let photoPicker = null;

function setPhotoStatus(text, isError = false) {
  const el = $('#photoStatus');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('error', !!isError);
}

function closePhotoPicker() {
  const modal = $('#photoModal');
  if (modal) modal.classList.add('hidden');
  photoPicker = null;
  const q = $('#questionModal');
  const ed = $('#editorOverlay');
  const qHidden = !q || q.classList.contains('hidden');
  const edHidden = !ed || ed.classList.contains('hidden');
  if (qHidden && edHidden) document.body.classList.remove('modal-open');
}

function pickImage(cb) {
  const modal = $('#photoModal');
  if (!modal) {
    pickFile('image/*', file => {
      compressImage(file).then(cb).catch(err => toast(err.message || 'Не удалось добавить фото', 'error', 4000));
    });
    return;
  }
  photoPicker = { cb };
  setPhotoStatus('');
  const urlInput = $('#photoUrlInput');
  if (urlInput) urlInput.value = '';
  modal.classList.remove('hidden');
  document.body.classList.add('modal-open');
  setTimeout(() => {
    const drop = $('#photoDrop');
    if (drop) drop.focus();
  }, 60);
}

async function photoUseFile(file) {
  if (!photoPicker) return;
  if (!file || !file.type || !file.type.startsWith('image/')) {
    setPhotoStatus('Выберите файл-изображение', true);
    return;
  }
  setPhotoStatus('Обрабатываю фотографию…');
  try {
    const data = await compressImage(file);
    if (!photoPicker) return;
    const cb = photoPicker.cb;
    closePhotoPicker();
    cb(data);
  } catch (err) {
    if (photoPicker) setPhotoStatus(err.message || 'Не удалось добавить фото', true);
  }
}

function photoUseUrl(url) {
  if (!photoPicker) return;
  url = String(url || '').trim();
  if (!url) {
    setPhotoStatus('Вставьте ссылку на фотографию', true);
    return;
  }
  if (!/^(https?:\/\/|data:image\/)/i.test(url)) {
    setPhotoStatus('Ссылка должна начинаться с http:// или https://', true);
    return;
  }
  setPhotoStatus('Проверяю ссылку…');
  const img = new Image();
  let done = false;
  const finish = ok => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (!photoPicker) return;
    if (ok) {
      const cb = photoPicker.cb;
      closePhotoPicker();
      cb(url);
    } else {
      setPhotoStatus('Не удалось загрузить фото по ссылке', true);
    }
  };
  const timer = setTimeout(() => finish(false), 10000);
  img.onload = () => finish(true);
  img.onerror = () => finish(false);
  img.src = url;
}

function bindPhotoPickerEvents() {
  const modal = $('#photoModal');
  if (!modal) return;
  modal.addEventListener('click', e => {
    if (e.target === modal) closePhotoPicker();
  });
  $('#photoCloseBtn').addEventListener('click', closePhotoPicker);

  const drop = $('#photoDrop');
  const fileInput = $('#photoFileInput');
  drop.addEventListener('click', () => fileInput.click());
  drop.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (file) photoUseFile(file);
  });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => {
    e.preventDefault();
    e.stopPropagation();
    drop.classList.add('dragover');
  }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => {
    e.preventDefault();
    e.stopPropagation();
    drop.classList.remove('dragover');
  }));
  drop.addEventListener('drop', e => {
    const dt = e.dataTransfer;
    const file = dt && dt.files && dt.files[0];
    if (file) photoUseFile(file);
  });
  $('#photoUrlBtn').addEventListener('click', () => photoUseUrl($('#photoUrlInput').value));
  $('#photoUrlInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      photoUseUrl($('#photoUrlInput').value);
    }
  });
  document.addEventListener('paste', e => {
    if (!photoPicker || modal.classList.contains('hidden')) return;
    const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
    const item = items.find(it => it.type && it.type.startsWith('image/'));
    if (item) {
      const file = item.getAsFile();
      if (file) {
        e.preventDefault();
        photoUseFile(file);
      }
    }
  });
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      reject(new Error('Выберите файл-изображение'));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      reject(new Error('Файл слишком большой (максимум 20 МБ)'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Не удалось открыть изображение'));
      img.onload = () => {
        try {
          const MAX = 820;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) {
            reject(new Error('Пустое изображение'));
            return;
          }
          const scale = Math.min(1, MAX / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.76));
        } catch (err) {
          reject(new Error('Не удалось обработать изображение'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
