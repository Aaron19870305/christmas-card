import { ChristmasScene } from './scene.js';
import { MusicBoxAudio } from './audio.js';
import {
  PRESET_MESSAGES,
  parseCardParams,
  buildShareUrl
} from './params.js';

const canvas = document.getElementById('scene-canvas');
const coverOverlay = document.getElementById('cover-overlay');
const unwrapBtn = document.getElementById('unwrap-btn');
const hudLayer = document.getElementById('hud-layer');
const gestureHint = document.getElementById('gesture-hint');

const coverToName = document.getElementById('cover-to-name');
const dockToTag = document.getElementById('dock-to-tag');
const dockPreview = document.getElementById('dock-preview');
const dockCompactBtn = document.getElementById('dock-compact-btn');
const dockExpanded = document.getElementById('dock-expanded');
const letterCloseBtn = document.getElementById('letter-close-btn');
const letterToName = document.getElementById('letter-to-name');
const letterBody = document.getElementById('letter-body');
const letterFrom = document.getElementById('letter-from');

const audioToggleBtn = document.getElementById('audio-toggle');
const cardTitleBtn = document.getElementById('card-title-btn');
const lightModePill = document.getElementById('light-mode-pill');

// 隐藏链接生成器 DOM
const editorBackdrop = document.getElementById('editor-backdrop');
const editorCloseBtn = document.getElementById('editor-close');
const inputTo = document.getElementById('input-to');
const inputMsg = document.getElementById('input-msg');
const inputFrom = document.getElementById('input-from');
const presetChipsEl = document.getElementById('preset-chips');
const generatedUrlEl = document.getElementById('generated-url');
const previewCardBtn = document.getElementById('preview-card-btn');
const copyUrlBtn = document.getElementById('copy-url-btn');
const copyToastEl = document.getElementById('copy-toast');

let cardData = parseCardParams();
let isUnwrapped = false;
let hintDismissed = false;
let modePillTimer = null;

const audio = new MusicBoxAudio();
const scene = new ChristmasScene(canvas, {
  onAssembled: () => {
    window.setTimeout(dismissHint, 6500);
  }
});

function renderCardText(data) {
  cardData = { ...cardData, ...data };
  coverToName.textContent = cardData.to;
  dockToTag.textContent = `To ${cardData.to}`;
  dockPreview.textContent = cardData.msg.replace(/\s+/g, ' ');
  letterToName.textContent = cardData.to;
  letterBody.textContent = cardData.msg;
  letterFrom.textContent = `—— ${cardData.from}`;
}

function updateAudioButtonUI() {
  const playing = audio.isPlaying && !audio.isMuted;
  audioToggleBtn.classList.toggle('is-playing', playing);
  audioToggleBtn.classList.toggle('is-muted', audio.isMuted || !audio.isPlaying);
  audioToggleBtn.setAttribute('aria-pressed', String(!audio.isMuted));
}

function dismissHint() {
  if (hintDismissed) return;
  hintDismissed = true;
  gestureHint.classList.add('is-faded');
}

function showLightModePill(modeName) {
  lightModePill.textContent = `✦ 灯效：${modeName}`;
  lightModePill.classList.add('is-visible');
  if (modePillTimer) clearTimeout(modePillTimer);
  modePillTimer = window.setTimeout(() => {
    lightModePill.classList.remove('is-visible');
  }, 2200);
}

function setLetterExpanded(expanded) {
  dockCompactBtn.hidden = expanded;
  dockExpanded.hidden = !expanded;
  dockCompactBtn.setAttribute('aria-expanded', String(expanded));
}

function unwrapCard() {
  if (isUnwrapped) return;
  isUnwrapped = true;

  audio.unlockAndStart();
  audio.playUnwrapChime();
  updateAudioButtonUI();

  coverOverlay.classList.add('is-opened');
  scene.triggerUnwrap();

  window.setTimeout(() => {
    hudLayer.classList.remove('is-hidden');
  }, 950);
}

// 绑定拆封按钮
unwrapBtn.addEventListener('click', unwrapCard);

