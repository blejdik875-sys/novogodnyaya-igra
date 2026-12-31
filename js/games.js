'use strict';

/* ==================== НОВОГОДНИЙ КРОКОДИЛ ==================== */
let croc = null;
const CROC_POINTS_PER_WORD = 50;

function crocWordsClean() {
  return (state.extras.crocWords || []).map(w => String(w).trim()).filter(Boolean);
}

function refreshCrocSelect() {
  const sel = $('#crocPlayerSelect');
  if (!sel) return;
  const prev = sel.value;
  if (!state.players.length) {
    sel.innerHTML = '<option value="">Без команды — просто для веселья</option>';
  } else {
    sel.innerHTML = state.players.map(p => `<option value="${esc(p.id)}">${esc(p.emoji)} ${esc(p.name)}</option>`).join('');
    const active = activePlayer();
    if (prev && state.players.some(p => p.id === prev)) sel.value = prev;
    else if (active) sel.value = active.id;
  }
  const timerInput = $('#crocTimerInput');
  if (timerInput && document.activeElement !== timerInput) timerInput.value = state.settings.crocTimer;
}

function updateCrocTimerUI() {
  if (!croc) return;
  const el = $('#crocTimer');
  if (!el) return;
  el.textContent = croc.timeLeft;
  el.classList.toggle('low', croc.timeLeft <= 10);
}

function showCrocWord() {
  if (!croc) return;
  const pool = crocWordsClean();
  if (!pool.length) return;
  if (croc.index >= croc.words.length) {
    croc.words = shuffle(pool);
    croc.index = 0;
  }
  const el = $('#crocWord');
  if (el) {
    el.textContent = croc.words[croc.index];
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
}

function startCrocTimer() {
  if (!croc) return;
  clearInterval(croc.timerId);
  croc.timerId = setInterval(() => {
    if (!croc || !croc.running) return;
    croc.timeLeft--;
    updateCrocTimerUI();
    if (croc.timeLeft <= 0) {
      endCrocRound();
    } else if (croc.timeLeft <= 5) {
      sound.tick();
    }
  }, 1000);
}

function startCrocRound() {
  const words = crocWordsClean();
  if (!words.length) {
    toast('Добавьте хотя бы одно слово в «Редактор → Ещё игры»', 'error');
    return;
  }
  const sel = $('#crocPlayerSelect');
  const timerInput = $('#crocTimerInput');
  let seconds = parseInt(timerInput ? timerInput.value : state.settings.crocTimer, 10);
  if (!Number.isFinite(seconds) || seconds < 10) seconds = 60;
  seconds = Math.max(10, Math.min(600, seconds));
  state.settings.crocTimer = seconds;
  if (timerInput) timerInput.value = seconds;

  croc = {
    running: true,
    playerId: (sel && sel.value) || null,
    words: shuffle(words),
    index: 0,
    guessed: 0,
    skipped: 0,
    timeLeft: seconds,
    timerId: null,
    awarded: false
  };
  $('#crocSetup').classList.add('hidden');
  $('#crocResult').classList.add('hidden');
  $('#crocGame').classList.remove('hidden');
  $('#crocGuessed').textContent = '0';
  $('#crocSkipped').textContent = '0';
  updateCrocTimerUI();
  showCrocWord();
  startCrocTimer();
  saveStateNow();
  sound.select();
}

function endCrocRound() {
  if (!croc || !croc.running) return;
  croc.running = false;
  if (croc.timerId) {
    clearInterval(croc.timerId);
    croc.timerId = null;
  }
  $('#crocGame').classList.add('hidden');

  const p = croc.playerId ? findPlayer(croc.playerId) : null;
  const pts = croc.guessed * CROC_POINTS_PER_WORD;
  const result = $('#crocResult');
  result.innerHTML = `<div class="croc-result-emoji">${croc.guessed > 0 ? '🎉' : '🎄'}</div>
    <div class="croc-result-title">Раунд окончен!</div>
    <div class="croc-result-stats">
      <div class="croc-stat-box"><span>✅ Угадано</span><b>${croc.guessed}</b></div>
      <div class="croc-stat-box"><span>⏭ Пропущено</span><b>${croc.skipped}</b></div>
      <div class="croc-stat-box"><span>⭐ Баллы</span><b>${formatScore(pts)}</b></div>
    </div>
    ${p
      ? `<div class="croc-result-team">${esc(p.emoji)} <b>${esc(p.name)}</b>${croc.awarded ? ' — очки уже начислены' : ` может получить <b>+${formatScore(pts)}</b> баллов`}</div>
         <button type="button" id="crocAwardBtn" class="btn-gold btn-lg" ${croc.awarded || pts <= 0 ? 'disabled' : ''}>${croc.awarded ? '✓ Очки начислены' : `🏆 Начислить +${formatScore(pts)} баллов`}</button>`
      : '<div class="croc-result-team">Выберите команду в настройках, чтобы начислять баллы в общую копилку.</div>'}
    <div class="croc-result-actions">
      <button type="button" id="crocAgainBtn" class="btn-green">▶ Ещё раунд</button>
      <button type="button" id="crocSetupBtn" class="btn-ghost">⚙️ К настройкам</button>
    </div>`;
  result.classList.remove('hidden');

  if (croc.timeLeft <= 0) sound.buzz();
  if (croc.guessed > 0) {
    sound.win();
    burstConfetti(window.innerWidth / 2, window.innerHeight * 0.35, 60);
  }

  const awardBtn = $('#crocAwardBtn');
  if (awardBtn) awardBtn.addEventListener('click', crocAward);
  const againBtn = $('#crocAgainBtn');
  if (againBtn) againBtn.addEventListener('click', startCrocRound);
  const setupBtn = $('#crocSetupBtn');
  if (setupBtn) setupBtn.addEventListener('click', resetCrocToSetup);
}

function crocAward() {
  if (!croc || croc.awarded || croc.guessed <= 0) return;
  const p = croc.playerId ? findPlayer(croc.playerId) : null;
  if (!p) return;
  const pts = croc.guessed * CROC_POINTS_PER_WORD;
  p.score += pts;
  croc.awarded = true;
  saveStateNow();
  renderPlayers();
  sound.correct();
  burstConfetti(window.innerWidth / 2, window.innerHeight * 0.38, 65);
  toast(`+${formatScore(pts)} баллов → ${p.name}! 🎉`, 'success');
  const btn = $('#crocAwardBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '✓ Очки начислены';
  }
  const team = document.querySelector('#crocResult .croc-result-team');
  if (team) team.innerHTML = `${esc(p.emoji)} <b>${esc(p.name)}</b> — очки уже начислены`;
}

function resetCrocToSetup() {
  if (croc && croc.running) {
    clearInterval(croc.timerId);
    croc.running = false;
  }
  croc = null;
  $('#crocGame').classList.add('hidden');
  $('#crocResult').classList.add('hidden');
  $('#crocSetup').classList.remove('hidden');
  refreshCrocSelect();
  sound.click();
}

/* ==================== НОВОГОДНЕЕ МЕМОРИ ==================== */
let memory = null;

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return String(m).padStart(2, '0') + ':' + String(rest).padStart(2, '0');
}

