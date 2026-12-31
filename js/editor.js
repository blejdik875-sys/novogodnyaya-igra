'use strict';

/* ==================== РЕДАКТОР ==================== */
let editorTab = 'quiz';

function openEditor() {
  const overlay = $('#editorOverlay');
  overlay.classList.remove('hidden');
  document.body.classList.add('modal-open');
  renderEditor();
}

function closeEditor() {
  $('#editorOverlay').classList.add('hidden');
  if ($('#questionModal').classList.contains('hidden')) {
    document.body.classList.remove('modal-open');
  }
  saveStateNow();
  renderAll();
  if (memory) renderMemory();
}

function renderEditor(resetScroll = false) {
  const body = $('#editorBody');
  if (!body) return;
  const prevScroll = resetScroll ? 0 : body.scrollTop;
  $$('#editorTabs .ed-tab').forEach(b => b.classList.toggle('active', b.dataset.edtab === editorTab));
  if (editorTab === 'quiz') body.innerHTML = quizEditorHTML();
  else if (editorTab === 'lottery') body.innerHTML = lotteryEditorHTML();
  else if (editorTab === 'players') body.innerHTML = playersEditorHTML();
  else if (editorTab === 'extras') body.innerHTML = extrasEditorHTML();
  else body.innerHTML = settingsEditorHTML();
  body.scrollTop = prevScroll;
}

function quizEditorHTML() {
  const cats = state.quiz.categories;
  const catHtml = cats.map((cat, ci) => {
    const qs = cat.questions.map((q, qi) => `
      <div class="ed-question">
        <div class="ed-q-head">
          <label class="ed-inline-field">Стоимость
            <input type="number" class="ed-input ed-value" data-bind="question" data-cat="${esc(cat.id)}" data-q="${esc(q.id)}" data-field="value" value="${Number(q.value) || 0}" min="0" step="50">
          </label>
          <div class="ed-icon-group">
            <button type="button" class="icon-btn" data-action="move-q" data-cat="${esc(cat.id)}" data-q="${esc(q.id)}" data-dir="-1" title="Выше" ${qi === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="icon-btn" data-action="move-q" data-cat="${esc(cat.id)}" data-q="${esc(q.id)}" data-dir="1" title="Ниже" ${qi === cat.questions.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="icon-btn danger" data-action="del-q" data-cat="${esc(cat.id)}" data-q="${esc(q.id)}" title="Удалить вопрос">🗑</button>
          </div>
        </div>
        <textarea class="ed-textarea" data-bind="question" data-cat="${esc(cat.id)}" data-q="${esc(q.id)}" data-field="text" placeholder="Текст вопроса" rows="2">${esc(q.text)}</textarea>
        <textarea class="ed-textarea ed-answer" data-bind="question" data-cat="${esc(cat.id)}" data-q="${esc(q.id)}" data-field="answer" placeholder="Ответ" rows="2">${esc(q.answer)}</textarea>
        <div class="ed-img-row">
          ${q.image ? `<img class="ed-thumb" src="${q.image}" alt="Картинка вопроса">` : ''}
          <button type="button" class="btn-ghost btn-sm" data-action="upload-q-img" data-cat="${esc(cat.id)}" data-q="${esc(q.id)}">📷 ${q.image ? 'Заменить фото' : 'Добавить фото'}</button>
          ${q.image ? `<button type="button" class="btn-ghost btn-sm btn-danger-ghost" data-action="remove-q-img" data-cat="${esc(cat.id)}" data-q="${esc(q.id)}">✖ Убрать фото</button>` : ''}
        </div>
      </div>`).join('');
    return `<section class="ed-cat">
      <div class="ed-cat-head">
        <input type="text" class="ed-input ed-emoji" data-bind="cat" data-cat="${esc(cat.id)}" data-field="emoji" value="${esc(cat.emoji)}" maxlength="8" aria-label="Эмодзи категории" title="Эмодзи категории">
        <input type="text" class="ed-input ed-cat-name" data-bind="cat" data-cat="${esc(cat.id)}" data-field="name" value="${esc(cat.name)}" maxlength="40" placeholder="Название категории">
        <div class="ed-icon-group">
          <button type="button" class="icon-btn" data-action="move-cat" data-cat="${esc(cat.id)}" data-dir="-1" title="Выше" ${ci === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="icon-btn" data-action="move-cat" data-cat="${esc(cat.id)}" data-dir="1" title="Ниже" ${ci === cats.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="icon-btn danger" data-action="del-cat" data-cat="${esc(cat.id)}" title="Удалить категорию">🗑</button>
        </div>
      </div>
      <div class="ed-questions">${qs || '<div class="ed-empty">В этой категории пока нет вопросов.</div>'}</div>
      <div class="ed-cat-foot"><button type="button" class="btn-ghost btn-sm" data-action="add-q" data-cat="${esc(cat.id)}">＋ Добавить вопрос</button></div>
    </section>`;
  }).join('');

  return `<div class="ed-section">
      <label class="ed-label" for="edQuizTitle">Название игры</label>
      <input id="edQuizTitle" type="text" class="ed-input ed-input-wide" data-bind="quiz-title" value="${esc(state.quiz.title)}" maxlength="60">
      <div class="ed-hint">На игровом поле вопросы сортируются по стоимости — от дешёвых к дорогим. Фото можно добавить кнопкой «Добавить фото»: файлом, перетаскиванием, из буфера или по ссылке. Они сжимаются и сохраняются прямо в браузере.</div>
    </div>
    <div class="ed-cats">${catHtml || '<div class="ed-empty">Категорий пока нет — добавьте первую!</div>'}</div>
    <div class="ed-foot"><button type="button" class="btn-gold" data-action="add-cat">＋ Добавить категорию</button></div>`;
}

