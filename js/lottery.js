'use strict';

/* ==================== ЛОТЕРЕЯ ==================== */
let drawing = false;

function ticketCardHTML(t, index, animate) {
  const hasImg = !!t.image;
  const gift = t.gift || 'сюрприз';
  return `<article class="ticket-card ticket-theme-${index % 4} ${animate ? 'reveal' : ''}" data-ticket-id="${esc(t.id)}">
    <div class="ticket-num">🎄 БИЛЕТ № ${esc(t.number)} 🎄</div>
    <h2 class="ticket-title">${esc(t.title || 'БИЛЕТ')}</h2>
    ${hasImg ? `<div class="ticket-img-wrap"><img class="ticket-img" src="${t.image}" alt="Картинка к билету № ${esc(t.number)}"></div>` : ''}
    <div class="ticket-gift"><span class="ticket-ico">🎁</span><span>Твой подарок — <b>${esc(gift)}</b>!</span></div>
    <div class="ticket-perf" aria-hidden="true"><span>✂</span></div>
    ${t.task ? `<div class="ticket-task"><span class="ticket-label">Задание:</span> ${esc(t.task)}</div>` : ''}
    ${t.wish ? `<div class="ticket-wish"><span class="ticket-wish-star">✨</span> ${esc(t.wish)}</div>` : ''}
    <div class="ticket-actions">
      <button type="button" class="btn-paper" data-ticket-action="upload-image">📷 ${hasImg ? 'Заменить фото' : 'Добавить фото'}</button>
      ${hasImg ? '<button type="button" class="btn-paper btn-paper-danger" data-ticket-action="remove-image">✖ Убрать фото</button>' : ''}
    </div>
  </article>`;
}

