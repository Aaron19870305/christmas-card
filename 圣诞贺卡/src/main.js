import { LuxuryTreeScene } from './scene.js';
import { CardAudioController } from './audio.js';
import { HandGestureController } from './gesture.js';
import {
  FONT_STYLES,
  PRESET_MESSAGES,
  parseCardParams,
  buildShareUrl,
  isLocalOnlyOrigin
} from './params.js';
import {
  savePhoto,
  loadPhotos,
  deletePhoto,
  clearAllPhotosFromDB,
  saveMusicFile,
  loadMusicFile,
  clearMusicFile
} from './storage.js';

const canvasHost = document.getElementById('canvas-container');
const coverOverlay = document.getElementById('cover-overlay');
const unwrapBtn = document.getElementById('unwrap-btn');
const coverHeading = document.getElementById('cover-heading');
const coverToName = document.getElementById('cover-to-name');

const titleContainer = document.getElementById('title-container');
const displayLine1 = document.getElementById('display-line1');
const displayLine2 = document.getElementById('display-line2');

const audioToggleBtn = document.getElementById('audio-toggle-btn');
const gestureToggleBtn = document.getElementById('gesture-toggle-btn');
const uiToggleBtn = document.getElementById('ui-toggle-btn');
const fsBtn = document.getElementById('fs-btn');

const webcamWrapper = document.getElementById('webcam-wrapper');
const webcamCanvas = document.getElementById('webcam-canvas');
const webcamVideo = document.getElementById('webcam-video');
const camStatus = document.getElementById('cam-status');
const camMsg = document.getElementById('cam-msg');
const camRetry = document.getElementById('cam-retry');
const camClose = document.getElementById('cam-close');
const studioGestureBtn = document.getElementById('studio-gesture-btn');

const hudLayer = document.getElementById('hud-layer');
const statusHint = document.getElementById('status-hint');
const focusBar = document.getElementById('focus-bar');
const focusPrevBtn = document.getElementById('focus-prev-btn');
const focusExitBtn = document.getElementById('focus-exit-btn');
const focusNextBtn = document.getElementById('focus-next-btn');

const letterCard = document.getElementById('letter-card');
const letterToName = document.getElementById('letter-to-name');
const letterBody = document.getElementById('letter-body');
const letterFrom = document.getElementById('letter-from');
const letterCloseBtn = document.getElementById('letter-close-btn');

const greetingPill = document.getElementById('greeting-pill');
const pillTo = document.getElementById('pill-to');
const pillPreview = document.getElementById('pill-preview');

const btnModeTree = document.getElementById('btn-mode-tree');
const btnModeScatter = document.getElementById('btn-mode-scatter');
const btnGrabPhoto = document.getElementById('btn-grab-photo');
const btnToggleLetter = document.getElementById('btn-toggle-letter');
const btnOpenStudio = document.getElementById('btn-open-studio');

// 定制工坊 DOM
const studioDrawer = document.getElementById('studio-drawer');
const studioCloseBtn = document.getElementById('studio-close-btn');
const localOriginAlert = document.getElementById('local-origin-alert');

const inputTo = document.getElementById('input-to');
const inputMsg = document.getElementById('input-msg');
const inputFrom = document.getElementById('input-from');
const presetChipsEl = document.getElementById('preset-chips');
const inputLine1 = document.getElementById('input-line1');
const inputLine2 = document.getElementById('input-line2');
const selectFont = document.getElementById('select-font');
const inputColor = document.getElementById('input-color');
const sliderFontSize = document.getElementById('slider-fontsize');
const valFontSize = document.getElementById('val-fontsize');
const generatedUrlEl = document.getElementById('generated-url');
const copyUrlBtn = document.getElementById('copy-url-btn');
const copyToastEl = document.getElementById('copy-toast');

const filePhotoInput = document.getElementById('file-photo-input');
const openPhotoManagerBtn = document.getElementById('open-photo-manager-btn');
const musicPlayBtn = document.getElementById('music-play-btn');
const musicReplayBtn = document.getElementById('music-replay-btn');
const musicSynthBtn = document.getElementById('music-synth-btn');
const fileMusicInput = document.getElementById('file-music-input');
const sliderVolume = document.getElementById('slider-volume');
const valVolume = document.getElementById('val-volume');

