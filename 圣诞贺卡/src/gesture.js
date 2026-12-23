const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

export class HandGestureController {
  constructor(elements, callbacks = {}) {
    this.videoEl = elements.videoEl;
    this.canvasEl = elements.canvasEl;
    this.statusDotEl = elements.statusDotEl;
    this.msgEl = elements.msgEl;
    this.retryBtnEl = elements.retryBtnEl;
    this.callbacks = callbacks;

    this.enabled = false;
    this.camState = 'idle'; // idle | requesting | live | denied | busy | no-device | ended | error | model-loading
    this.stream = null;
    this.handLandmarker = null;
    this.starting = false;

    this.isMobile =
      (window.matchMedia &&
        (window.matchMedia('(max-width: 760px)').matches ||
          window.matchMedia('(hover: none) and (pointer: coarse)').matches)) ||
      /Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(navigator.userAgent);

    this._rafId = null;
    this._lastVideoTime = -1;
    this._lastDetectMs = 0;

    // Debounce gesture switching
    this._candidateGesture = null;
    this._candidateFrames = 0;
    this._activeGesture = null;
    this._lastMode = 'TREE';

    this.handPos = { detected: false, x: 0, y: 0, gesture: null };

    if (this.retryBtnEl) {
      this.retryBtnEl.addEventListener('click', () => this.start());
    }
    window.addEventListener('pagehide', () => this.stop());
  }

  setCurrentSceneMode(mode) {
    this._lastMode = mode;
  }

  async toggle() {
    if (this.enabled) {
      this.stop();
      return false;
    }
    await this.start();
    return this.enabled;
  }

  async start() {
    if (this.starting) return false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this._setState('no-device', '当前浏览器不支持或需 HTTPS 环境');
      return false;
    }

    this.enabled = true;
    this.starting = true;
    if (this.callbacks.onActiveChange) this.callbacks.onActiveChange(true);