function renderTicketDisplay(animate = false) {
  const display = $('#ticketDisplay');
  const empty = $('#ticketEmpty');
  if (!display || !empty) return;
  const t = findTicket(state.lottery.currentId);
  if (!t) {
    display.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  const idx = state.lottery.tickets.indexOf(t);
  display.innerHTML = ticketCardHTML(t, idx, animate);
}

function renderLottery(animate = false) {
  const tickets = state.lottery.tickets;
  const validIds = new Set(tickets.map(t => t.id));
  state.lottery.drawnIds = state.lottery.drawnIds.filter(id => validIds.has(id));
  if (state.lottery.currentId && !state.lottery.drawnIds.includes(state.lottery.currentId)) {
    state.lottery.currentId = state.lottery.drawnIds[state.lottery.drawnIds.length - 1] || null;
  }
  const remaining = tickets.length - state.lottery.drawnIds.length;

  const meta = $('#lotteryMeta');
  if (meta) meta.innerHTML = `В барабане осталось: <b>${Math.max(0, remaining)}</b> из <b>${tickets.length}</b>`;
  const btn = $('#drawTicketBtn');
  if (btn) {
    btn.disabled = drawing || remaining <= 0;
    btn.textContent = tickets.length === 0 ? '🎫 Билетов нет' : (remaining <= 0 ? '🎉 Билеты закончились' : (drawing ? '🎰 Барабан крутится…' : '🎲 Вытянуть билет'));
  }

  renderTicketDisplay(animate);

  const chips = $('#ticketChips');
  if (chips) {
    chips.innerHTML = tickets.map(t => {
      const isDrawn = state.lottery.drawnIds.includes(t.id);
      const isCurrent = t.id === state.lottery.currentId;
      return `<button type="button" class="ticket-chip ${isDrawn ? 'drawn' : ''} ${isCurrent ? 'current' : ''}" data-chip-ticket="${esc(t.id)}" ${isDrawn ? '' : 'disabled'} title="${isDrawn ? 'Показать билет' : 'Ещё не вытянут'}">
        <span class="chip-num">${esc(t.number)}</span>
        <span class="chip-title">${isDrawn ? esc(t.title) : '🔒 не вытянут'}</span>
      </button>`;
    }).join('') || '<div class="ed-empty">Билетов нет — добавьте их в редакторе.</div>';
  }
  const count = $('#ticketPoolCount');
  if (count) count.textContent = `· вытянуто ${state.lottery.drawnIds.length} из ${tickets.length}`;
}

function drawTicket() {
  if (drawing) return;
  const tickets = state.lottery.tickets;
  if (!tickets.length) {
    toast('В лотерее нет билетов — добавьте их в редакторе', 'error');
    return;
  }
  const remaining = tickets.filter(t => !state.lottery.drawnIds.includes(t.id));
  if (!remaining.length) {
    toast('Все билеты уже вытянуты! 🎉', 'info');
    return;
  }

  drawing = true;
  const btn = $('#drawTicketBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '🎰 Барабан крутится…';
  }
  const drum = $('#drum');
  if (drum) drum.classList.add('drawing');
  sound.drum();

  const display = $('#ticketDisplay');
  const empty = $('#ticketEmpty');
  if (empty) empty.classList.add('hidden');

  let ticks = 0;
  const totalTicks = 15;
  const spin = setInterval(() => {
    const rand = remaining[Math.floor(Math.random() * remaining.length)];
    if (display && !$('#ticketStage').closest('.hidden')) {
      display.innerHTML = `<div class="ticket-card ticket-rolling ticket-theme-${tickets.indexOf(rand) % 4}">
        <div class="ticket-num">🎄 БИЛЕТ № ${esc(rand.number)} 🎄</div>
        <h2 class="ticket-title">${esc(rand.title)}</h2>
        <div class="ticket-gift"><span class="ticket-ico">🎁</span><span>Твой подарок — <b>${esc(rand.gift || 'сюрприз')}</b>!</span></div>
      </div>`;
    }
    ticks++;
    if (ticks % 3 === 0) sound.tick();
    if (ticks >= totalTicks) {
      clearInterval(spin);
      const chosen = remaining[Math.floor(Math.random() * remaining.length)];
      state.lottery.drawnIds.push(chosen.id);
      state.lottery.currentId = chosen.id;
      saveStateNow();
      drawing = false;
      if (drum) drum.classList.remove('drawing');
      renderLottery(true);
      sound.win();
      burstConfetti(window.innerWidth / 2, window.innerHeight * 0.34, 95);
      toast(`Выпал билет № ${chosen.number} — «${chosen.title}»! 🎉`, 'success', 3200);
    }
  }, 85);
}

function bindLotteryEvents() {
  $('#drawTicketBtn').addEventListener('click', drawTicket);

  $('#resetLotteryBtn').addEventListener('click', () => {
    if (drawing) return;
    if (!confirm('Начать лотерею заново? Все вытянутые билеты снова попадут в барабан (тексты и картинки сохранятся).')) return;
    state.lottery.drawnIds = [];
    state.lottery.currentId = null;
    saveStateNow();
    renderLottery();
    sound.click();
    toast('Лотерея начата заново — все билеты в барабане!', 'info');
  });

  $('#ticketChips').addEventListener('click', e => {
    const chip = e.target.closest('[data-chip-ticket]');
    if (!chip || chip.disabled) return;
    const id = chip.dataset.chipTicket;
    if (!findTicket(id)) return;
    state.lottery.currentId = id;
    saveStateNow();
    renderLottery();
    sound.click();
    const stage = $('#ticketStage');
    if (stage && stage.scrollIntoView) stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  $('#ticketStage').addEventListener('click', e => {
    const btn = e.target.closest('[data-ticket-action]');
    if (!btn) return;
    const card = btn.closest('[data-ticket-id]');
    const ticketId = (card && card.dataset.ticketId) || state.lottery.currentId;
    const t = findTicket(ticketId);
    if (!t) return;
    const action = btn.dataset.ticketAction;
    if (action === 'upload-image') {
      pickImage(data => {
        const ticket = findTicket(ticketId);
        if (!ticket) return;
        ticket.image = data;
        saveStateNow();
        renderLottery();
        sound.select();
        toast('Фото добавлено к билету! 📷', 'success');
      });
    } else if (action === 'remove-image') {
      t.image = '';
      saveStateNow();
      renderLottery();
      toast('Фото убрано из билета', 'info');
    }
  });
}