const sliderTreeCount = document.getElementById('slider-tree-count');
const sliderDustCount = document.getElementById('slider-dust-count');
const sliderSnowCount = document.getElementById('slider-snow-count');
const sliderSnowSize = document.getElementById('slider-snow-size');
const sliderSnowSpeed = document.getElementById('slider-snow-speed');
const sliderRotSpeed = document.getElementById('slider-rot-speed');
const valTreeCount = document.getElementById('val-tree-count');
const valDustCount = document.getElementById('val-dust-count');
const valSnowCount = document.getElementById('val-snow-count');
const valSnowSize = document.getElementById('val-snow-size');
const valSnowSpeed = document.getElementById('val-snow-speed');
const valRotSpeed = document.getElementById('val-rot-speed');
const applySceneBtn = document.getElementById('apply-scene-btn');
const dirResetBtn = document.getElementById('dir-reset-btn');

// 照片管理弹窗
const photoManager = document.getElementById('photo-manager');
const photoGrid = document.getElementById('photo-grid');
const closePhotoManagerBtn = document.getElementById('close-photo-manager');
const donePhotoManagerBtn = document.getElementById('done-photo-manager');
const clearPhotosBtn = document.getElementById('clear-photos-btn');

let cardData = parseCardParams();
let isUnwrapped = false;
let isUiHidden = false;

let gesture = null;
const audio = new CardAudioController();
const scene = new LuxuryTreeScene(canvasHost, {
  onModeChange: (mode) => {
    syncModeUI(mode);
    if (gesture) gesture.setCurrentSceneMode(mode);
  },
  onPhotoFocus: () => audio.playChime('focus'),
  onStarTap: () => audio.playChime('star')
});

gesture = new HandGestureController(
  {
    videoEl: webcamVideo,
    canvasEl: webcamCanvas,
    statusDotEl: camStatus,
    msgEl: camMsg,
    retryBtnEl: camRetry
  },
  {
    onActiveChange: (active) => {
      webcamWrapper.hidden = !active;
      gestureToggleBtn.classList.toggle('is-active', active);
      studioGestureBtn.textContent = active ? '👋 关闭摄像头手势识别' : '👋 开启摄像头手势识别';
    },
    onGestureMode: (mode) => {
      if (mode === 'FOCUS') {
        scene.triggerPhotoGrab();
        audio.playChime('focus');
      } else {
        scene.setMode(mode);
        audio.playChime('star');
      }
    },
    onHandUpdate: (hand) => {
      scene.setHandInput(hand);
    }
  }
);

function syncModeUI(mode) {
  btnModeTree.classList.toggle('is-active', mode === 'TREE');
  btnModeScatter.classList.toggle('is-active', mode === 'SCATTER');
  btnGrabPhoto.classList.toggle('is-active', mode === 'FOCUS');
  focusBar.hidden = mode !== 'FOCUS';

  if (mode === 'TREE') {
    statusHint.textContent = '聚合 · 圣诞树（拖动旋转 · 双指缩放 · 轻点相框/金星）';
  } else if (mode === 'SCATTER') {
    statusHint.textContent = '散开 · 星云（拖动漫游 · 轻点相框聚焦回忆）';
  } else {
    statusHint.textContent = '聚焦 · 记忆相框（轻点空白处返回圣诞树）';
  }
}

function updateAudioUI() {
  const playing = audio.isPlaying && !audio.isMuted;
  audioToggleBtn.classList.toggle('is-playing', playing);
  audioToggleBtn.classList.toggle('is-muted', !playing);
}

function applyCardDataToDOM(data) {
  cardData = { ...cardData, ...data };

  coverToName.textContent = cardData.to;
  coverHeading.textContent = `${cardData.line1} ${cardData.line2}`.trim();
  pillTo.textContent = `To ${cardData.to}`;
  pillPreview.textContent = cardData.msg.replace(/\s+/g, ' ');
  letterToName.textContent = cardData.to;
  letterBody.textContent = cardData.msg;
  letterFrom.textContent = `—— ${cardData.from}`;

  const style = FONT_STYLES[cardData.fontKey] || FONT_STYLES.style1;
  displayLine1.textContent = cardData.line1;
  displayLine2.textContent = cardData.line2;
  titleContainer.style.fontFamily = style.font;
  const basePx = window.innerWidth < 768 ? 22 : 32;
  const px = Math.round((basePx * Number(cardData.size || 100)) / 100);
  [displayLine1, displayLine2].forEach((el) => {
    el.style.fontSize = `${px}px`;
    el.style.letterSpacing = style.spacing;
    el.style.textShadow = style.shadow;
    el.style.color = cardData.color;
  });
}

function setLetterOpen(open) {
  letterCard.hidden = !open;
  btnToggleLetter.classList.toggle('is-active', open);
}