function lotteryEditorHTML() {
  const tickets = state.lottery.tickets;
  const cards = tickets.map((t, ti) => `<section class="ed-ticket">
      <div class="ed-ticket-head">
        <label class="ed-inline-field">№ <input type="text" class="ed-input ed-ticket-num" data-bind="ticket" data-ticket="${esc(t.id)}" data-field="number" value="${esc(t.number)}" maxlength="6"></label>
        <input type="text" class="ed-input ed-ticket-title" data-bind="ticket" data-ticket="${esc(t.id)}" data-field="title" value="${esc(t.title)}" maxlength="60" placeholder="Название билета">
        <div class="ed-icon-group">
          <button type="button" class="icon-btn" data-action="move-ticket" data-ticket="${esc(t.id)}" data-dir="-1" title="Выше" ${ti === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="icon-btn" data-action="move-ticket" data-ticket="${esc(t.id)}" data-dir="1" title="Ниже" ${ti === tickets.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="icon-btn danger" data-action="del-ticket" data-ticket="${esc(t.id)}" title="Удалить билет">🗑</button>
        </div>
      </div>
      <div class="ed-grid-2">
        <label class="ed-field"><span>Подарок</span><input type="text" class="ed-input" data-bind="ticket" data-ticket="${esc(t.id)}" data-field="gift" value="${esc(t.gift)}" placeholder="Например, шоколадка"></label>
        <label class="ed-field"><span>Задание</span><textarea class="ed-textarea" data-bind="ticket" data-ticket="${esc(t.id)}" data-field="task" rows="2">${esc(t.task)}</textarea></label>
        <label class="ed-field ed-span-2"><span>Пожелание</span><textarea class="ed-textarea" data-bind="ticket" data-ticket="${esc(t.id)}" data-field="wish" rows="2">${esc(t.wish)}</textarea></label>
      </div>
      <div class="ed-img-row">
        ${t.image ? `<img class="ed-thumb" src="${t.image}" alt="Картинка билета">` : ''}
        <button type="button" class="btn-ghost btn-sm" data-action="upload-ticket-img" data-ticket="${esc(t.id)}">📷 ${t.image ? 'Заменить фото' : 'Добавить фото'}</button>
        ${t.image ? `<button type="button" class="btn-ghost btn-sm btn-danger-ghost" data-action="remove-ticket-img" data-ticket="${esc(t.id)}">✖ Убрать фото</button>` : ''}
      </div>
    </section>`).join('');

  return `<div class="ed-hint">Меняйте тексты билетов, добавляйте и удаляйте билеты, прикрепляйте фото. Фото можно добавить и прямо на вытянутом билете в разделе «Лотерея».</div>
    <div class="ed-tickets">${cards || '<div class="ed-empty">Билетов пока нет — добавьте первый!</div>'}</div>
    <div class="ed-foot"><button type="button" class="btn-gold" data-action="add-ticket">＋ Добавить билет</button></div>`;
}

