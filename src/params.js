export const DEFAULT_CARD = {
  to: '亲爱的朋友',
  msg: '愿这棵冬夜里的粒子圣诞树，替我带去温暖与星光。\n新的一年，平安喜乐，万事胜意，我们常常见面！',
  from: '你的朋友'
};

export const PRESET_MESSAGES = [
  {
    label: '挚友温暖',
    text: '愿这棵冬夜里的粒子圣诞树，替我带去温暖与星光。\n新的一年，平安喜乐，万事胜意，我们常常见面！'
  },
  {
    label: '浪漫星夜',
    text: '圣诞树上的每一粒星光，都是我想送你的冬日祝福。\n愿你被温柔偏爱，所念皆所愿，岁岁常安暖。'
  },
  {
    label: '暴富好运',
    text: '叮咚！圣诞老人把好运和快乐都打包塞进这棵树里啦。\n祝你明年暴富暴美不加班，天天开心，万事顺遂！'
  },
  {
    label: '远方惦念',
    text: '哪怕隔着山海与忙碌的日常，圣诞的钟声一响，还是想第一时间祝你快乐。\n照顾好自己，祝你拥有一个闪闪发光的冬天。'
  }
];

function sanitizeText(value, fallback, maxLen) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function parseCardParams(search = window.location.search) {
  const sp = new URLSearchParams(search);
  const to = sanitizeText(sp.get('to'), DEFAULT_CARD.to, 28);
  const msg = sanitizeText(sp.get('msg'), DEFAULT_CARD.msg, 260);
  const from = sanitizeText(sp.get('from'), DEFAULT_CARD.from, 28);
  const edit = sp.get('edit') === '1' || sp.get('edit') === 'true';
  return { to, msg, from, edit };
}

export function buildShareUrl({ to, msg, from }) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';

  const cleanTo = sanitizeText(to, '', 28);
  const cleanMsg = sanitizeText(msg, '', 260);
  const cleanFrom = sanitizeText(from, '', 28);

  if (cleanTo) url.searchParams.set('to', cleanTo);
  if (cleanMsg) url.searchParams.set('msg', cleanMsg);
  if (cleanFrom) url.searchParams.set('from', cleanFrom);

  return url.toString();
}
