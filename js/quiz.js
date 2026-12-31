'use strict';

/* ==================== ДОСТУП К ДАННЫМ ==================== */
function findCat(id) {
  return state.quiz.categories.find(c => c.id === id) || null;
}
function findQuestion(catId, qId) {
  const cat = findCat(catId);
  return cat ? cat.questions.find(q => q.id === qId) || null : null;
}
function findTicket(id) {
  return state.lottery.tickets.find(t => t.id === id) || null;
}
function findPlayer(id) {
  return state.players.find(p => p.id === id) || null;
}
function activePlayer() {
  return state.players.find(p => p.id === state.game.activePlayerId) || null;
}
function ensureActivePlayer() {
  if (!state.players.length) {
    state.game.activePlayerId = null;
    return;
  }
  if (!state.players.some(p => p.id === state.game.activePlayerId)) {
    state.game.activePlayerId = state.players[0].id;
  }
}

/* ==================== ИГРОКИ ==================== */
function addPlayer(name, emoji) {
  name = String(name || '').trim().slice(0, 24);
  if (!name) {
    toast('Введите имя игрока или команды', 'error');
    return false;
  }
  const idx = state.players.length;
  const player = {
    id: uid(),
    name,
    emoji: String(emoji || '').trim() || EMOJI_PALETTE[idx % EMOJI_PALETTE.length],
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
    score: 0
  };
  state.players.push(player);
  if (!state.game.activePlayerId) state.game.activePlayerId = player.id;
  saveStateNow();
  renderPlayers();
  sound.select();
  return true;
}

function renderPlayers() {
  ensureActivePlayer();
  const list = $('#playersList');
  if (!list) return;
  if (!state.players.length) {
    list.innerHTML = '<div class="players-empty">Пока никого нет — добавьте игрока или команду, чтобы вести счёт.</div>';
  } else {
    list.innerHTML = state.players.map(p => {
      const isActive = p.id === state.game.activePlayerId;
      return `<div class="player-card ${isActive ? 'active' : ''}" style="--pc:${esc(p.color)}">
        <button type="button" class="player-main" data-player-select="${esc(p.id)}" title="${isActive ? 'Сейчас ходит' : 'Сделать активным игроком'}">
          <span class="player-emoji">${esc(p.emoji)}</span>
          <span class="player-info">
            <span class="player-name">${esc(p.name)}</span>
            <span class="player-score" data-score-for="${esc(p.id)}">${formatScore(p.score)}</span>
          </span>
        </button>
        <button type="button" class="player-del" data-player-del="${esc(p.id)}" title="Удалить игрока или команду" aria-label="Удалить: ${esc(p.name)}">✕</button>
        ${isActive ? '<span class="player-crown" title="Выбирает вопрос">👑</span>' : ''}
      </div>`;
    }).join('');
  }
  const tip = $('#playersTip');
  if (tip) tip.textContent = state.players.length ? 'Нажмите на имя, чтобы выбрать, кто ходит · ✕ — удалить' : '';
  updateTurnHint();
}

function deletePlayer(id) {
  const idx = state.players.findIndex(p => p.id === id);
  if (idx < 0) return;
  const player = state.players[idx];
  const wasActive = state.game.activePlayerId === player.id;
  if (!confirm(`Удалить «${player.name}» из игры? Баллы (${formatScore(player.score)}) и участие в игре будут удалены.`)) return;
  state.players.splice(idx, 1);
  if (wasActive) {
    const next = state.players[Math.min(idx, state.players.length - 1)] || null;
    state.game.activePlayerId = next ? next.id : null;
  }
  ensureActivePlayer();
  saveStateNow();
  renderPlayers();
  refreshCrocSelect();
  sound.click();
  toast(`«${player.name}» удалён(а) из игры`, 'info');
}

function renderQuiz() {
  renderPlayers();
  renderBoard();
}

/* ==================== ИГРОВОЕ ПОЛЕ ==================== */
function updateQuizProgress() {
  const el = $('#quizProgress');
  if (!el) return;
  let total = 0, used = 0;
  for (const cat of state.quiz.categories) {
    for (const q of cat.questions) {
      total++;
      if (state.game.usedQuestionIds.includes(q.id)) used++;
    }
  }
  el.textContent = total ? `Сыграно ${used} из ${total}` : 'Вопросов пока нет';
}