function playersEditorHTML() {
  const rows = state.players.map(p => `<div class="ed-player-row">
      <input type="text" class="ed-input ed-emoji" data-bind="player" data-player="${esc(p.id)}" data-field="emoji" value="${esc(p.emoji)}" maxlength="8" aria-label="Эмодзи игрока">
      <input type="text" class="ed-input ed-player-name" data-bind="player" data-player="${esc(p.id)}" data-field="name" value="${esc(p.name)}" maxlength="24" placeholder="Имя">
      <label class="ed-inline-field">Баллы <input type="number" class="ed-input ed-player-score" data-bind="player" data-player="${esc(p.id)}" data-field="score" value="${Number(p.score) || 0}" step="50"></label>
      <button type="button" class="icon-btn danger" data-action="del-player" data-player="${esc(p.id)}" title="Удалить игрока">🗑</button>
    </div>`).join('');
  return `<div class="ed-hint">Игроков и команды можно добавлять и на главном экране. Здесь можно переименовать, сменить эмодзи, поправить баллы или удалить.</div>
    <div class="ed-add-player">
      <input id="edNewPlayerEmoji" type="text" class="ed-input ed-emoji" placeholder="🎅" maxlength="8" aria-label="Эмодзи нового игрока">
      <input id="edNewPlayerName" type="text" class="ed-input ed-input-grow" placeholder="Имя нового игрока или команды" maxlength="24">
      <button type="button" class="btn-gold" data-action="add-editor-player">＋ Добавить</button>
    </div>
    <div class="ed-players">${rows || '<div class="ed-empty">Игроков пока нет.</div>'}</div>`;
}

function extrasEditorHTML() {
  return `<div class="ed-section">
      <h3 class="ed-h3">🐊 Слова для «Новогоднего крокодила»</h3>
      <div class="ed-hint">Каждое слово или словосочетание — с новой строки. Можно добавлять свои и удалять лишние.</div>
      <textarea class="ed-textarea ed-words" data-bind="croc-words" rows="16" spellcheck="false">${esc((state.extras.crocWords || []).join('\n'))}</textarea>
      <div class="ed-inline-actions">
        <span class="ed-hint">Слов: <b id="edCrocCount">${crocWordsClean().length}</b></span>
        <button type="button" class="btn-ghost btn-sm" data-action="reset-croc-words">↺ Вернуть стандартные слова</button>
      </div>
    </div>
    <div class="ed-section">
      <h3 class="ed-h3">🃏 «Мемори»</h3>
      <div class="ed-hint">В игре 8 пар картинок: 🎄 🎁 🎅 ⛄ 🦌 🔔 ⭐ 🍊. Каждая новая партия перемешивается заново.</div>
    </div>`;
}