// 音频开关
audioToggleBtn.addEventListener('click', () => {
  audio.toggleMute();
  updateAudioButtonUI();
});

// 底部信笺展开/收起
dockCompactBtn.addEventListener('click', () => setLetterExpanded(true));
letterCloseBtn.addEventListener('click', () => setLetterExpanded(false));

// 画布轻点 vs 拖拽判断（避免旋转树时误放烟花）
let downX = 0;
let downY = 0;
let downTime = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;
  downX = e.clientX;
  downY = e.clientY;
  downTime = performance.now();
  if (isUnwrapped) {
    dismissHint();
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (!e.isPrimary || !isUnwrapped) return;
  const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
  const elapsed = performance.now() - downTime;

  if (dist < 10 && elapsed < 320) {
    const result = scene.handleTap(e.clientX, e.clientY);
    if (!result) return;
    if (result.type === 'star') {
      audio.playStarSwitchChime();
      showLightModePill(result.mode.name);
    } else if (result.type === 'firework') {
      audio.playFireworkChime();
    }
  }
});

// ================= 隐藏链接生成器 =================
function refreshGeneratedUrl() {
  const url = buildShareUrl({
    to: inputTo.value,
    msg: inputMsg.value,
    from: inputFrom.value
  });
  generatedUrlEl.value = url;
  return url;
}

function openEditor() {
  inputTo.value = cardData.to;
  inputMsg.value = cardData.msg;
  inputFrom.value = cardData.from;
  copyToastEl.textContent = '';
  refreshGeneratedUrl();
  editorBackdrop.classList.remove('is-hidden');
}

function closeEditor() {
  editorBackdrop.classList.add('is-hidden');
}

function initPresetChips() {
  PRESET_MESSAGES.forEach((preset) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-chip';
    btn.textContent = preset.label;
    btn.addEventListener('click', () => {
      inputMsg.value = preset.text;
      refreshGeneratedUrl();
    });
    presetChipsEl.appendChild(btn);
  });
}

async function copyTextSafe(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

inputTo.addEventListener('input', refreshGeneratedUrl);
inputMsg.addEventListener('input', refreshGeneratedUrl);
inputFrom.addEventListener('input', refreshGeneratedUrl);

previewCardBtn.addEventListener('click', () => {
  const parsed = parseCardParams(new URL(refreshGeneratedUrl()).search);
  renderCardText(parsed);
  closeEditor();
});

copyUrlBtn.addEventListener('click', async () => {
  const url = refreshGeneratedUrl();
  const ok = await copyTextSafe(url);
  if (ok) {
    copyToastEl.textContent = '✓ 已复制专属链接，快发给朋友吧！';
  } else {
    generatedUrlEl.focus();
    generatedUrlEl.select();
    copyToastEl.textContent = '请长按上方输入框手动全选复制链接';
  }
});

editorCloseBtn.addEventListener('click', closeEditor);
editorBackdrop.addEventListener('click', (e) => {
  if (e.target === editorBackdrop) closeEditor();
});

// 长按左上角圣诞标题 2 秒唤醒链接生成器
let holdTimer = null;
function startTitleHold(e) {
  if (e.button && e.button !== 0) return;
  cardTitleBtn.classList.add('is-holding');
  holdTimer = window.setTimeout(() => {
    cardTitleBtn.classList.remove('is-holding');
    openEditor();
  }, 2000);
}

function cancelTitleHold() {
  cardTitleBtn.classList.remove('is-holding');
  if (holdTimer) {
    clearTimeout(holdTimer);
    holdTimer = null;
  }
}

cardTitleBtn.addEventListener('pointerdown', startTitleHold);
cardTitleBtn.addEventListener('pointerup', cancelTitleHold);
cardTitleBtn.addEventListener('pointerleave', cancelTitleHold);
cardTitleBtn.addEventListener('pointercancel', cancelTitleHold);
cardTitleBtn.addEventListener('contextmenu', (e) => e.preventDefault());

// 初始化
initPresetChips();
renderCardText(cardData);
updateAudioButtonUI();

if (cardData.edit) {
  openEditor();
}
