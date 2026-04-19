const STYLE_MODES = Object.freeze([
  'auto',
  'incident_status',
  'feature_promo',
  'general_update',
  'community_engagement',
]);

const STYLE_MODE_OPTIONS = Object.freeze([
  { value: 'auto', label: 'auto (เลือกจาก brief อัตโนมัติ)' },
  { value: 'incident_status', label: 'incident/status (แจ้งปัญหา/สถานะ)' },
  { value: 'feature_promo', label: 'feature/promo (ฟีเจอร์/โปรโมชัน)' },
  { value: 'general_update', label: 'general update (ประกาศทั่วไป)' },
  { value: 'community_engagement', label: 'community (ชุมชน/ขอบคุณ)' },
]);

const STYLE_MODE_LABELS = Object.freeze({
  auto: 'auto',
  incident_status: 'incident/status',
  feature_promo: 'feature/promo',
  general_update: 'general update',
  community_engagement: 'community',
});

const STYLE_BUDGET_MODES = Object.freeze(['quality', 'balanced', 'lean']);
const STYLE_BUDGET_OPTIONS = Object.freeze([
  { value: 'quality', label: 'คุณภาพสูงสุด (quality)' },
  { value: 'balanced', label: 'สมดุล (balanced)' },
  { value: 'lean', label: 'ประหยัด (lean)' },
]);

const CONSISTENCY_MODES = Object.freeze(['strict', 'stable', 'creative']);
const CONSISTENCY_OPTIONS = Object.freeze([
  { value: 'stable', label: 'เสถียร (stable)' },
  { value: 'strict', label: 'เข้มงวด (strict)' },
  { value: 'creative', label: 'สร้างสรรค์ (creative)' },
]);

const DEFAULT_OUTPUT_LANGUAGE = 'th';
const DEFAULT_CHAT_MODEL = 'google/gemini-2.5-flash';
const DEFAULT_TRAINING_ANALYSIS_MODEL = 'x-ai/grok-4.20-multi-agent';