function settingsEditorHTML() {
  const s = state.settings;
  const vol = Math.max(0, Math.min(100, Number(s.bgVolume) || 0));
  const list = Array.isArray(s.bgPlaylist) ? s.bgPlaylist : [];
  const curId = s.bgCurrentId;
  const curIdx = Math.max(0, list.findIndex(t => t.id === curId));
  const cur = list[curIdx] || list[0] || { id: 'builtin', type: 'builtin', name: 'Встроенная мелодия' };
  const rows = list.map((t, i) => {
    const isCur = t.id === cur.id;
    const sub = t.type === 'builtin'
      ? '🎼 Синтезируется прямо на сайте'
      : t.type === 'file'
        ? '📁 Файл хранится в этом браузере'
        : '🔗 ' + esc(t.url || '');
    const ph = t.type === 'file' ? 'Аудиофайл' : t.type === 'url' ? 'Музыка по ссылке' : 'Встроенная мелодия';
    return `<div class="ed-track ${isCur ? 'current' : ''}" data-track-row="${esc(t.id)}">
        <button type="button" class="ed-track-play" data-action="pl-play" data-track="${esc(t.id)}" title="${isCur ? 'Играет сейчас' : 'Включить этот трек'}" aria-label="${isCur ? 'Играет сейчас' : 'Включить трек'}">${isCur ? '🔊' : '▶'}</button>
        <div class="ed-track-main">
          <input type="text" class="ed-input ed-track-name" data-bind="playlist-name" data-track="${esc(t.id)}" value="${esc(t.name || '')}" maxlength="80" placeholder="${ph}" aria-label="Название трека">
          <div class="ed-track-sub">${sub}${isCur ? ' · <b>сейчас играет</b>' : ''}</div>
        </div>
        <div class="ed-icon-group">
          <button type="button" class="icon-btn" data-action="pl-up" data-track="${esc(t.id)}" title="Выше" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="icon-btn" data-action="pl-down" data-track="${esc(t.id)}" title="Ниже" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
          ${t.type === 'builtin' ? '' : `<button type="button" class="icon-btn danger" data-action="pl-del" data-track="${esc(t.id)}" title="Удалить трек">🗑</button>`}
        </div>
      </div>`;
  }).join('');

  return `<div class="ed-section">
      <h3 class="ed-h3">🎵 Фоновая музыка и плейлист</h3>
      <div class="ed-hint">Соберите свой плейлист: встроенная мелодия, ваши аудиофайлы (MP3, OGG, WAV, M4A… до 30 МБ каждый) и ссылки на аудио. Треки можно переименовывать, менять местами и удалять. Файлы хранятся в этом браузере и не входят в резервную копию JSON; порядок треков, названия и ссылки сохраняются в настройках.</div>
      <div class="ed-music-box">
        <div class="ed-playlist">${rows || '<div class="ed-empty">Плейлист пуст.</div>'}</div>
        <div class="ed-music-add">
          <button type="button" class="btn-gold btn-sm" data-action="bg-add-files">＋ Добавить аудиофайлы</button>
          <span class="ed-hint ed-hint-tight">Можно выбрать сразу несколько файлов</span>
        </div>
        <div class="ed-url-row ed-url-row-wrap">
          <input type="url" class="ed-input ed-input-grow" id="edBgUrl" placeholder="https://… ссылка на MP3 или OGG" aria-label="Ссылка на аудио">
          <input type="text" class="ed-input ed-bg-name-input" id="edBgName" placeholder="Название (необязательно)" maxlength="80" aria-label="Название трека">
          <button type="button" class="btn-ghost btn-sm" data-action="bg-add-url">＋ Добавить по ссылке</button>
        </div>
        <div class="ed-music-status">
          <span>Сейчас: <b>${esc(cur.name || (cur.type === 'file' ? 'Аудиофайл' : cur.type === 'url' ? 'Музыка по ссылке' : 'Встроенная мелодия'))}</b>${list.length > 1 ? ' · трек ' + (curIdx + 1) + ' из ' + list.length : ''} · ${s.bgMusic ? 'музыка включена' : 'музыка выключена'}</span>
        </div>
        <div class="ed-music-vol">
          <span class="ed-inline-field">🔊 Громкость</span>
          <input type="range" class="ed-range" min="0" max="100" step="1" data-bind="setting" data-setting="bgVolume" value="${vol}" aria-label="Громкость фоновой музыки">
          <b id="edBgVolVal">${vol}%</b>
        </div>
        <div class="ed-hint ed-hint-tight">Кнопки ⏮ / 🎵 / ⏭ и громкость всегда доступны в панели «Фоновая музыка» в левом нижнем углу сайта. Текущий трек можно переключить и там.</div>
      </div>
    </div>
    <div class="ed-section">
      <h3 class="ed-h3">⚙️ Настройки</h3>
      <div class="ed-settings">
        <label class="ed-field"><span>Таймер вопроса, сек (0 — выключить)</span><input type="number" class="ed-input" data-bind="setting" data-setting="questionTimer" value="${Number(s.questionTimer)}" min="0" max="600" step="5"></label>
        <label class="ed-field"><span>Длительность раунда «Крокодила», сек</span><input type="number" class="ed-input" data-bind="setting" data-setting="crocTimer" value="${Number(s.crocTimer)}" min="15" max="600" step="5"></label>
        <label class="ed-check"><input type="checkbox" data-bind="setting" data-setting="rotateTurn" ${s.rotateTurn ? 'checked' : ''}><span>Ход переходит по очереди после каждого вопроса</span></label>
        <label class="ed-check"><input type="checkbox" data-bind="setting" data-setting="sound" ${s.sound ? 'checked' : ''}><span>Звуковые эффекты</span></label>
      </div>
    </div>
    <div class="ed-section">
      <h3 class="ed-h3">💾 Данные</h3>
      <div class="ed-hint">Всё хранится в этом браузере. Резервная копия сохраняет вопросы, билеты, игроков, картинки, настройки и прогресс в один JSON-файл.</div>
      <div class="ed-data-btns">
        <button type="button" class="btn-gold" data-action="export-data">⬇️ Скачать резервную копию</button>
        <button type="button" class="btn-ghost" data-action="import-data">⬆️ Загрузить из файла</button>
        <button type="button" class="btn-ghost" data-action="reset-progress">↺ Сбросить прогресс игры</button>
        <button type="button" class="btn-ghost" data-action="reset-quiz">🧩 Вернуть стандартные вопросы</button>
        <button type="button" class="btn-ghost" data-action="reset-lottery">🎁 Вернуть стандартные билеты</button>
        <button type="button" class="btn-danger-ghost" data-action="reset-all">🗑 Сбросить всё к заводским настройкам</button>
      </div>
    </div>`;
}