function currentMemElapsed() {
  if (!memory) return 0;
  if (memory.startTs && !memory.won) return Math.floor((Date.now() - memory.startTs) / 1000);
  return memory.elapsed || 0;
}

function buildMemoryGrid() {
  const grid = $('#memoryGrid');
  if (!grid || !memory) return;
  grid.innerHTML = memory.deck.map((card, i) => `<button type="button" class="mem-card" data-card="${i}" aria-label="Карточка ${i + 1}">
    <span class="mem-inner">
      <span class="mem-face mem-front">❄️</span>
      <span class="mem-face mem-back">${card.emoji}</span>
    </span>
  </button>`).join('');
  updateMemoryCards();
}

function updateMemoryCards() {
  if (!memory) return;
  $$('#memoryGrid .mem-card').forEach(el => {
    const card = memory.deck[Number(el.dataset.card)];
    if (!card) return;
    const flipped = card.matched || memory.open.includes(card.id);
    el.classList.toggle('flipped', flipped);
    el.classList.toggle('matched', card.matched);
  });
}

function renderMemory() {
  if (!memory) return;
  const movesEl = $('#memMoves');
  const timeEl = $('#memTime');
  if (movesEl) movesEl.textContent = memory.moves;
  if (timeEl) timeEl.textContent = formatTime(currentMemElapsed());

  const win = $('#memWin');
  if (win) win.classList.toggle('hidden', !memory.won);
  const winText = $('#memWinText');
  if (winText && memory.won) {
    winText.textContent = `Вы нашли все пары за ${memory.moves} ${pluralMoves(memory.moves)} и ${formatTime(memory.elapsed)}!`;
  }
  const awardBtn = $('#memAwardBtn');
  if (awardBtn) {
    const p = activePlayer();
    awardBtn.classList.toggle('hidden', !(memory.won && p));
    if (p) {
      awardBtn.disabled = memory.awarded;
      awardBtn.textContent = memory.awarded ? '✓ Очки начислены' : `🏆 Начислить 300 очков: ${p.emoji} ${p.name}`;
    }
  }
  updateMemoryCards();
}