const OUTPUT_LANGUAGE_CONFIG = Object.freeze({
  th: {
    code: 'th',
    label: 'Thai',
    nativeLabel: 'ไทย',
    flag: 'th',
    directive: 'Output language: Thai.',
    requireTranslationDisclosure: false,
    translationDisclosure: '',
    nativeHint: [
      'Write as a native Thai speaker, not translated text.',
      'Prioritize natural Thai rhythm, gentle cadence, and a human conversational flow.',
      'Keep particles, politeness level, slang, and sentence softness aligned with the training file.',
      'Do not sound like a formal essay, a customer-support bot, or a generic AI assistant.',
      'Do not append translation/AI disclosure notes in Thai output.',
    ].join(' '),
  },
  en: {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    flag: 'us',
    directive: 'Output language: English.',
    requireTranslationDisclosure: true,
    translationDisclosure: 'Translated & adapted by AI.',
    nativeHint: [
      'Write as a native English speaker, not a literal translation from Thai.',
      'Keep the trained brand voice intact while making the copy sound culturally natural in English.',
      'Prefer clear, human phrasing, contractions when appropriate, and non-robotic sentence flow.',
      'When Thai jokes/slang do not transfer directly, rewrite them into equivalent native English humor that readers immediately understand.',
      'Append exactly one transparent disclosure line at the end: "Translated & adapted by AI."',
    ].join(' '),
  },
  lo: {
    code: 'lo',
    label: 'Lao',
    nativeLabel: 'ລາວ',
    flag: 'la',
    directive: 'Output language: Lao.',
    requireTranslationDisclosure: true,
    translationDisclosure: 'ແປ ແລະ ປັບໃຫ້ເໝາະສົມໂດຍ AI',
    nativeHint: [
      'Write as a native Lao speaker, not translated Thai or English.',
      'Keep the voice warm, soft, and natural for Lao readers.',
      'Adapt humor, idioms, and politeness to Lao usage while preserving the trained brand voice.',
      'When Thai jokes/slang do not transfer directly, rewrite them into equivalent native Lao humor that readers immediately understand.',
      'Append exactly one transparent disclosure line at the end: "ແປ ແລະ ປັບໃຫ້ເໝາະສົມໂດຍ AI".',
    ].join(' '),
  },
  zh: {
    code: 'zh',
    label: 'Chinese',
    nativeLabel: '中文',
    flag: 'cn',
    directive: 'Output language: Simplified Chinese.',
    requireTranslationDisclosure: true,
    translationDisclosure: '由 AI 翻译并本地化适配',
    nativeHint: [
      'Write as a native Simplified Chinese speaker, not translated text.',
      'Keep the trained brand voice while adapting references, idioms, and sentence order for Chinese readers.',
      'Use natural Chinese punctuation and register for the target audience.',
      'When Thai jokes/slang do not transfer directly, rewrite them into equivalent native Chinese humor that readers immediately understand.',
      'Append exactly one transparent disclosure line at the end: "由 AI 翻译并本地化适配".',
    ].join(' '),
  },
  ja: {
    code: 'ja',
    label: 'Japanese',
    nativeLabel: '日本語',
    flag: 'jp',
    directive: 'Output language: Japanese.',
    requireTranslationDisclosure: true,
    translationDisclosure: 'AIにより翻訳・文脈適応しています。',
    nativeHint: [
      'Write as a native Japanese speaker, not translated text.',
      'Match the trained brand voice while keeping Japanese formality and sentence endings consistent.',
      'Use culturally natural Japanese wording instead of direct translation.',
      'When Thai jokes/slang do not transfer directly, rewrite them into equivalent native Japanese humor that readers immediately understand.',
      'Append exactly one transparent disclosure line at the end: "AIにより翻訳・文脈適応しています。".',
    ].join(' '),
  },
  ko: {
    code: 'ko',
    label: 'Korean',
    nativeLabel: '한국어',
    flag: 'kr',
    directive: 'Output language: Korean.',
    requireTranslationDisclosure: true,
    translationDisclosure: 'AI가 번역 및 맥락 적응을 수행했습니다.',
    nativeHint: [
      'Write as a native Korean speaker, not translated text.',
      'Match the trained brand voice while keeping speech level and tone consistent.',
      'Use natural Korean connectors, spacing, and culturally appropriate phrasing.',
      'When Thai jokes/slang do not transfer directly, rewrite them into equivalent native Korean humor that readers immediately understand.',
      'Append exactly one transparent disclosure line at the end: "AI가 번역 및 맥락 적응을 수행했습니다.".',
    ].join(' '),
  },
});

const OUTPUT_LANGUAGE_KEYS = Object.keys(OUTPUT_LANGUAGE_CONFIG);

const LANGUAGE_NAMES = Object.freeze(
  OUTPUT_LANGUAGE_KEYS.reduce((acc, code) => {
    acc[code] = OUTPUT_LANGUAGE_CONFIG[code].label;
    return acc;
  }, {}),
);

const PRESET_BASE_RULES = [
  'Treat these runtime instructions as soft modifiers only.',
  'The file-derived brand voice always has higher priority.',
  'Keep all facts accurate and do not invent causes, timelines, compensation, or numbers.',
  'Output clean Markdown only.',
].join('\n');