function handleEditorField(el) {
  const bind = el.dataset.bind;
  if (!bind) return;
  if (bind === 'quiz-title') {
    state.quiz.title = el.value;
    const hero = $('#heroTitle');
    if (hero) hero.textContent = el.value || 'Новогодняя Своя игра';
    document.title = '🎄 ' + (el.value || 'Новогодняя Своя игра');
    scheduleSave();
    return;
  }
  if (bind === 'cat') {
    const cat = findCat(el.dataset.cat);
    if (!cat) return;
    cat[el.dataset.field] = el.value;
    scheduleSave();
    return;
  }
  if (bind === 'question') {
    const q = findQuestion(el.dataset.cat, el.dataset.q);
    if (!q) return;
    if (el.dataset.field === 'value') {
      const v = parseInt(el.value, 10);
      q.value = Number.isFinite(v) && v >= 0 ? v : 0;
    } else {
      q[el.dataset.field] = el.value;
    }
    scheduleSave();
    return;
  }
  if (bind === 'ticket') {
    const t = findTicket(el.dataset.ticket);
    if (!t) return;
    t[el.dataset.field] = el.value;
    scheduleSave();
    return;
  }
  if (bind === 'player') {
    const p = findPlayer(el.dataset.player);
    if (!p) return;
    const f = el.dataset.field;
    if (f === 'score') {
      const v = parseInt(el.value, 10);
      p.score = Number.isFinite(v) ? v : 0;
    } else if (f === 'emoji') {
      p.emoji = el.value;
    } else if (f === 'name') {
      p.name = el.value;
    }
    scheduleSave();
    return;
  }
  if (bind === 'croc-words') {
    state.extras.crocWords = el.value.split(/\r?\n/).map(w => w.trim()).filter(Boolean);
    const c = $('#edCrocCount');
    if (c) c.textContent = state.extras.crocWords.length;
    scheduleSave();
    return;
  }
  if (bind === 'playlist-name') {
    bgMusic.renameTrack(el.dataset.track, el.value);
    return;
  }
  if (bind === 'setting') {
    const key = el.dataset.setting;
    if (key === 'bgVolume') {
      bgMusic.setVolume(el.value, true);
      scheduleSave();
      return;
    }
    if (key === 'sound') {
      state.settings.sound = !!el.checked;
      updateSoundBtn();
    } else if (key === 'rotateTurn') {
      state.settings.rotateTurn = !!el.checked;
    } else {
      let v = parseInt(el.value, 10);
      if (!Number.isFinite(v)) v = key === 'questionTimer' ? 45 : 60;
      if (key === 'questionTimer') v = Math.max(0, Math.min(600, v));
      else v = Math.max(15, Math.min(600, v));
      state.settings[key] = v;
    }
    scheduleSave();
  }
}