function pluralMoves(n) {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'ход';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'хода';
  return 'ходов';
}

function initMemory() {
  if (memory && memory.timerId) clearInterval(memory.timerId);
  const emojis = window.NY_DEFAULTS.memoryEmojis;
  const deck = shuffle(emojis.concat(emojis)).map((emoji, i) => ({ id: i, emoji, matched: false }));
  memory = {
    deck,
    open: [],
    moves: 0,
    matchedCount: 0,
    locked: false,
    startTs: null,
    elapsed: 0,
    timerId: null,
    won: false,
    awarded: false
  };
  buildMemoryGrid();
  renderMemory();
}

function winMemory() {
  if (!memory) return;
  memory.won = true;
  memory.elapsed = memory.startTs ? Math.floor((Date.now() - memory.startTs) / 1000) : memory.elapsed;
  if (memory.timerId) {
    clearInterval(memory.timerId);
    memory.timerId = null;
  }
  renderMemory();
  sound.win();
  burstConfetti(window.innerWidth / 2, window.innerHeight * 0.35, 85);
}

function onMemCardClick(id) {
  if (!memory || memory.won || memory.locked) return;
  const card = memory.deck[id];
  if (!card || card.matched || memory.open.includes(id)) return;

  if (!memory.startTs) {
    memory.startTs = Date.now() - (memory.elapsed || 0) * 1000;
    memory.timerId = setInterval(() => {
      if (!memory || memory.won) return;
      memory.elapsed = currentMemElapsed();
      const timeEl = $('#memTime');
      if (timeEl) timeEl.textContent = formatTime(memory.elapsed);
    }, 250);
  }

  memory.open.push(id);
  updateMemoryCards();
  sound.click();

  if (memory.open.length === 2) {
    memory.moves++;
    const movesEl = $('#memMoves');
    if (movesEl) movesEl.textContent = memory.moves;
    const [a, b] = memory.open.map(i => memory.deck[i]);
    if (a.emoji === b.emoji) {
      a.matched = true;
      b.matched = true;
      memory.matchedCount += 2;
      memory.open = [];
      updateMemoryCards();
      sound.correct();
      if (memory.matchedCount === memory.deck.length) winMemory();
    } else {
      memory.locked = true;
      sound.wrong();
      const game = memory;
      setTimeout(() => {
        if (memory !== game || !memory || game.won) return;
        memory.open = [];
        memory.locked = false;
        updateMemoryCards();
      }, 900);
    }
  }
}

function memoryAward() {
  if (!memory || !memory.won || memory.awarded) return;
  const p = activePlayer();
  if (!p) return;
  p.score += 300;
  memory.awarded = true;
  saveStateNow();
  renderPlayers();
  renderMemory();
  sound.correct();
  burstConfetti(window.innerWidth / 2, window.innerHeight * 0.38, 65);
  toast(`+300 баллов → ${p.name}! 🏆`, 'success');
}

function bindGamesEvents() {
  // Крокодил
  $('#crocStartBtn').addEventListener('click', startCrocRound);
  $('#crocGuessedBtn').addEventListener('click', () => {
    if (!croc || !croc.running) return;
    croc.guessed++;
    $('#crocGuessed').textContent = croc.guessed;
    sound.correct();
    croc.index++;
    showCrocWord();
  });
  $('#crocSkipBtn').addEventListener('click', () => {
    if (!croc || !croc.running) return;
    croc.skipped++;
    $('#crocSkipped').textContent = croc.skipped;
    sound.click();
    croc.index++;
    showCrocWord();
  });
  $('#crocStopBtn').addEventListener('click', () => {
    if (croc && croc.running) endCrocRound();
  });
  $('#crocTimerInput').addEventListener('change', e => {
    let v = parseInt(e.target.value, 10);
    if (!Number.isFinite(v) || v < 15) v = 60;
    v = Math.max(15, Math.min(600, v));
    e.target.value = v;
    state.settings.crocTimer = v;
    saveStateNow();
  });

  // Мемори
  $('#memoryGrid').addEventListener('click', e => {
    const card = e.target.closest('.mem-card');
    if (!card) return;
    onMemCardClick(Number(card.dataset.card));
  });
  $('#memRestartBtn').addEventListener('click', () => {
    initMemory();
    sound.click();
  });
  $('#memPlayAgainBtn').addEventListener('click', () => {
    initMemory();
    sound.select();
  });
  $('#memAwardBtn').addEventListener('click', memoryAward);
}