function unwrapCard() {
  if (isUnwrapped) return;
  isUnwrapped = true;

  audio.unlockAndStart();
  audio.playUnwrapChime();
  updateAudioUI();

  coverOverlay.classList.add('is-opened');
  titleContainer.classList.remove('is-hidden');
  gestureToggleBtn.classList.remove('is-hidden');
  uiToggleBtn.classList.remove('is-hidden');
  if (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) {
    fsBtn.classList.remove('is-hidden');
  }

  scene.unwrapToTree();

  window.setTimeout(() => {
    hudLayer.classList.remove('is-hidden');
  }, 550);
}

function toggleStudio(open) {
  const willOpen = typeof open === 'boolean' ? open : studioDrawer.classList.contains('is-closed');
  studioDrawer.classList.toggle('is-closed', !willOpen);
  btnOpenStudio.classList.toggle('is-active', willOpen);
  if (willOpen) {
    syncEditorInputs();
    refreshShareUrl();
  }
}

function syncEditorInputs() {
  inputTo.value = cardData.to;
  inputMsg.value = cardData.msg;
  inputFrom.value = cardData.from;
  inputLine1.value = cardData.line1;
  inputLine2.value = cardData.line2;
  selectFont.value = cardData.fontKey;
  inputColor.value = cardData.color;
  sliderFontSize.value = String(cardData.size);
  valFontSize.textContent = `${cardData.size}%`;
  localOriginAlert.hidden = !isLocalOnlyOrigin();
}

function refreshShareUrl() {
  const url = buildShareUrl(cardData);
  generatedUrlEl.value = url;
  return url;
}

function onCardInputChange() {
  applyCardDataToDOM({
    to: inputTo.value.trim() || '亲爱的朋友',
    msg: inputMsg.value.trim() || 'Merry Christmas!',
    from: inputFrom.value.trim() || '你的朋友',
    line1: inputLine1.value.trim() || 'Merry',
    line2: inputLine2.value.trim() || 'Christmas',
    fontKey: selectFont.value,
    color: inputColor.value,
    size: Number(sliderFontSize.value)
  });
  valFontSize.textContent = `${sliderFontSize.value}%`;
  refreshShareUrl();
}

async function copyTextSafe(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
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
  } catch (_) {}
  document.body.removeChild(ta);
  return ok;
}

function initStudioOptions() {
  Object.entries(FONT_STYLES).forEach(([key, cfg]) => {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = cfg.label;
    selectFont.appendChild(opt);
  });

  PRESET_MESSAGES.forEach((preset) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-chip';
    btn.textContent = preset.label;
    btn.addEventListener('click', () => {
      inputMsg.value = preset.text;
      onCardInputChange();
    });
    presetChipsEl.appendChild(btn);
  });

  // Sync initial slider values from scene config
  sliderTreeCount.value = String(scene.config.treeCount);
  valTreeCount.textContent = String(scene.config.treeCount);
  sliderDustCount.value = String(scene.config.dustCount);
  valDustCount.textContent = String(scene.config.dustCount);
  sliderSnowCount.value = String(scene.config.snowCount);
  valSnowCount.textContent = String(scene.config.snowCount);
  sliderSnowSize.value = String(scene.config.snowSizeBase);
  valSnowSize.textContent = String(scene.config.snowSizeBase);
  sliderSnowSpeed.value = String(scene.config.snowSpeed);
  valSnowSpeed.textContent = String(scene.config.snowSpeed);
  sliderRotSpeed.value = String(scene.config.rotationSpeed);
  valRotSpeed.textContent = String(scene.config.rotationSpeed);
}

async function openPhotoManager() {
  photoManager.hidden = false;
  photoGrid.innerHTML = '';
  const list = await loadPhotos();
  if (!list.length) {
    const empty = document.createElement('p');
    empty.style.color = '#99a';
    empty.style.fontSize = '0.84rem';
    empty.textContent = '当前使用内置节日相框；上传你与朋友的合照后可在此管理。';
    photoGrid.appendChild(empty);
    return;
  }

  list.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'photo-item';
    const img = document.createElement('img');
    img.className = 'photo-thumb';
    img.src = item.data;
    img.alt = '已上传照片';

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'delete-x';
    del.textContent = '✕';
    del.addEventListener('click', async () => {
      await deletePhoto(item.id);
      scene.removePhotoById(item.id);
      card.remove();
      if (!photoGrid.children.length) openPhotoManager();
    });

    card.appendChild(img);
    card.appendChild(del);
    photoGrid.appendChild(card);
  });
}