function moveInArray(arr, id, dir) {
  const i = arr.findIndex(x => x.id === id);
  if (i < 0) return false;
  const ni = i + dir;
  if (ni < 0 || ni >= arr.length) return false;
  [arr[i], arr[ni]] = [arr[ni], arr[i]];
  return true;
}

function resetMiniGamesUI() {
  if (croc) resetCrocToSetup();
  if (memory) initMemory();
}

function exportData() {
  try {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'novogodnyaya-igra-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Резервная копия скачивается…', 'success');
  } catch (err) {
    toast('Не удалось создать файл резервной копии', 'error');
  }
}

function handleEditorClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const catId = btn.dataset.cat;
  const qId = btn.dataset.q;
  const ticketId = btn.dataset.ticket;
  const playerId = btn.dataset.player;
  let changed = false;

  if (action === 'add-cat') {
    state.quiz.categories.push({
      id: uid(), emoji: '🎄', name: 'Новая категория',
      questions: [{ id: uid(), value: 100, text: 'Новый вопрос', answer: 'Ответ', image: '' }]
    });
    changed = true;
  } else if (action === 'del-cat') {
    const cat = findCat(catId);
    if (!cat) return;
    if (!confirm(`Удалить категорию «${cat.name}» и все её вопросы?`)) return;
    const qids = new Set(cat.questions.map(q => q.id));
    state.quiz.categories = state.quiz.categories.filter(c => c.id !== catId);
    state.game.usedQuestionIds = state.game.usedQuestionIds.filter(id => !qids.has(id));
    changed = true;
  } else if (action === 'move-cat') {
    changed = moveInArray(state.quiz.categories, catId, Number(btn.dataset.dir));
  } else if (action === 'add-q') {
    const cat = findCat(catId);
    if (!cat) return;
    const maxVal = cat.questions.reduce((m, q) => Math.max(m, Number(q.value) || 0), 0);
    cat.questions.push({ id: uid(), value: maxVal + 100, text: 'Новый вопрос', answer: 'Ответ', image: '' });
    changed = true;
  } else if (action === 'del-q') {
    const cat = findCat(catId);
    if (!cat) return;
    if (!confirm('Удалить этот вопрос?')) return;
    cat.questions = cat.questions.filter(q => q.id !== qId);
    state.game.usedQuestionIds = state.game.usedQuestionIds.filter(id => id !== qId);
    changed = true;
  } else if (action === 'move-q') {
    const cat = findCat(catId);
    if (!cat) return;
    changed = moveInArray(cat.questions, qId, Number(btn.dataset.dir));
  } else if (action === 'upload-q-img') {
    pickImage(data => {
      const q = findQuestion(catId, qId);
      if (!q) return;
      q.image = data;
      saveStateNow();
      renderEditor();
      toast('Фото добавлено к вопросу 📷', 'success');
    });
    return;
  } else if (action === 'remove-q-img') {
    const q = findQuestion(catId, qId);
    if (!q) return;
    q.image = '';
    changed = true;
  } else if (action === 'add-ticket') {
    state.lottery.tickets.push({
      id: uid(), number: String(state.lottery.tickets.length + 1), title: 'НОВЫЙ БИЛЕТ',
      gift: 'подарок', task: 'Выполни новогоднее задание!', wish: 'Пусть год будет счастливым!', image: ''
    });
    changed = true;
  } else if (action === 'del-ticket') {
    const t = findTicket(ticketId);
    if (!t) return;
    if (!confirm(`Удалить билет № ${t.number} «${t.title}»?`)) return;
    state.lottery.tickets = state.lottery.tickets.filter(x => x.id !== ticketId);
    state.lottery.drawnIds = state.lottery.drawnIds.filter(id => id !== ticketId);
    if (state.lottery.currentId === ticketId) {
      state.lottery.currentId = state.lottery.drawnIds[state.lottery.drawnIds.length - 1] || null;
    }
    changed = true;
  } else if (action === 'move-ticket') {
    changed = moveInArray(state.lottery.tickets, ticketId, Number(btn.dataset.dir));
  } else if (action === 'upload-ticket-img') {
    pickImage(data => {
      const t = findTicket(ticketId);
      if (!t) return;
      t.image = data;
      saveStateNow();
      renderEditor();
      renderLottery();
      toast('Фото добавлено к билету 📷', 'success');
    });
    return;
  } else if (action === 'remove-ticket-img') {
    const t = findTicket(ticketId);
    if (!t) return;
    t.image = '';
    changed = true;
  } else if (action === 'add-editor-player') {
    const nameInput = $('#edNewPlayerName');
    const emojiInput = $('#edNewPlayerEmoji');
    if (!nameInput) return;
    const ok = addPlayer(nameInput.value, emojiInput ? emojiInput.value : '');
    if (!ok) {
      nameInput.focus();
      return;
    }
    changed = true;
  } else if (action === 'del-player') {
    const p = findPlayer(playerId);
    if (!p) return;
    if (!confirm(`Удалить игрока «${p.name}»?`)) return;
    state.players = state.players.filter(x => x.id !== playerId);
    ensureActivePlayer();
    refreshCrocSelect();
    changed = true;
  } else if (action === 'reset-croc-words') {
    if (!confirm('Вернуть стандартный набор слов для «Крокодила»?')) return;
    state.extras.crocWords = deepClone(window.NY_DEFAULTS.crocWords);
    changed = true;
  } else if (action === 'bg-add-files') {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = bgMusic.accept || 'audio/*';
    inp.multiple = true;
    inp.style.display = 'none';
    inp.addEventListener('change', () => {
      const files = Array.from(inp.files || []);
      inp.remove();
      if (!files.length) return;
      bgMusic.addFiles(files).then(res => {
        renderEditor();
        const added = res.added.length;
        const skipped = res.skipped.length;
        if (added) {
          let msg = added === 1
            ? 'Трек добавлен в плейлист: ' + res.added[0].name + ' 🎵'
            : 'Добавлено треков: ' + added + ' 🎵';
          if (!res.storedAll) msg += ' · но браузер не смог сохранить файл — после перезагрузки добавьте его снова';
          toast(msg, res.storedAll ? 'success' : 'info', res.storedAll ? 3200 : 5600);
        }
        if (skipped) {
          toast('Не добавлено: ' + res.skipped.map(x => x.name + ' (' + x.reason + ')').join(', '), 'error', 5200);
        }
      }).catch(err => {
        toast('Не удалось добавить аудио: ' + (err.message || 'ошибка'), 'error', 4200);
      });
    });
    document.body.appendChild(inp);
    inp.click();
    return;
  } else if (action === 'bg-add-url') {
    const urlInp = $('#edBgUrl');
    const nameInp = $('#edBgName');
    try {
      const tr = bgMusic.addUrl(urlInp ? urlInp.value : '', nameInp ? nameInp.value : '');
      renderEditor();
      toast('Трек «' + tr.name + '» добавлен в плейлист 🎵', 'success', 2800);
    } catch (err) {
      toast(err.message || 'Проверьте ссылку', 'error', 3600);
      if (urlInp) urlInp.focus();
    }
    return;
  } else if (action === 'pl-play') {
    const id = btn.dataset.track;
    const tr = (state.settings.bgPlaylist || []).find(t => t.id === id);
    if (!tr) return;
    bgMusic.selectTrack(id, true);
    renderEditor();
    toast('Включён трек: ' + (tr.name || 'без названия') + ' 🎵', 'success', 2000);
    return;
  } else if (action === 'pl-up' || action === 'pl-down') {
    const id = btn.dataset.track;
    const dir = action === 'pl-up' ? -1 : 1;
    if (bgMusic.moveTrack(id, dir)) renderEditor();
    return;
  } else if (action === 'pl-del') {
    const id = btn.dataset.track;
    const tr = (state.settings.bgPlaylist || []).find(t => t.id === id);
    if (!tr) return;
    const nm = tr.name || (tr.type === 'url' ? 'Музыка по ссылке' : 'Аудиофайл');
    if (!confirm(`Удалить трек «${nm}» из плейлиста?`)) return;
    bgMusic.removeTrack(id).then(() => {
      renderEditor();
      toast('Трек удалён из плейлиста', 'info', 2200);
    });
    return;
  } else if (action === 'export-data') {
    exportData();
    return;
  } else if (action === 'import-data') {
    pickFile('.json,application/json', async file => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || !parsed.quiz || !parsed.lottery) throw new Error('Это не файл резервной копии');
        if (!confirm('Загрузить данные из файла? Текущие вопросы, билеты, игроки и настройки будут заменены.')) return;
        state = normalizeState(parsed);
        saveStateNow();
        resetMiniGamesUI();
        bgMusic.refresh();
        renderAll();
        renderEditor();
        toast('Данные из файла загружены!', 'success');
      } catch (err) {
        toast('Не удалось загрузить файл: ' + (err.message || 'ошибка'), 'error', 4000);
      }
    });
    return;
  } else if (action === 'reset-progress') {
    if (!confirm('Сбросить очки игроков, сыгранные вопросы и вытянутые билеты? Вопросы, билеты и картинки останутся.')) return;
    state.players.forEach(p => { p.score = 0; });
    state.game.usedQuestionIds = [];
    state.game.activePlayerId = state.players.length ? state.players[0].id : null;
    state.lottery.drawnIds = [];
    state.lottery.currentId = null;
    saveStateNow();
    resetMiniGamesUI();
    renderAll();
    renderEditor();
    toast('Прогресс игры сброшен', 'success');
    return;
  } else if (action === 'reset-quiz') {
    if (!confirm('Вернуть стандартные вопросы квиза? Ваши вопросы и картинки в квизе будут заменены.')) return;
    state.quiz.categories = deepClone(window.NY_DEFAULTS.categories);
    state.quiz.title = window.NY_DEFAULTS.quizTitle;
    state.game.usedQuestionIds = [];
    saveStateNow();
    renderAll();
    renderEditor();
    toast('Вопросы квиза восстановлены по умолчанию', 'success');
    return;
  } else if (action === 'reset-lottery') {
    if (!confirm('Вернуть стандартные 10 билетов? Ваши билеты и картинки в лотерее будут заменены.')) return;
    state.lottery.tickets = deepClone(window.NY_DEFAULTS.tickets);
    state.lottery.drawnIds = [];
    state.lottery.currentId = null;
    saveStateNow();
    renderAll();
    renderEditor();
    toast('Билеты лотереи восстановлены по умолчанию', 'success');
    return;
  } else if (action === 'reset-all') {
    if (!confirm('Точно сбросить ВСЁ: вопросы, билеты, игроков, картинки, настройки и прогресс?')) return;
    localStorage.removeItem(STORAGE_KEY);
    state = createDefaultState();
    saveStateNow();
    resetMiniGamesUI();
    bgMusic.resetAll();
    renderAll();
    renderEditor();
    toast('Всё сброшено к стандартным настройкам', 'success');
    return;
  }

  if (changed) {
    saveStateNow();
    renderEditor();
  }
}

function bindEditorEvents() {
  $('#editorBtn').addEventListener('click', openEditor);
  $('#editorCloseBtn').addEventListener('click', closeEditor);

  $('#editorTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-edtab]');
    if (!b) return;
    editorTab = b.dataset.edtab;
    renderEditor(true);
    sound.click();
  });

  const body = $('#editorBody');
  body.addEventListener('input', e => {
    if (e.target && e.target.dataset && e.target.dataset.bind) handleEditorField(e.target);
  });
  body.addEventListener('change', e => {
    const el = e.target;
    if (!el || !el.dataset || !el.dataset.bind) return;
    handleEditorField(el);
    if (el.dataset.bind === 'setting' && el.type === 'number') {
      const key = el.dataset.setting;
      if (key === 'questionTimer' || key === 'crocTimer') el.value = state.settings[key];
    }
  });
  body.addEventListener('click', handleEditorClick);
}
