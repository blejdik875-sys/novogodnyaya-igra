'use strict';

/* ==================== ГЛАВНЫЙ МОДУЛЬ ==================== */
let activeTab = 'quiz';

function updateSoundBtn() {
  const btn = $('#soundBtn');
  if (!btn) return;
  const on = !!(state && state.settings.sound);
  btn.textContent = on ? '🔊' : '🔇';
  btn.title = on ? 'Звук включён — нажмите, чтобы выключить' : 'Звук выключен — нажмите, чтобы включить';
  btn.classList.toggle('off', !on);
}

function renderStatic() {
  const title = state.quiz.title || 'Новогодняя Своя игра';
  const hero = $('#heroTitle');
  if (hero) hero.textContent = title;
  document.title = '🎄 ' + title;
  updateSoundBtn();
}

function renderAll() {
  renderStatic();
  renderQuiz();
  renderLottery();
  refreshCrocSelect();
  if (memory) renderMemory();
}

function switchTab(name) {
  activeTab = name;
  $$('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  $$('.tab-panel').forEach(p => p.classList.toggle('hidden', p.id !== 'tab-' + name));
  if (name === 'lottery') renderLottery();
  if (name === 'crocodile') refreshCrocSelect();
  if (name === 'memory') {
    if (!memory) initMemory();
    else renderMemory();
  }
  try {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) { /* ignore */ }
}

function bindTabsEvents() {
  const tabs = $('.tabs');
  if (tabs) {
    tabs.addEventListener('click', e => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      switchTab(btn.dataset.tab);
      sound.click();
    });
  }

  $('#soundBtn').addEventListener('click', () => {
    state.settings.sound = !state.settings.sound;
    updateSoundBtn();
    saveStateNow();
    if (state.settings.sound) sound.click();
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const pOverlay = $('#photoModal');
    const qOverlay = $('#questionModal');
    const eOverlay = $('#editorOverlay');
    if (pOverlay && !pOverlay.classList.contains('hidden')) {
      closePhotoPicker();
    } else if (qOverlay && !qOverlay.classList.contains('hidden')) {
      closeQuestion();
    } else if (eOverlay && !eOverlay.classList.contains('hidden')) {
      closeEditor();
    }
  });
}

function init() {
  state = loadState();
  initSnow();
  bindTabsEvents();
  bindQuizEvents();
  bindLotteryEvents();
  bindGamesEvents();
  bindEditorEvents();
  bindPhotoPickerEvents();
  bgMusic.init();
  renderAll();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