function initTitleDragAndHold() {
  let dragging = false;
  let moved = false;
  let ox = 0;
  let oy = 0;
  let startX = 0;
  let startY = 0;
  let holdTimer = null;

  const clearHold = () => {
    titleContainer.classList.remove('is-holding');
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  };

  titleContainer.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    const rect = titleContainer.getBoundingClientRect();
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    ox = e.clientX - rect.left;
    oy = e.clientY - rect.top;

    titleContainer.classList.add('is-holding');
    holdTimer = window.setTimeout(() => {
      clearHold();
      dragging = false;
      toggleStudio(true);
    }, 2000);
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
      moved = true;
      clearHold();
    }
    if (moved && !scene.isMobile) {
      titleContainer.style.transform = 'none';
      const x = Math.max(10, Math.min(window.innerWidth - 120, e.clientX - ox));
      const y = Math.max(10, Math.min(window.innerHeight - 100, e.clientY - oy));
      titleContainer.style.left = `${Math.round(x)}px`;
      titleContainer.style.top = `${Math.round(y)}px`;
    }
  });

  ['pointerup', 'pointercancel'].forEach((evt) => {
    window.addEventListener(evt, () => {
      dragging = false;
      clearHold();
    });
  });

  titleContainer.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ================= 事件绑定 =================
unwrapBtn.addEventListener('click', unwrapCard);

audioToggleBtn.addEventListener('click', () => {
  audio.togglePlayPause();
  updateAudioUI();
});

gestureToggleBtn.addEventListener('click', () => gesture.toggle());
studioGestureBtn.addEventListener('click', () => gesture.toggle());
camClose.addEventListener('click', () => gesture.stop());

uiToggleBtn.addEventListener('click', () => {
  isUiHidden = !isUiHidden;
  hudLayer.classList.toggle('is-hidden', isUiHidden);
  titleContainer.classList.toggle('is-hidden', isUiHidden);
  uiToggleBtn.textContent = isUiHidden ? '👁‍🗨' : '👁';
});

fsBtn.addEventListener('click', () => {
  const el = document.documentElement;
  const active = document.fullscreenElement || document.webkitFullscreenElement;
  if (!active) {
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) Promise.resolve(req.call(el)).catch(() => {});
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) exit.call(document);
  }
});

btnModeTree.addEventListener('click', () => scene.setMode('TREE'));
btnModeScatter.addEventListener('click', () => scene.setMode('SCATTER'));
btnGrabPhoto.addEventListener('click', () => {
  scene.triggerPhotoGrab();
  audio.playChime('focus');
});

focusPrevBtn.addEventListener('click', () => {
  scene.cycleFocusedPhoto(-1);
  audio.playChime('focus');
});
focusNextBtn.addEventListener('click', () => {
  scene.cycleFocusedPhoto(1);
  audio.playChime('focus');
});
focusExitBtn.addEventListener('click', () => scene.exitFocus());

greetingPill.addEventListener('click', () => setLetterOpen(letterCard.hidden));
btnToggleLetter.addEventListener('click', () => setLetterOpen(letterCard.hidden));
letterCloseBtn.addEventListener('click', () => setLetterOpen(false));

btnOpenStudio.addEventListener('click', () => toggleStudio());
studioCloseBtn.addEventListener('click', () => toggleStudio(false));

// Studio Tabs
document.querySelectorAll('.studio-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    document.querySelectorAll('.studio-tab').forEach((t) => t.classList.toggle('is-active', t === tab));
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('is-active', p.dataset.panel === target);
    });
  });
});

[inputTo, inputMsg, inputFrom, inputLine1, inputLine2, selectFont, inputColor, sliderFontSize].forEach(
  (el) => {
    el.addEventListener('input', onCardInputChange);
    el.addEventListener('change', onCardInputChange);
  }
);

copyUrlBtn.addEventListener('click', async () => {
  const url = refreshShareUrl();
  const ok = await copyTextSafe(url);
  copyToastEl.textContent = ok
    ? '✓ 已复制专属链接，快发给朋友吧！'
    : '请点击上方输入框全选手动复制链接';
});

// 照片上传与管理
filePhotoInput.addEventListener('change', (e) => {
  const files = Array.from(e.target.files || []);
  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result;
      const id = await savePhoto(dataUrl);
      scene.addPhotoFromDataUrl(dataUrl, id, false);
    };
    reader.readAsDataURL(file);
  });
  filePhotoInput.value = '';
});

openPhotoManagerBtn.addEventListener('click', openPhotoManager);
closePhotoManagerBtn.addEventListener('click', () => { photoManager.hidden = true; });
donePhotoManagerBtn.addEventListener('click', () => { photoManager.hidden = true; });
clearPhotosBtn.addEventListener('click', async () => {
  await clearAllPhotosFromDB();
  scene.resetToDefaultPhotos();
  openPhotoManager();
});