function updateTurnHint() {
  const el = $('#turnHint');
  if (!el) return;
  if (!state.players.length) {
    el.innerHTML = '👋 Добавьте игроков или команды — и можно начинать!';
    return;
  }
  const p = activePlayer();
  if (!p) {
    el.textContent = 'Выберите, кто ходит';
    return;
  }
  el.innerHTML = `👑 Ходит: <b>${esc(p.emoji)} ${esc(p.name)}</b> <span class="turn-sub">— выбирает вопрос</span>`;
}

function renderBoard() {
  const board = $('#board');
  if (!board) return;
  const cats = state.quiz.categories;
  if (!cats.length) {
    board.style.setProperty('--cols', 1);
    board.innerHTML = '<div class="board-empty">В квизе пока нет категорий. Откройте «Редактор» и добавьте вопросы 🎄</div>';
    updateQuizProgress();
    return;
  }
  board.style.setProperty('--cols', cats.length);
  board.innerHTML = cats.map((cat, ci) => {
    const qs = cat.questions.slice().sort((a, b) => Number(a.value) - Number(b.value));
    return `<div class="board-col cat-${ci % 8}">
      <div class="cat-head">
        <span class="cat-emoji">${esc(cat.emoji || '🎄')}</span>
        <span class="cat-name">${esc(cat.name || 'Категория')}</span>
      </div>
      <div class="cat-tiles">
        ${qs.map(q => {
          const used = state.game.usedQuestionIds.includes(q.id);
          const val = Number(q.value) || 0;
          const sub = used ? '✓ сыграно' : (q.image ? '🖼 с картинкой' : 'баллов');
          return `<button type="button" class="tile ${used ? 'used' : ''}" data-qid="${esc(q.id)}" data-catid="${esc(cat.id)}" title="${used ? 'Вопрос сыгран — нажмите, чтобы открыть или вернуть' : 'Открыть вопрос'}">
            <span class="tile-value">${formatScore(val)}</span>
            <span class="tile-sub">${sub}</span>
          </button>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');
  updateQuizProgress();
}

/* ==================== МОДАЛЬНОЕ ОКНО ВОПРОСА ==================== */
let qModal = null;

function openQuestion(catId, qId) {
  const cat = findCat(catId);
  const q = cat ? cat.questions.find(x => x.id === qId) : null;
  if (!cat || !q) return;
  const review = state.game.usedQuestionIds.includes(q.id);

  qModal = {
    catId, qId,
    value: Number(q.value) || 0,
    review,
    revealed: review,
    remaining: 0,
    paused: false,
    timerId: null
  };

  $('#qCatName').textContent = `${cat.emoji || '🎄'} ${cat.name || 'Категория'}`;
  $('#qValue').textContent = `${formatScore(qModal.value)} баллов`;
  $('#qText').textContent = q.text || 'Вопрос без текста';

  const imgWrap = $('#qImageWrap');
  const img = $('#qImage');
  if (q.image) {
    img.src = q.image;
    imgWrap.classList.remove('hidden');
  } else {
    imgWrap.classList.add('hidden');
    img.removeAttribute('src');
  }

  $('#qReviewBadge').classList.toggle('hidden', !review);
  $('#qReviewBlock').classList.toggle('hidden', !review);
  $('#qAwardBlock').classList.toggle('hidden', review);

  const revealBtn = $('#qRevealBtn');
  revealBtn.classList.toggle('hidden', review);
  revealBtn.disabled = false;

  const ansBlock = $('#qAnswerBlock');
  ansBlock.classList.toggle('hidden', !review);
  $('#qAnswerText').textContent = q.answer || '—';

  const timerBox = $('#qTimerBox');
  const pauseBtn = $('#qTimerPause');
  const secs = Number(state.settings.questionTimer) || 0;
  timerBox.classList.remove('low', 'paused');
  if (pauseBtn) pauseBtn.textContent = '⏸';
  if (!review && secs > 0) {
    qModal.remaining = secs;
    timerBox.classList.remove('hidden');
    updateTimerUI();
    startQuestionTimer();
  } else {
    timerBox.classList.add('hidden');
  }

  renderAwardList();
  $('#questionModal').classList.remove('hidden');
  document.body.classList.add('modal-open');
  sound.select();

  setTimeout(() => {
    if (!qModal) return;
    const focusEl = review ? $('#qReturnBtn') : $('#qRevealBtn');
    if (focusEl) focusEl.focus();
  }, 60);
}

function renderAwardList() {
  if (!qModal) return;
  const list = $('#qAwardList');
  const title = $('#qAwardTitle');
  const noBtn = $('#qNoPointsBtn');
  if (!state.players.length) {
    title.textContent = 'Игроков пока нет';
    list.innerHTML = '<div class="award-empty">Добавьте игроков или команды вверху страницы, чтобы начислять баллы за ответы.</div>';
    noBtn.textContent = 'Закрыть вопрос';
    return;
  }
  title.textContent = 'Кому начислить баллы?';
  noBtn.textContent = 'Закрыть без баллов';
  const activeId = state.game.activePlayerId;
  const ordered = state.players.slice().sort((a, b) => (b.id === activeId ? 1 : 0) - (a.id === activeId ? 1 : 0));
  list.innerHTML = ordered.map(p => `<div class="award-row ${p.id === activeId ? 'active' : ''}" data-award-row="${esc(p.id)}">
    <span class="award-name"><span class="award-emoji">${esc(p.emoji)}</span> ${esc(p.name)}${p.id === activeId ? ' <span class="award-crown" title="Ходит сейчас">👑</span>' : ''}</span>
    <span class="award-score" data-award-score="${esc(p.id)}">${formatScore(p.score)}</span>
    <button type="button" class="award-btn plus" data-award="plus" data-player="${esc(p.id)}" title="Начислить ${formatScore(qModal.value)} баллов">+${formatScore(qModal.value)}</button>
    <button type="button" class="award-btn minus" data-award="minus" data-player="${esc(p.id)}" title="Вычесть ${formatScore(qModal.value)} баллов за неверный ответ">−${formatScore(qModal.value)}</button>
  </div>`).join('');
}

function updateTimerUI() {
  if (!qModal) return;
  const box = $('#qTimerBox');
  const txt = $('#qTimerText');
  txt.textContent = qModal.remaining + ' с';
  box.classList.toggle('low', qModal.remaining <= 10 && qModal.remaining > 0);
  box.classList.toggle('paused', qModal.paused);
}

function stopQuestionTimer() {
  if (qModal && qModal.timerId) {
    clearInterval(qModal.timerId);
    qModal.timerId = null;
  }
}

function startQuestionTimer() {
  stopQuestionTimer();
  if (!qModal) return;
  qModal.timerId = setInterval(() => {
    if (!qModal || qModal.paused) return;
    qModal.remaining--;
    if (qModal.remaining <= 0) {
      qModal.remaining = 0;
      updateTimerUI();
      stopQuestionTimer();
      sound.buzz();
      if (!qModal.revealed) revealAnswer(true);
    } else {
      updateTimerUI();
      if (qModal.remaining <= 5) sound.tick();
    }
  }, 1000);
}

function revealAnswer(auto) {
  if (!qModal || qModal.revealed) return;
  qModal.revealed = true;
  $('#qAnswerBlock').classList.remove('hidden');
  $('#qRevealBtn').classList.add('hidden');
  if (!auto) sound.reveal();
}

function closeQuestion() {
  stopQuestionTimer();
  if (!qModal) {
    $('#questionModal').classList.add('hidden');
    document.body.classList.remove('modal-open');
    return;
  }
  qModal = null;
  const overlay = $('#questionModal');
  if (overlay) overlay.classList.add('hidden');
  if ($('#editorOverlay').classList.contains('hidden')) {
    document.body.classList.remove('modal-open');
  }
}

function rotateTurnIfNeeded() {
  if (!state.settings.rotateTurn || state.players.length < 2) return;
  const idx = state.players.findIndex(p => p.id === state.game.activePlayerId);
  if (idx === -1) return;
  state.game.activePlayerId = state.players[(idx + 1) % state.players.length].id;
}

function finishQuestion() {
  if (!qModal) return;
  const qid = qModal.qId;
  if (!state.game.usedQuestionIds.includes(qid)) state.game.usedQuestionIds.push(qid);
  rotateTurnIfNeeded();
  saveStateNow();
  closeQuestion();
  renderPlayers();
  renderBoard();
}

function returnQuestion() {
  if (!qModal) return;
  const qid = qModal.qId;
  state.game.usedQuestionIds = state.game.usedQuestionIds.filter(id => id !== qid);
  saveStateNow();
  closeQuestion();
  renderBoard();
  sound.click();
  toast('Вопрос возвращён в игру', 'success');
}

function awardPoints(player, sign) {
  if (!qModal || !player) return;
  const value = qModal.value;
  if (sign > 0) {
    player.score += value;
    const name = player.name;
    sound.correct();
    burstConfetti(window.innerWidth / 2, window.innerHeight * 0.38, 60);
    finishQuestion();
    toast(`+${formatScore(value)} баллов → ${name} 🎉`, 'success');
  } else {
    player.score -= value;
    sound.wrong();
    saveStateNow();
    renderPlayers();
    const row = document.querySelector(`#qAwardList [data-award-row="${player.id}"]`);
    if (row) {
      const scoreEl = row.querySelector('.award-score');
      if (scoreEl) scoreEl.textContent = formatScore(player.score);
      row.classList.remove('shake');
      void row.offsetWidth;
      row.classList.add('shake');
    }
    toast(`−${formatScore(value)} баллов → ${player.name}`, 'info');
  }
}

function bindQuizEvents() {
  // выбор активного игрока / удаление игрока
  $('#playersList').addEventListener('click', e => {
    const del = e.target.closest('[data-player-del]');
    if (del) {
      e.stopPropagation();
      deletePlayer(del.dataset.playerDel);
      return;
    }
    const card = e.target.closest('[data-player-select]');
    if (!card) return;
    const id = card.dataset.playerSelect;
    if (state.game.activePlayerId === id) return;
    state.game.activePlayerId = id;
    saveStateNow();
    renderPlayers();
    sound.click();
  });

  // добавление игрока
  $('#addPlayerForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('#addPlayerInput');
    const name = input.value.trim();
    if (!name) {
      toast('Введите имя игрока или команды', 'error');
      input.focus();
      return;
    }
    if (addPlayer(name)) {
      input.value = '';
      input.focus();
    }
  });

  // клик по вопросу
  $('#board').addEventListener('click', e => {
    const tile = e.target.closest('.tile');
    if (!tile) return;
    openQuestion(tile.dataset.catid, tile.dataset.qid);
  });

  // новая игра
  $('#newGameBtn').addEventListener('click', () => {
    if (!confirm('Начать новую игру? Очки всех игроков обнулятся, а вопросы вернутся в игру.')) return;
    state.players.forEach(p => { p.score = 0; });
    state.game.usedQuestionIds = [];
    state.game.activePlayerId = state.players.length ? state.players[0].id : null;
    saveStateNow();
    renderQuiz();
    toast('Новая игра начата! 🎄', 'success');
  });

  // модальное окно вопроса
  const overlay = $('#questionModal');
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closeQuestion();
  });
  $('#qCloseBtn').addEventListener('click', closeQuestion);
  $('#qRevealBtn').addEventListener('click', () => revealAnswer(false));
  $('#qNoPointsBtn').addEventListener('click', () => {
    if (!qModal) return;
    finishQuestion();
    sound.click();
  });
  $('#qReturnBtn').addEventListener('click', returnQuestion);
  $('#qTimerPause').addEventListener('click', () => {
    if (!qModal) return;
    qModal.paused = !qModal.paused;
    $('#qTimerPause').textContent = qModal.paused ? '▶' : '⏸';
    updateTimerUI();
    sound.click();
  });
  $('#qAwardList').addEventListener('click', e => {
    const btn = e.target.closest('[data-award]');
    if (!btn || !qModal) return;
    const player = findPlayer(btn.dataset.player);
    if (!player) return;
    awardPoints(player, btn.dataset.award === 'plus' ? 1 : -1);
  });
}