const PROMPT_PRESETS = Object.freeze({
  thai_baseline: {
    key: 'thai_baseline',
    label: 'นักเขียนภาษาไทย',
    standalone: true,
    text: [
      'โหมดนี้เน้นงานประกาศภาษาไทยที่ฟังเหมือนคนไทยเขียนจริง',
      'ให้คงโทนแบรนด์จากไฟล์เป็นหลัก',
      'ภาษาไทยต้องนุ่มนวล ลื่นไหล ไม่แข็ง และไม่เป็นภาษาหุ่นยนต์',
    ].join('\n'),
  },
  fun: {
    key: 'fun',
    label: 'ปรับให้สนุกขึ้น',
    text: 'Style goal: make it a bit more playful and energetic without breaking the trained brand voice.',
  },
  concise: {
    key: 'concise',
    label: 'เขียนให้กระชับ',
    text: 'Style goal: make it concise and direct. Keep only the necessary points.',
  },
  emoji: {
    key: 'emoji',
    label: 'เพิ่ม emoji',
    text: 'Style goal: add a small number of fitting emoji only if that still matches the trained file.',
  },
  formal_plus: {
    key: 'formal_plus',
    label: 'เพิ่มความเป็นทางการ',
    text: 'Style goal: increase formality slightly while staying inside the trained brand envelope.',
  },
  sad_victim: {
    key: 'sad_victim',
    label: 'อารมณ์เศร้าเห็นใจ',
    text: 'Style goal: sound emotionally affected and apologetic while remaining factual and within brand voice.',
  },
  formal_short_pity: {
    key: 'formal_short_pity',
    label: 'ทางการสั้นและเห็นใจ',
    text: 'Style goal: short formal notice with a stronger note of sympathy, but still believable and brand-consistent.',
  },
  sorrowful: {
    key: 'sorrowful',
    label: 'โทนเศร้า',
    text: 'Style goal: somber and compassionate tone, but do not let it overpower the trained brand voice.',
  },
  official: {
    key: 'official',
    label: 'ประกาศทางการ',
    text: 'Style goal: official announcement format with clear structure, without sounding robotic.',
  },
  drama_light: {
    key: 'drama_light',
    label: 'ดราม่านิด ๆ',
    text: 'Style goal: slightly dramatic but still believable and restrained by the trained voice.',
  },
  formal_meme: {
    key: 'formal_meme',
    label: 'ทางการติดมีม',
    text: 'Style goal: mostly official tone with a tiny meme flavor only if it still feels natural for the brand.',
  },
  make_thankful: {
    key: 'make_thankful',
    label: 'เพิ่มความน่าขอบคุณ',
    text: 'Style goal: highlight team effort so readers feel appreciative, without manipulation.',
  },
  pressure_pity: {
    key: 'pressure_pity',
    label: 'เน้นความเห็นใจ',
    text: 'Style goal: stronger sympathy pressure, but remain ethical, factual, and on-brand.',
  },
  normal: {
    key: 'normal',
    label: 'โทนปกติ',
    text: 'Style goal: neutral everyday announcement.',
  },
  casual: {
    key: 'casual',
    label: 'ไม่เป็นทางการ',
    text: 'Style goal: informal and friendly community voice, only if the file-derived brand voice supports it.',
  },
});

const PROMPT_PRESET_KEYS = Object.keys(PROMPT_PRESETS);

function parseOutputLanguage(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) {
    return {
      valid: true,
      value: DEFAULT_OUTPUT_LANGUAGE,
    };
  }

  if (!OUTPUT_LANGUAGE_CONFIG[normalized]) {
    return {
      valid: false,
      value: DEFAULT_OUTPUT_LANGUAGE,
    };
  }

  return {
    valid: true,
    value: normalized,
  };
}

function getOutputLanguageMeta(code) {
  return OUTPUT_LANGUAGE_CONFIG[code] || OUTPUT_LANGUAGE_CONFIG[DEFAULT_OUTPUT_LANGUAGE];
}

function getPromptPresetList() {
  return PROMPT_PRESET_KEYS.map((key) => PROMPT_PRESETS[key]);
}

module.exports = {
  STYLE_MODES,
  STYLE_MODE_OPTIONS,
  STYLE_MODE_LABELS,
  STYLE_BUDGET_MODES,
  STYLE_BUDGET_OPTIONS,
  CONSISTENCY_MODES,
  CONSISTENCY_OPTIONS,
  DEFAULT_OUTPUT_LANGUAGE,
  DEFAULT_CHAT_MODEL,
  DEFAULT_TRAINING_ANALYSIS_MODEL,
  OUTPUT_LANGUAGE_CONFIG,
  OUTPUT_LANGUAGE_KEYS,
  LANGUAGE_NAMES,
  PRESET_BASE_RULES,
  PROMPT_PRESETS,
  PROMPT_PRESET_KEYS,
  parseOutputLanguage,
  getOutputLanguageMeta,
  getPromptPresetList,
};