// 音乐控制
musicPlayBtn.addEventListener('click', () => {
  audio.togglePlayPause();
  updateAudioUI();
});
musicReplayBtn.addEventListener('click', () => {
  audio.replay();
  updateAudioUI();
});
musicSynthBtn.addEventListener('click', async () => {
  await clearMusicFile();
  audio.useSynthTrack();
  updateAudioUI();
});
fileMusicInput.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  await saveMusicFile(file);
  audio.setCustomTrack(file, true);
  updateAudioUI();
  fileMusicInput.value = '';
});
sliderVolume.addEventListener('input', () => {
  valVolume.textContent = `${sliderVolume.value}%`;
  audio.setVolume(sliderVolume.value);
});

// 粒子滑块实时反馈
[
  [sliderTreeCount, valTreeCount],
  [sliderDustCount, valDustCount],
  [sliderSnowCount, valSnowCount],
  [sliderSnowSize, valSnowSize]
].forEach(([slider, out]) => {
  slider.addEventListener('input', () => { out.textContent = slider.value; });
});

sliderSnowSpeed.addEventListener('input', () => {
  valSnowSpeed.textContent = sliderSnowSpeed.value;
  scene.applyParticleCounts({ snowSpeed: Number(sliderSnowSpeed.value) });
});

sliderRotSpeed.addEventListener('input', () => {
  valRotSpeed.textContent = sliderRotSpeed.value;
  scene.applyParticleCounts({ rotationSpeed: Number(sliderRotSpeed.value) });
});

applySceneBtn.addEventListener('click', () => {
  scene.applyParticleCounts({
    treeCount: Number(sliderTreeCount.value),
    dustCount: Number(sliderDustCount.value),
    snowCount: Number(sliderSnowCount.value),
    snowSize: Number(sliderSnowSize.value),
    snowSpeed: Number(sliderSnowSpeed.value),
    rotationSpeed: Number(sliderRotSpeed.value)
  });
});

// 方向盘按钮
document.querySelectorAll('.dir-btn[data-dir]').forEach((btn) => {
  const dir = btn.dataset.dir;
  const start = (e) => {
    e.preventDefault();
    if (dir === 'up') scene.setManualRotate(-1, 0);
    else if (dir === 'down') scene.setManualRotate(1, 0);
    else if (dir === 'left') scene.setManualRotate(0, -1);
    else if (dir === 'right') scene.setManualRotate(0, 1);
  };
  const stop = () => scene.setManualRotate(0, 0);
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((evt) => btn.addEventListener(evt, stop));
});
dirResetBtn.addEventListener('click', () => scene.resetCameraAndRotation());

// 桌面快捷键（兼容 v17.6 习惯）
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space') {
    e.preventDefault();
    if (!isUnwrapped) unwrapCard();
    else scene.setMode('TREE');
  } else if (k === 'z' && isUnwrapped) {
    scene.setMode('SCATTER');
  } else if (k === 'x' && isUnwrapped) {
    scene.triggerPhotoGrab();
    audio.playChime('focus');
  } else if (k === 'h' && isUnwrapped) {
    uiToggleBtn.click();
  } else if (e.key === 'Escape') {
    if (!photoManager.hidden) photoManager.hidden = true;
    else if (!studioDrawer.classList.contains('is-closed')) toggleStudio(false);
    else if (scene.state.mode === 'FOCUS') scene.exitFocus();
  } else if (e.code === 'ArrowUp') scene.setManualRotate(-1, 0);
  else if (e.code === 'ArrowDown') scene.setManualRotate(1, 0);
  else if (e.code === 'ArrowLeft') scene.setManualRotate(0, -1);
  else if (e.code === 'ArrowRight') scene.setManualRotate(0, 1);
});

window.addEventListener('keyup', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    scene.setManualRotate(0, 0);
  }
});

// ================= 启动初始化 =================
async function boot() {
  initStudioOptions();
  initTitleDragAndHold();
  applyCardDataToDOM(cardData);
  syncModeUI('TREE');
  updateAudioUI();

  try {
    const savedPhotos = await loadPhotos();
    if (savedPhotos.length > 0) {
      savedPhotos.forEach((p) => scene.addPhotoFromDataUrl(p.data, p.id, false));
    }
    const savedMusic = await loadMusicFile();
    if (savedMusic) {
      audio.setCustomTrack(savedMusic, false);
    }
  } catch (err) {
    console.warn('IndexedDB restore skipped:', err);
  }

  if (cardData.edit) {
    toggleStudio(true);
  }
}

boot();
