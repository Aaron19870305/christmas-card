export const FONT_STYLES = {
  style1: {
    label: '古典衬线',
    font: '"Didot", "Bodoni MT", "Times New Roman", "Songti SC", "STSong", Georgia, serif',
    spacing: '0.06em',
    shadow: '0 0 24px rgba(252, 238, 167, 0.45)'
  },
  style2: {
    label: '书法韵味',
    font: '"STKaiti", "Kaiti SC", "KaiTi", "BiauKai", "Songti SC", serif',
    spacing: '0.1em',
    shadow: '2px 2px 12px rgba(212, 175, 55, 0.55)'
  },
  style3: {
    label: '优雅手写',
    font: '"Snell Roundhand", "Apple Chancery", "Brush Script MT", "PingFang SC", cursive',
    spacing: '0.03em',
    shadow: '0 0 18px rgba(255, 224, 178, 0.55)'
  },
  style4: {
    label: '现代极简',
    font: '"Optima", "Segoe UI", "PingFang SC", "Helvetica Neue", sans-serif',
    spacing: '0.14em',
    shadow: '0 0 16px rgba(255, 255, 255, 0.35)'
  },
  style5: {
    label: '复古重磅',
    font: '"Georgia", "Impact", "PingFang SC", serif',
    spacing: '0.04em',
    shadow: '0 4px 18px rgba(0, 0, 0, 0.85)'
  }
};

export const DEFAULT_CARD = {
  to: '亲爱的朋友',
  msg: '愿这棵在冬夜星尘中为你点亮的圣诞树，替我带去温暖与好运。\n新的一年，平安喜乐，万事胜意，所愿皆成真！',
  from: '你的朋友',
  line1: 'Merry',
  line2: 'Christmas',
  fontKey: 'style1',
  color: '#fceea7',
  size: 100,
  edit: false
};

export const PRESET_MESSAGES = [
  {
    label: '挚友温暖',
    text: '愿这棵在冬夜星尘中为你点亮的圣诞树，替我带去温暖与好运。\n新的一年，平安喜乐，万事胜意，所愿皆成真！'
  },
  {
    label: '浪漫星夜',
    text: '每一颗跃动的金色粒子，都是我想寄给你的冬日星光。\n愿你一直被温柔偏爱，眼中有光，岁岁常安暖。'
  },
  {
    label: '暴富好运',
    text: '叮咚！圣诞老人把好运、暴富和不加班都挂进这棵树里啦。\n记得点点照片回忆，祝你来年开心顺遂，天天好心情！'
  },
  {
    label: '远方惦念',
    text: '哪怕隔着忙碌的日常，圣诞钟声响起时还是想第一时间祝你快乐。\n照顾好自己，愿这个冬天有雪花、有热茶，也有好消息。'
  }
];

function sanitizeText(val, fallback, maxLen) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function sanitizeColor(val, fallback) {
  if (typeof val !== 'string') return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback;
}

export function parseCardParams(search = window.location.search) {
  const sp = new URLSearchParams(search);
  const sizeRaw = Number(sp.get('size'));
  return {
    to: sanitizeText(sp.get('to'), DEFAULT_CARD.to, 28),
    msg: sanitizeText(sp.get('msg'), DEFAULT_CARD.msg, 280),
    from: sanitizeText(sp.get('from'), DEFAULT_CARD.from, 28),
    line1: sanitizeText(sp.get('t1'), DEFAULT_CARD.line1, 24),
    line2: sanitizeText(sp.get('t2'), DEFAULT_CARD.line2, 24),
    fontKey: FONT_STYLES[sp.get('font')] ? sp.get('font') : DEFAULT_CARD.fontKey,
    color: sanitizeColor(sp.get('col'), DEFAULT_CARD.color),
    size: Number.isFinite(sizeRaw) && sizeRaw >= 60 && sizeRaw <= 180 ? sizeRaw : DEFAULT_CARD.size,
    edit: sp.get('edit') === '1' || sp.get('edit') === 'true'
  };
}

export function buildShareUrl(data) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';

  const setIfNonDefault = (key, val, defVal, maxLen) => {
    const clean = sanitizeText(val, '', maxLen);
    if (clean && clean !== defVal) {
      url.searchParams.set(key, clean);
    } else if (clean && (key === 'to' || key === 'msg' || key === 'from')) {
      url.searchParams.set(key, clean);
    }
  };

  setIfNonDefault('to', data.to, DEFAULT_CARD.to, 28);
  setIfNonDefault('msg', data.msg, DEFAULT_CARD.msg, 280);
  setIfNonDefault('from', data.from, DEFAULT_CARD.from, 28);

  const l1 = sanitizeText(data.line1, DEFAULT_CARD.line1, 24);
  const l2 = sanitizeText(data.line2, DEFAULT_CARD.line2, 24);
  if (l1 !== DEFAULT_CARD.line1) url.searchParams.set('t1', l1);
  if (l2 !== DEFAULT_CARD.line2) url.searchParams.set('t2', l2);
  if (data.fontKey && data.fontKey !== DEFAULT_CARD.fontKey) url.searchParams.set('font', data.fontKey);
  if (data.color && data.color.toLowerCase() !== DEFAULT_CARD.color.toLowerCase()) {
    url.searchParams.set('col', data.color);
  }
  if (data.size && Number(data.size) !== DEFAULT_CARD.size) {
    url.searchParams.set('size', String(data.size));
  }

  return url.toString();
}

export function isLocalOnlyOrigin() {
  const host = window.location.hostname;
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return true;
  return false;
}