    try {
      this._stopStreamOnly();
      this._setState('requesting', '请允许访问摄像头…');

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 }
        },
        audio: false
      });

      if (!this.enabled) {
        stream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
        return false;
      }

      this.stream = stream;
      this.videoEl.srcObject = stream;
      await this.videoEl.play().catch(() => {});

      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener('ended', () => {
          if (this.enabled) this._setState('ended', '摄像头连接已断开');
        });
      }

      if (!this.handLandmarker) {
        this._setState('model-loading', '正在加载本地手势模型…');
        await this._initLandmarker();
      }

      if (!this.enabled) return false;
      this._setState('live', '张开手掌=散开 · 握拳=聚合');
      this._startLoop();
      return true;
    } catch (err) {
      const name = (err && err.name) || '';
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
        this._setState('denied', '摄像头权限被拒绝，请在浏览器设置允许后重试');
      } else if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
        this._setState('busy', '摄像头正被其他标签页占用');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
        this._setState('no-device', '未检测到可用摄像头');
      } else {
        this._setState('error', name || '启动失败，请点击重试');
      }
      return false;
    } finally {
      this.starting = false;
    }
  }

  stop() {
    this.enabled = false;
    this.starting = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._stopStreamOnly();
    this.handPos = { detected: false, x: 0, y: 0, gesture: null };
    this._candidateGesture = null;
    this._candidateFrames = 0;
    this._activeGesture = null;
    if (this.callbacks.onHandUpdate) {
      this.callbacks.onHandUpdate(this.handPos);
    }
    this._setState('idle', '手势已关闭');
    if (this.callbacks.onActiveChange) this.callbacks.onActiveChange(false);
  }

  _stopStreamOnly() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
  }

  async _initLandmarker() {
    const mp = await import('../vendor/mediapipe/vision_bundle.mjs');
    const resolver = await mp.FilesetResolver.forVisionTasks('./vendor/mediapipe/wasm');
    const makeOpts = (delegate) => ({
      baseOptions: {
        modelAssetPath: './vendor/mediapipe/hand_landmarker.task',
        delegate
      },
      runningMode: 'VIDEO',
      numHands: 1
    });

    try {
      this.handLandmarker = await mp.HandLandmarker.createFromOptions(resolver, makeOpts('GPU'));
    } catch (_) {
      this.handLandmarker = await mp.HandLandmarker.createFromOptions(resolver, makeOpts('CPU'));
    }
  }

  _setState(state, message) {
    this.camState = state;
    if (this.statusDotEl) {
      this.statusDotEl.className = 'cam-status';
      if (state === 'live') this.statusDotEl.classList.add('is-live');
      else if (state === 'requesting' || state === 'model-loading') {
        this.statusDotEl.classList.add('is-loading');
      } else if (state !== 'idle') {
        this.statusDotEl.classList.add('is-error');
      }
    }
    if (this.msgEl && message) {
      this.msgEl.textContent = message;
    }
    if (this.retryBtnEl) {
      this.retryBtnEl.hidden =
        state === 'live' || state === 'requesting' || state === 'model-loading' || state === 'idle';
    }
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(state, message);
    }
  }

  _startLoop() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    const ctx = this.canvasEl.getContext('2d', { willReadFrequently: true });

    const tick = () => {
      if (!this.enabled) return;
      this._rafId = requestAnimationFrame(tick);

      if (this.videoEl.readyState >= 2) {
        const w = this.canvasEl.width;
        const h = this.canvasEl.height;
        ctx.save();
        // Mirror horizontally so left/right feels natural like a mirror
        ctx.scale(-1, 1);
        ctx.drawImage(this.videoEl, -w, 0, w, h);
        ctx.restore();
      }

      if (
        this.handLandmarker &&
        this.videoEl.readyState >= 2 &&
        this.videoEl.currentTime !== this._lastVideoTime
      ) {
        const now = performance.now();
        const interval = this.isMobile ? 65 : 36;
        if (now - this._lastDetectMs >= interval) {
          this._lastDetectMs = now;
          this._lastVideoTime = this.videoEl.currentTime;
          try {
            const res = this.handLandmarker.detectForVideo(this.videoEl, now);
            this._processResult(res, ctx);
          } catch (err) {
            console.warn('Hand detection frame error:', err);
          }
        }
      }
    };

    tick();
  }

  _drawLandmarks(ctx, lm) {
    const w = this.canvasEl.width;
    const h = this.canvasEl.height;

    ctx.save();
    ctx.strokeStyle = 'rgba(252, 238, 167, 0.72)';
    ctx.lineWidth = 1.6;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
      ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffd966';
    for (let i = 0; i < lm.length; i++) {
      ctx.beginPath();
      ctx.arc((1 - lm[i].x) * w, lm[i].y * h, i === 4 || i === 8 ? 3.5 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _processResult(res, ctx) {
    if (!res.landmarks || res.landmarks.length === 0) {
      this.handPos = { detected: false, x: 0, y: 0, gesture: null };
      this._candidateGesture = null;
      this._candidateFrames = 0;
      if (this.statusDotEl) this.statusDotEl.classList.remove('is-hand');
      if (this.msgEl && this.camState === 'live') {
        this.msgEl.textContent = '请伸出单手 · 张开=散开 / 握拳=聚合';
      }
      if (this.callbacks.onHandUpdate) this.callbacks.onHandUpdate(this.handPos);
      return;
    }

    const lm = res.landmarks[0];
    this._drawLandmarks(ctx, lm);
    if (this.statusDotEl) this.statusDotEl.classList.add('is-hand');

    const palmSize = Math.max(0.05, Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y));
    const avgFingerDist =
      (Math.hypot(lm[8].x - lm[0].x, lm[8].y - lm[0].y) +
        Math.hypot(lm[12].x - lm[0].x, lm[12].y - lm[0].y) +
        Math.hypot(lm[16].x - lm[0].x, lm[16].y - lm[0].y) +
        Math.hypot(lm[20].x - lm[0].x, lm[20].y - lm[0].y)) /
      4;

    const openRatio = avgFingerDist / palmSize;
    const pinchRatio = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / palmSize;

    // Determine raw gesture
    let rawGesture = null;
    if (this._lastMode === 'FOCUS') {
      if (pinchRatio > 0.62 && openRatio > 1.6) {
        rawGesture = 'SCATTER';
      } else if (openRatio < 1.18) {
        rawGesture = 'TREE';
      }
    } else {
      if (pinchRatio < 0.34 && openRatio > 1.25) {
        rawGesture = 'FOCUS';
      } else if (openRatio > 1.72) {
        rawGesture = 'SCATTER';
      } else if (openRatio < 1.2) {
        rawGesture = 'TREE';
      }
    }

    // Stabilize over 3 consecutive frames
    if (rawGesture && rawGesture === this._candidateGesture) {
      this._candidateFrames++;
    } else {
      this._candidateGesture = rawGesture;
      this._candidateFrames = rawGesture ? 1 : 0;
    }

    if (rawGesture && this._candidateFrames >= 3 && rawGesture !== this._lastMode) {
      this._activeGesture = rawGesture;
      this._lastMode = rawGesture;
      if (this.callbacks.onGestureMode) {
        this.callbacks.onGestureMode(rawGesture);
      }
    }

    const labelMap = {
      TREE: '✊ 握拳 → 聚合圣诞树',
      SCATTER: '🖐 张开手掌 → 散开星云',
      FOCUS: '🤏 捏合 → 抓取回忆'
    };
    const showGesture = rawGesture || this._activeGesture;
    if (this.msgEl && this.camState === 'live') {
      this.msgEl.textContent = showGesture
        ? labelMap[showGesture]
        : '识别中 · 张开=散开 / 握拳=聚合 / 捏合=抓图';
    }

    // Mirrored palm center (-1 .. 1) for gentle nebula steering in SCATTER mode
    this.handPos = {
      detected: true,
      x: (0.5 - lm[9].x) * 2,
      y: (lm[9].y - 0.5) * 2,
      gesture: showGesture
    };
    if (this.callbacks.onHandUpdate) {
      this.callbacks.onHandUpdate(this.handPos);
    }
  }
}
