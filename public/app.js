/* ============================================================
   AI Realms - Frontend Application
   ============================================================ */

const form = document.getElementById('chat-form');
const sendBtn = document.getElementById('sendBtn');
const consistencyBtn = document.getElementById('consistencyBtn');
const statusEl = document.getElementById('status');


const apiKeyInput = document.getElementById('apiKey');
const modelInput = document.getElementById('model');
const temperatureInput = document.getElementById('temperature');
const maxTokensInput = document.getElementById('maxTokens');
const systemPromptInput = document.getElementById('systemPrompt');
const userPromptInput = document.getElementById('userPrompt');
const extraPresetInput = document.getElementById('extraPreset');
const activeChipsEl = document.getElementById('activeChips');
const useTrainedStyleInput = document.getElementById('useTrainedStyle');
const styleModeInput = document.getElementById('styleMode');
const outputLanguageGridEl = document.querySelector('.language-checkbox-grid');
const styleBudgetModeInput = document.getElementById('styleBudgetMode');
const consistencyModeInput = document.getElementById('consistencyMode');

const styleForm = document.getElementById('style-form');
const styleFilePathInput = document.getElementById('styleFilePath');
const trainBtn = document.getElementById('trainBtn');
const loadCurrentBtn = document.getElementById('loadCurrentBtn');
const clearCacheBtn = document.getElementById('clearCacheBtn');
const styleStatusEl = document.getElementById('styleStatus');
const useAIAnalysisInput = document.getElementById('useAIAnalysis');
const trainModelInput = document.getElementById('trainModel');
const aiModelRow = document.getElementById('aiModelRow');
const trainProgressEl = document.getElementById('trainProgress');
const trainProgressFill = document.getElementById('trainProgressFill');
const trainProgressPhases = document.getElementById('trainProgressPhases');
const copyIncidentPromptBtn = document.getElementById('copyIncidentPromptBtn');
const copyFeaturePromptBtn = document.getElementById('copyFeaturePromptBtn');
const copyGeneralPromptBtn = document.getElementById('copyGeneralPromptBtn');
const copyCommunityPromptBtn = document.getElementById('copyCommunityPromptBtn');
const copyActiveSampleBtn = document.getElementById('copyActiveSampleBtn');
const copyOutputBtn = document.getElementById('copyOutputBtn');
const copyNerdChatBtn = document.getElementById('copyNerdChatBtn');
const copyNerdTrainBtn = document.getElementById('copyNerdTrainBtn');
const temperatureValueEl = document.getElementById('temperatureValue');

const statTrainedAtEl = document.getElementById('statTrainedAt');
const statSourceFileEl = document.getElementById('statSourceFile');
const statHashEl = document.getElementById('statHash');
const statMessagesEl = document.getElementById('statMessages');
const statPersonaEl = document.getElementById('statPersona');

const inputRawEl = document.getElementById('inputRaw');
const inputMarkdownEl = document.getElementById('input-markdown-view');
const outputRawEl = document.getElementById('outputRaw');
const outputMarkdownEl = document.getElementById('output-markdown-view');
const incidentPromptRawEl = document.getElementById('incidentPromptRaw');
const featurePromptRawEl = document.getElementById('featurePromptRaw');
const generalPromptRawEl = document.getElementById('generalPromptRaw');
const communityPromptRawEl = document.getElementById('communityPromptRaw');
const incidentPromptMarkdownEl = document.getElementById('incident-prompt-markdown-view');
const featurePromptMarkdownEl = document.getElementById('feature-prompt-markdown-view');
const generalPromptMarkdownEl = document.getElementById('general-prompt-markdown-view');
const communityPromptMarkdownEl = document.getElementById('community-prompt-markdown-view');
const sampleCommandRawEl = document.getElementById('sampleCommandRaw');
const nerdChatStatsEl = document.getElementById('nerdChatStats');
const nerdTrainStatsEl = document.getElementById('nerdTrainStats');

const tabs = Array.from(document.querySelectorAll('.tab[data-target]'));
const sampleTabs = Array.from(document.querySelectorAll('#sampleTabs .nerd-tab[data-sample]'));

const modalOverlay = document.getElementById('previewModal');
const modalTitle = document.getElementById('modalTitle');
const modalRendered = document.getElementById('modalRendered');
const modalRaw = document.getElementById('modalRaw');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const modalCopyBtn = document.getElementById('modalCopyBtn');
const modalTabs = Array.from(document.querySelectorAll('.modal-tab[data-modal-mode]'));

const styleSkeletonTargets = [
  statTrainedAtEl,
  statSourceFileEl,
  statHashEl,
  statMessagesEl,
  statPersonaEl,
  document.getElementById('incident-prompt-raw-view'),
  document.getElementById('incident-prompt-markdown-view'),
  document.getElementById('feature-prompt-raw-view'),
  document.getElementById('feature-prompt-markdown-view'),
  sampleCommandRawEl ? sampleCommandRawEl.parentElement : null,
  document.getElementById('nerd-train-view'),
  document.getElementById('general-prompt-raw-view'),
  document.getElementById('general-prompt-markdown-view'),
  document.getElementById('community-prompt-raw-view'),
  document.getElementById('community-prompt-markdown-view'),
];

const chatSkeletonTargets = [
  document.getElementById('output-raw-view'),
  document.getElementById('output-markdown-view'),
  document.getElementById('nerd-chat-view'),
];

/* ---------- Train progress helpers ---------- */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setTrainProgressFill(percent) {
  if (trainProgressFill) {
    trainProgressFill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  }
}

function setTrainPhase(activePhase) {
  if (!trainProgressPhases) return;
  const phases = trainProgressPhases.querySelectorAll('.train-phase');
  const order = ['read', 'analyze', 'build', 'done'];
  const activeIndex = order.indexOf(activePhase);

  phases.forEach((el) => {
    const phase = el.dataset.phase;
    const phaseIndex = order.indexOf(phase);
    el.classList.remove('active', 'done', 'error');

    if (activePhase === 'error') {
      el.classList.add('error');
    } else if (phaseIndex < activeIndex) {
      el.classList.add('done');
    } else if (phaseIndex === activeIndex) {
      el.classList.add('active');
    }
  });
}

const UI_STRINGS = Object.freeze({
  emptyPrompt: 'ยังไม่มี prompt',
  emptyInput: 'ยังไม่มีอินพุต',
  emptyOutput: 'ยังไม่มีเอาต์พุต',
  emptySample: 'เทรนสไตล์ก่อนเพื่อสร้างตัวอย่าง cURL',
  emptyChatStats: 'No chat stats yet.',
  emptyTrainStats: 'No training stats yet.',
  loadingStyle: 'กำลังเทรนสไตล์ใหม่...',
  loadingCache: 'กำลังโหลดแคชล่าสุด...',
  loadingChat: 'กำลังส่งคำขอ...',
  loadingConsistency: 'กำลังทดสอบความสม่ำเสมอ 5 รอบ...',
  missingInput: 'กรุณาใส่ข้อความผู้ใช้หรือ System Prompt',
  missingStyleCache: 'ยังไม่พบ style cache ให้กด Train / Refresh ก่อน',
  copied: 'คัดลอกแล้ว',
  copyFailed: 'คัดลอกไม่สำเร็จ',
  rawTitleSample: 'ตัวอย่าง cURL',
  rawTitleInput: 'ดูอินพุต',
  rawTitleOutput: 'ดูเอาต์พุต',
  rawTitleIncident: 'Prompt: incident/status (แจ้งปัญหา)',
  rawTitleFeature: 'Prompt: feature/promo (ฟีเจอร์)',
  rawTitleGeneral: 'Prompt: general (ประกาศทั่วไป)',
  rawTitleCommunity: 'Prompt: community (ชุมชน)',
});

const PRESET_BASE_RULES = [
  'Use the selected output language as primary.',
  'Preserve the trained brand voice and keep all facts accurate.',
  'Do not invent causes, numbers, compensation terms, or timelines.',
  'Output clean Markdown only.',
].join('\n');

const THAI_COPYWRITER_BASELINE_PROMPT = [
  'คุณคือนักเขียนคอนเทนต์ภาษาไทย ผู้เชี่ยวชาญด้านการเขียนประกาศและข่าวสาร',
  'กลุ่มเป้าหมายคือวัยรุ่นและผู้ใหญ่ตอนต้นที่ใช้ภาษาไทย',
  'เขียนภาษาไทยเสมอ จัดรูปแบบเป็น Markdown (ใช้หัวข้อ, ตัวหนา, รายการ ตามเหมาะสม)',
  'ส่งออกเฉพาะเนื้อหาเท่านั้น ไม่มีอย่างอื่น',
].join('\n');

// Each preset = only the unique style directive (no boilerplate duplication)
const EXTRA_SYSTEM_PRESETS = Object.freeze({
  thai_baseline: { text: THAI_COPYWRITER_BASELINE_PROMPT, standalone: true },
  fun: { text: 'Style goal: make it more playful and energetic without losing credibility.' },
  concise: { text: 'Style goal: make it concise and direct. Keep only the necessary points.' },
  emoji: { text: 'Style goal: add a small number of fitting emoji without becoming noisy.' },
  formal_plus: { text: 'Style goal: increase formality and professionalism.' },
  sad_victim: { text: 'Style goal: sound emotionally affected and apologetic while staying factual.' },
  formal_short_pity: { text: 'Style goal: short formal notice with stronger sympathy appeal.' },
  sorrowful: { text: 'Style goal: somber and compassionate tone.' },
  official: { text: 'Style goal: official announcement format with clear structure.' },
  drama_light: { text: 'Style goal: slightly dramatic but still believable.' },
  formal_meme: { text: 'Style goal: mostly official tone with a tiny meme flavor.' },
  make_thankful: { text: 'Style goal: highlight team effort so readers feel appreciative, without manipulation.' },
  pressure_pity: { text: 'Style goal: stronger sympathy pressure, but remain ethical and factual.' },
  normal: { text: 'Style goal: neutral everyday announcement.' },
  casual: { text: 'Style goal: informal and friendly community voice.' },
});

const OUTPUT_LANGUAGE_OPTIONS = Object.freeze({
  th: { label: 'ไทย', directive: 'Output language: Thai. Keep natural, non-robotic wording and strict fact accuracy.' },
  en: { label: 'English', directive: 'Output language: English. Keep natural, non-robotic wording and strict fact accuracy.' },
  lo: { label: 'ລາວ', directive: 'Output language: Lao. Keep natural, non-robotic wording and strict fact accuracy.' },
  zh: { label: '中文', directive: 'Output language: Chinese. Keep natural, non-robotic wording and strict fact accuracy.' },
  ja: { label: '日本語', directive: 'Output language: Japanese. Keep natural, non-robotic wording and strict fact accuracy.' },
  ko: { label: '한국어', directive: 'Output language: Korean. Keep natural, non-robotic wording and strict fact accuracy.' },
});

const DEFAULT_CHAT_MODEL = 'google/gemini-2.5-flash';
const DEFAULT_TRAIN_MODEL = 'x-ai/grok-4.20-multi-agent';

let presetBaseRules = PRESET_BASE_RULES;
let extraSystemPresets = EXTRA_SYSTEM_PRESETS;
let outputLanguageOptions = OUTPUT_LANGUAGE_OPTIONS;

const FULLVIEW_TITLE_MAP = Object.freeze({
  input: UI_STRINGS.rawTitleInput,
  output: UI_STRINGS.rawTitleOutput,
  'incident-prompt': UI_STRINGS.rawTitleIncident,
  'feature-prompt': UI_STRINGS.rawTitleFeature,
  'general-prompt': UI_STRINGS.rawTitleGeneral,
  'community-prompt': UI_STRINGS.rawTitleCommunity,
  'sample-command': UI_STRINGS.rawTitleSample,
});

const appState = {
  currentPrompts: {
    incident_status: '',
    feature_promo: '',
    general_update: '',
    community_engagement: '',
  },
  sampleCommands: {
    backend_all_in_one: '',
    openrouter_incident: '',
    openrouter_feature: '',
  },
  activeSampleTab: 'backend_all_in_one',
  lastOutputText: '',
  nerdChatRaw: UI_STRINGS.emptyChatStats,
  nerdTrainRaw: UI_STRINGS.emptyTrainStats,
  modal: {
    currentRawText: '',
    currentMode: 'rendered',
  },
};

function getOutputLanguageInputs() {
  return Array.from(document.querySelectorAll('input[name="outputLanguage"]'));
}

function getPromptPresetEntries() {
  return Object.entries(extraSystemPresets || {});
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toMarkdown(text) {
  if (!window.marked || !window.DOMPurify) {
    return escapeHtml(text);
  }

  if (window.marked.setOptions) {
    window.marked.setOptions({
      gfm: true,
      breaks: true,
      mangle: false,
      headerIds: false,
    });
  }

  const html = window.marked.parse(String(text || ''), {
    gfm: true,
    breaks: true,
  });

  return window.DOMPurify.sanitize(html);
}

function countTextLines(text) {
  if (!text) {
    return 0;
  }
  return String(text).split(/\r?\n/g).length;
}

function safeJson(value) {
  return JSON.stringify(value, null, 2);
}

function sanitizePayloadForStats(payload) {
  if (!payload || typeof payload !== 'object') {
    return {};
  }
  return {
    ...payload,
    apiKey: payload.apiKey ? '<redacted>' : '',
  };
}

function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Number(value || 0));
}

function setStatus(target, message, options = {}) {
  if (!target) {
    return;
  }

  const { type = 'normal', loading = false } = options;
  target.textContent = message || '';
  target.classList.remove('error', 'success', 'loading');

  if (type === 'error') {
    target.classList.add('error');
  } else if (type === 'success') {
    target.classList.add('success');
  }

  if (loading) {
    target.classList.add('loading');
  }
}

function setSkeleton(targets, isLoading) {
  targets.forEach((target) => {
    if (target) {
      target.classList.toggle('is-loading', isLoading);
    }
  });
}

function getOutputLanguageCode() {
  const checked = getOutputLanguageInputs().find((input) => input.checked);
  return checked ? checked.value : 'th';
}

function getOutputLanguageMeta() {
  return outputLanguageOptions[getOutputLanguageCode()] || outputLanguageOptions.th;
}

function refreshOutputLanguageVisualState() {
  getOutputLanguageInputs().forEach((input) => {
    const label = input.closest('.lang-option');
    if (label) {
      label.classList.toggle('is-active', input.checked);
    }
  });
}

function setupOutputLanguageCheckboxes() {
  const outputLanguageInputs = getOutputLanguageInputs();
  if (!outputLanguageInputs.length) {
    return;
  }

  if (!outputLanguageInputs.some((input) => input.checked)) {
    outputLanguageInputs[0].checked = true;
  }

  outputLanguageInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (input.checked) {
        outputLanguageInputs.forEach((other) => {
          if (other !== input) {
            other.checked = false;
          }
        });
      }

      if (!outputLanguageInputs.some((other) => other.checked)) {
        input.checked = true;
      }

      refreshOutputLanguageVisualState();
      refreshInputPreview();
      buildSampleCommands();
      setSampleTab(appState.activeSampleTab);
    });
  });

  refreshOutputLanguageVisualState();
}

function renderSelectOptions(selectEl, options, selectedValue) {
  if (!selectEl || !Array.isArray(options) || !options.length) {
    return;
  }

  const currentValue = selectedValue || selectEl.value;
  selectEl.innerHTML = options
    .map((option) => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label || option.value)}</option>`)
    .join('');

  const hasCurrent = options.some((option) => option.value === currentValue);
  selectEl.value = hasCurrent ? currentValue : options[0].value;
}

function renderPresetOptions() {
  if (!extraPresetInput) {
    return;
  }

  const currentValue = extraPresetInput.value;
  const optionsHtml = [
    '<option value="" selected>เลือก preset เพิ่ม...</option>',
    ...getPromptPresetEntries().map(([key, preset]) => (
      `<option value="${escapeHtml(key)}">${escapeHtml(preset.label || key)}</option>`
    )),
  ].join('');

  extraPresetInput.innerHTML = optionsHtml;
  extraPresetInput.value = currentValue && extraSystemPresets[currentValue] ? currentValue : '';
}

function renderOutputLanguageOptions() {
  if (!outputLanguageGridEl) {
    return;
  }

  const selectedCode = getOutputLanguageCode();
  const entries = Object.entries(outputLanguageOptions || {}).map(([code, meta]) => ({
    code,
    ...meta,
  }));
  outputLanguageGridEl.innerHTML = entries
    .map((language) => [
      '<label class="lang-option">',
      `<input type="checkbox" name="outputLanguage" value="${escapeHtml(language.code)}" />`,
      `<span class="fi fi-${escapeHtml(language.flag || 'th')}"></span> ${escapeHtml(language.nativeLabel || language.label || language.code)}`,
      '</label>',
    ].join(''))
    .join('');

  const targetCode = entries.some((item) => item.code === selectedCode) ? selectedCode : 'th';
  const targetInput = outputLanguageGridEl.querySelector(`input[value="${targetCode}"]`);
  if (targetInput) {
    targetInput.checked = true;
  }

  setupOutputLanguageCheckboxes();
}

function applyPromptConfig(config) {
  if (!config || typeof config !== 'object') {
    return;
  }

  if (typeof config.presetBaseRules === 'string' && config.presetBaseRules.trim()) {
    presetBaseRules = config.presetBaseRules;
  }

  if (Array.isArray(config.presets) && config.presets.length) {
    extraSystemPresets = Object.freeze(
      config.presets.reduce((acc, preset) => {
        if (preset?.key) {
          acc[preset.key] = preset;
        }
        return acc;
      }, {}),
    );
    renderPresetOptions();
  }

  if (Array.isArray(config.outputLanguages) && config.outputLanguages.length) {
    outputLanguageOptions = Object.freeze(
      config.outputLanguages.reduce((acc, language) => {
        if (language?.code) {
          acc[language.code] = language;
        }
        return acc;
      }, {}),
    );
    renderOutputLanguageOptions();
  }

  if (Array.isArray(config.styleModes) && config.styleModes.length) {
    renderSelectOptions(styleModeInput, config.styleModes, styleModeInput.value);
  }
  if (Array.isArray(config.styleBudgetModes) && config.styleBudgetModes.length) {
    renderSelectOptions(styleBudgetModeInput, config.styleBudgetModes, styleBudgetModeInput.value);
  }
  if (Array.isArray(config.consistencyModes) && config.consistencyModes.length) {
    renderSelectOptions(consistencyModeInput, config.consistencyModes, consistencyModeInput.value);
  }
  if (config.training?.defaultModel && trainModelInput) {
    trainModelInput.value = config.training.defaultModel;
  }
}

async function loadPromptConfig() {
  try {
    const response = await fetch('/api/prompt-config');
    if (!response.ok) {
      throw new Error('Prompt config unavailable.');
    }
    const data = await response.json();
    applyPromptConfig(data);
  } catch (_error) {
    renderPresetOptions();
    renderOutputLanguageOptions();
  }
}

function buildInputPreviewText() {
  const sections = [];
  const outputLanguage = getOutputLanguageMeta();

  sections.push(`# Output Language\n\n${outputLanguage.label}`);

  if (systemPromptInput.value.trim()) {
    sections.push(`# Extra System Prompt\n\n${systemPromptInput.value.trim()}`);
  }

  if (userPromptInput.value.trim()) {
    sections.push(`# User Prompt\n\n${userPromptInput.value.trim()}`);
  }

  return sections.length ? sections.join('\n\n---\n\n') : UI_STRINGS.emptyInput;
}

function refreshInputPreview() {
  const previewText = buildInputPreviewText();
  inputRawEl.textContent = previewText;
  inputMarkdownEl.innerHTML = toMarkdown(previewText === UI_STRINGS.emptyInput ? '_ยังไม่มีอินพุต_' : previewText);
}

function refreshOutputPreview(outputText) {
  const resolved = String(outputText || '');
  appState.lastOutputText = resolved;
  outputRawEl.textContent = resolved || UI_STRINGS.emptyOutput;
  outputMarkdownEl.innerHTML = toMarkdown(resolved || '_ยังไม่มีเอาต์พุต_');
}

function refreshPromptPreviews() {
  const incidentPrompt = appState.currentPrompts.incident_status || UI_STRINGS.emptyPrompt;
  const featurePrompt = appState.currentPrompts.feature_promo || UI_STRINGS.emptyPrompt;
  const generalPrompt = appState.currentPrompts.general_update || UI_STRINGS.emptyPrompt;
  const communityPrompt = appState.currentPrompts.community_engagement || UI_STRINGS.emptyPrompt;

  incidentPromptRawEl.textContent = incidentPrompt;
  featurePromptRawEl.textContent = featurePrompt;
  if (generalPromptRawEl) generalPromptRawEl.textContent = generalPrompt;
  if (communityPromptRawEl) communityPromptRawEl.textContent = communityPrompt;

  incidentPromptMarkdownEl.innerHTML = toMarkdown(incidentPrompt === UI_STRINGS.emptyPrompt ? '_ยังไม่มี prompt_' : incidentPrompt);
  featurePromptMarkdownEl.innerHTML = toMarkdown(featurePrompt === UI_STRINGS.emptyPrompt ? '_ยังไม่มี prompt_' : featurePrompt);
  if (generalPromptMarkdownEl) generalPromptMarkdownEl.innerHTML = toMarkdown(generalPrompt === UI_STRINGS.emptyPrompt ? '_ยังไม่มี prompt_' : generalPrompt);
  if (communityPromptMarkdownEl) communityPromptMarkdownEl.innerHTML = toMarkdown(communityPrompt === UI_STRINGS.emptyPrompt ? '_ยังไม่มี prompt_' : communityPrompt);
}

function setTab(target, mode) {
  tabs
    .filter((tab) => tab.dataset.target === target)
    .forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.mode === mode);
    });

  const rawView = document.getElementById(`${target}-raw-view`);
  const markdownView = document.getElementById(`${target}-markdown-view`);
  if (rawView && markdownView) {
    rawView.hidden = mode !== 'raw';
    markdownView.hidden = mode !== 'markdown';
  }
}

function setSampleTab(sampleType) {
  appState.activeSampleTab = sampleType;
  sampleTabs.forEach((tab) => {
    if (tab.dataset.sample === sampleType) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });
  sampleCommandRawEl.textContent = appState.sampleCommands[sampleType] || UI_STRINGS.emptySample;
}

function updateStyleStats(current) {
  if (!current) {
    statTrainedAtEl.textContent = '-';
    statSourceFileEl.textContent = '-';
    statHashEl.textContent = '-';
    statMessagesEl.textContent = '-';
    statPersonaEl.textContent = '-';
    return;
  }

  const stats = current.stats || {};
  const personaCounts = stats.personaCounts || {};

  statTrainedAtEl.textContent = current.trainedAt || '-';
  statSourceFileEl.textContent = current.brandContext?.guildName
    ? `${current.brandContext.guildName} — ${current.sourceFile || '-'}`
    : (current.sourceFile || '-');
  statHashEl.textContent = current.hash ? current.hash.slice(0, 16) : '-';
  statMessagesEl.textContent = `${stats.keptMessages || 0} / ${stats.totalMessages || 0}`;
  statPersonaEl.textContent = Object.entries(personaCounts)
    .map(([key, value]) => `${key} ${value}`)
    .join(' | ');
}

function resolvePromptForSample() {
  if (styleModeInput.value === 'feature_promo') {
    return appState.currentPrompts.feature_promo;
  }
  return appState.currentPrompts.incident_status || appState.currentPrompts.feature_promo;
}

function buildSampleCommands() {
  const trainingPath = styleFilePathInput.value.trim()
    || './your-discord-export.json';
  const selectedLanguage = getOutputLanguageCode();
  const trainModelValue = trainModelInput?.value?.trim() || DEFAULT_TRAIN_MODEL;
  const chatBody = {
    apiKey: '<OPENROUTER_API_KEY>',
    model: modelInput.value.trim() || DEFAULT_CHAT_MODEL,
    userPrompt: userPromptInput.value.trim() || 'เขียนประกาศแจ้งสถานะ BK-2 แบบกระชับและชัดเจน',
    extraSystemPrompt: systemPromptInput.value.trim(),
    useTrainedStyle: useTrainedStyleInput.checked,
    styleMode: styleModeInput.value,
    outputLanguage: selectedLanguage,
    styleBudgetMode: styleBudgetModeInput.value,
    consistencyMode: consistencyModeInput.value,
    includeTopicAndSlug: true,
    temperature: Number(temperatureInput.value || 0.7),
    maxTokens: Number(maxTokensInput.value || 1024),
  };

  const localApiCommand = [
    '# Train style',
    "curl -sS http://localhost:3000/api/style/train \\",
    '  -H "Content-Type: application/json" \\',
    "  -d @- <<'JSON'",
    JSON.stringify({
      filePath: trainingPath,
      force: false,
      apiKey: '<OPENROUTER_API_KEY>',
      model: trainModelValue,
    }, null, 2),
    'JSON',
    '',
    '# Generate content via local API',
    "curl -sS http://localhost:3000/api/chat \\",
    '  -H "Content-Type: application/json" \\',
    "  -d @- <<'JSON'",
    JSON.stringify(chatBody, null, 2),
    'JSON',
    '',
    '# Run consistency check',
    "curl -sS http://localhost:3000/api/chat/consistency-check \\",
    '  -H "Content-Type: application/json" \\',
    "  -d @- <<'JSON'",
    JSON.stringify({ ...chatBody, runs: 5, similarityThreshold: 0.72 }, null, 2),
    'JSON',
  ].join('\n');

  const directPrompt = resolvePromptForSample();

  if (!directPrompt) {
    appState.sampleCommands = {
      backend_all_in_one: localApiCommand,
      openrouter_incident: UI_STRINGS.emptySample,
      openrouter_feature: UI_STRINGS.emptySample,
    };
    return;
  }

  const incidentBody = {
    model: chatBody.model,
    temperature: chatBody.temperature,
    max_tokens: chatBody.maxTokens,
    messages: [
      { role: 'system', content: appState.currentPrompts.incident_status || directPrompt },
      { role: 'user', content: chatBody.userPrompt },
    ],
  };

  const featureBody = {
    model: chatBody.model,
    temperature: chatBody.temperature,
    max_tokens: chatBody.maxTokens,
    messages: [
      { role: 'system', content: appState.currentPrompts.feature_promo || directPrompt },
      { role: 'user', content: chatBody.userPrompt },
    ],
  };

  const openRouterIncident = [
    '# Direct OpenRouter call using trained incident/status prompt',
    'curl -sS https://openrouter.ai/api/v1/chat/completions \\',
    '  -H "Authorization: Bearer <OPENROUTER_API_KEY>" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "HTTP-Referer: http://localhost:3000" \\',
    '  -H "X-Title: OpenRouter Markdown Playground" \\',
    "  -d @- <<'JSON'",
    JSON.stringify(incidentBody, null, 2),
    'JSON',
  ].join('\n');

  const openRouterFeature = [
    '# Direct OpenRouter call using trained feature/promo prompt',
    'curl -sS https://openrouter.ai/api/v1/chat/completions \\',
    '  -H "Authorization: Bearer <OPENROUTER_API_KEY>" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "HTTP-Referer: http://localhost:3000" \\',
    '  -H "X-Title: OpenRouter Markdown Playground" \\',
    "  -d @- <<'JSON'",
    JSON.stringify(featureBody, null, 2),
    'JSON',
  ].join('\n');

  appState.sampleCommands = {
    backend_all_in_one: localApiCommand,
    openrouter_incident: openRouterIncident,
    openrouter_feature: openRouterFeature,
  };
}

function applyStyleResult(result) {
  appState.currentPrompts.incident_status = result?.prompts?.incident_status || '';
  appState.currentPrompts.feature_promo = result?.prompts?.feature_promo || '';
  appState.currentPrompts.general_update = result?.prompts?.general_update || '';
  appState.currentPrompts.community_engagement = result?.prompts?.community_engagement || '';
  refreshPromptPreviews();
  updateStyleStats(result);
  updateNerdTrainStats(result);

  if (result?.sourceFile) {
    styleFilePathInput.value = result.sourceFile;
  }

  buildSampleCommands();
  setSampleTab(appState.activeSampleTab);
}

function buildMetricCard(label, value, accentClass = '') {
  return [
    '<div class="nerd-metric-card">',
    `<div class="nerd-metric-big ${accentClass}">${escapeHtml(value)}</div>`,
    `<div class="nerd-metric-sub">${escapeHtml(label)}</div>`,
    '</div>',
  ].join('');
}

function buildKVGrid(data) {
  return Object.entries(data)
    .map(([key, value]) => [
      '<div class="nerd-kv-item">',
      `<span class="nerd-kv-key">${escapeHtml(key)}</span>`,
      `<span class="nerd-kv-value">${escapeHtml(value == null ? '-' : String(value))}</span>`,
      '</div>',
    ].join(''))
    .join('');
}

function buildTokenRow(label, value, total, variant) {
  const safeValue = Number(value || 0);
  const safeTotal = Math.max(Number(total || 0), safeValue, 1);
  const width = Math.max(4, Math.round((safeValue / safeTotal) * 100));

  return [
    '<div class="nerd-token-row">',
    `<div class="nerd-token-label">${escapeHtml(label)}</div>`,
    '<div class="nerd-token-bar-wrap">',
    `<div class="nerd-token-bar ${variant}" style="width:${width}%"></div>`,
    '</div>',
    `<div class="nerd-token-count">${escapeHtml(formatNumber(safeValue))}</div>`,
    '</div>',
  ].join('');
}

function renderNerdChatVisual(data) {
  const emptyEl = document.getElementById('nerdChatEmpty');
  const contentEl = document.getElementById('nerdChatContent');
  const reqEl = document.getElementById('nerdReqConfig');
  const promptMetricsEl = document.getElementById('nerdPromptMetrics');
  const responseGridEl = document.getElementById('nerdResponseGrid');
  const tokenSectionEl = document.getElementById('nerdTokenSection');
  const qualityGroup = document.getElementById('nerdQualityGroup');
  const qualityContentEl = document.getElementById('nerdQualityContent');
  const verdictGroup = document.getElementById('nerdVerdictGroup');
  const verdictContentEl = document.getElementById('nerdVerdictContent');
  const matrixGroup = document.getElementById('nerdMatrixGroup');
  const matrixContentEl = document.getElementById('nerdMatrixContent');
  const typeBadge = document.getElementById('nerdChatTypeBadge');
  const typeLabel = document.getElementById('nerdChatTypeLabel');

  if (!data) {
    emptyEl.style.display = '';
    contentEl.style.display = 'none';
    qualityGroup.style.display = 'none';
    verdictGroup.style.display = 'none';
    matrixGroup.style.display = 'none';
    return;
  }

  try {
    fetch('/api/chat/stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }).catch(() => {});
  } catch (e) {
    // Ignore network errors
  }

  emptyEl.style.display = 'none';
  contentEl.style.display = '';

  typeBadge.textContent = data.type || 'chat';
  typeBadge.className = 'nerd-type-badge';
  if (data.type === 'consistency-check') {
    typeBadge.classList.add('consistency-badge');
  }
  if (data.error) {
    typeBadge.classList.add('error-badge');
  }
  typeLabel.textContent = data.error || `model: ${data.response?.model || data.request?.model || '-'}`;

  reqEl.innerHTML = buildKVGrid({
    'โมเดล': data.request?.model || '-',
    'ภาษา': data.request?.outputLanguage || '-',
    'สไตล์': data.request?.styleMode || '-',
    'งบ Prompt': data.request?.styleBudgetMode || '-',
    'ความสม่ำเสมอ': data.request?.consistencyMode || '-',
    'โทเค็นสูงสุด': data.request?.maxTokens ?? '-',
    'Temperature': data.request?.finalTemperature ?? '-',
    'Top-P': data.request?.finalTopP ?? '-',
  });

  promptMetricsEl.innerHTML = [
    buildMetricCard('ขนาด System', formatNumber(data.promptComposition?.systemPromptChars || 0), 'purple'),
    buildMetricCard('ขนาด User', formatNumber(data.promptComposition?.userPromptChars || 0), 'accent'),
    buildMetricCard('ตัวอย่าง', formatNumber(data.promptComposition?.retrievedExamples || 0)),
    buildMetricCard('ประมาณโทเค็น', formatNumber(data.promptComposition?.approxPromptTokens || 0)),
    buildMetricCard('บรรทัด Prompt', formatNumber(data.promptComposition?.systemPromptLines || 0)),
  ].join('');

  responseGridEl.innerHTML = buildKVGrid({
    'หัวข้อ': data.response?.topic || '-',
    'Slug': data.response?.slug || '-',
    'ขนาด output': data.response?.outputChars ?? '-',
    'บรรทัด output': data.response?.outputLines ?? '-',
  });

  const usage = data.response?.usage || data.usageTotals || {};
  const usageTotal = usage.totalTokens || (Number(usage.promptTokens || 0) + Number(usage.completionTokens || 0));
  tokenSectionEl.innerHTML = [
    buildTokenRow('Prompt', usage.promptTokens || 0, usageTotal, 'prompt'),
    buildTokenRow('Completion', usage.completionTokens || 0, usageTotal, 'completion'),
    buildTokenRow('รวม', usageTotal || 0, usageTotal || 1, 'total'),
  ].join('');

  const qualityReport = data.response?.qualityReport || null;
  if (qualityReport) {
    qualityGroup.style.display = '';
    const warnings = Array.isArray(qualityReport.warnings) ? qualityReport.warnings : [];
    qualityContentEl.innerHTML = [
      `<div class="nerd-quality-badge ${qualityReport.ok ? 'ok' : 'warn'}">${qualityReport.ok ? 'คุณภาพผ่าน' : 'ต้องตรวจสอบ'}</div>`,
      warnings.length
        ? `<ul class="nerd-warning-list">${warnings.map((warning) => `<li class="nerd-warning-item"><span class="nerd-warning-icon">!</span><span>${escapeHtml(warning)}</span></li>`).join('')}</ul>`
        : '<div class="nerd-kv-item"><span class="nerd-kv-value">ไม่พบ warning สำคัญ</span></div>',
    ].join('');
  } else {
    qualityGroup.style.display = 'none';
    qualityContentEl.innerHTML = '';
  }

  if (data.type === 'consistency-check' && data.verdict) {
    verdictGroup.style.display = '';
    matrixGroup.style.display = '';

    verdictContentEl.innerHTML = [
      `<div class="nerd-verdict-header ${data.verdict.passed ? 'passed' : 'failed'}">`,
      '<div class="nerd-verdict-icon">',
      data.verdict.passed ? 'PASS' : 'FAIL',
      '</div>',
      '<div class="nerd-verdict-text">',
      `<h5>${data.verdict.passed ? 'ผ่านเกณฑ์ความสม่ำเสมอ' : 'ยังไม่ผ่านเกณฑ์'}</h5>`,
      `<span>รอบที่ผ่าน ${escapeHtml(String(data.verdict.goodRuns || 0))} / ${escapeHtml(String(data.verdict.runs || 0))}</span>`,
      '</div>',
      '</div>',
      `<div class="nerd-kv-grid">${buildKVGrid({
        'เป้าหมายผ่าน': data.verdict.passTarget,
        'เกณฑ์ similarity': data.verdict.similarityThreshold,
      })}</div>`,
    ].join('');

    const matrix = Array.isArray(data.verdict.similarityMatrix) ? data.verdict.similarityMatrix : [];
    const head = matrix.length
      ? `<tr><th></th>${matrix.map((_, index) => `<th>รอบ ${index + 1}</th>`).join('')}</tr>`
      : '';
    const body = matrix.map((row, rowIndex) => {
      const cells = row.map((value, colIndex) => {
        if (rowIndex === colIndex) {
          return '<td class="nerd-matrix-diagonal">1.000</td>';
        }
        const numeric = Number(value || 0);
        const bg = numeric >= 0.85 ? 'rgba(16,185,129,0.18)' : numeric >= 0.72 ? 'rgba(245,158,11,0.18)' : 'rgba(220,38,38,0.14)';
        const fg = numeric >= 0.85 ? '#059669' : numeric >= 0.72 ? '#d97706' : '#dc2626';
        return `<td class="nerd-matrix-cell" style="background:${bg};color:${fg}">${numeric.toFixed(3)}</td>`;
      }).join('');
      return `<tr><th>รอบ ${rowIndex + 1}</th>${cells}</tr>`;
    }).join('');

    matrixContentEl.innerHTML = `<table class="nerd-matrix-table">${head}${body}</table>`;
  } else {
    verdictGroup.style.display = 'none';
    matrixGroup.style.display = 'none';
    verdictContentEl.innerHTML = '';
    matrixContentEl.innerHTML = '';
  }
}

function renderNerdTrainVisual(summary, rawValue) {
  const emptyEl = document.getElementById('nerdTrainEmpty');
  const contentEl = document.getElementById('nerdTrainContent');
  const metaEl = document.getElementById('nerdTrainMeta');
  const datasetEl = document.getElementById('nerdDatasetSection');
  const promptSizesEl = document.getElementById('nerdPromptSizes');
  const personaEl = document.getElementById('nerdPersonaSection');
  const profilesGroup = document.getElementById('nerdProfilesGroup');
  const profilesEl = document.getElementById('nerdProfilesContent');

  if (!summary) {
    emptyEl.style.display = '';
    contentEl.style.display = 'none';
    profilesGroup.style.display = 'none';
    return;
  }

  emptyEl.style.display = 'none';
  contentEl.style.display = '';

  metaEl.innerHTML = buildKVGrid({
    'เทรนเมื่อ': summary.trainedAt || '-',
    'ไฟล์ต้นทาง': summary.sourceFile || '-',
    'Hash': summary.hash || '-',
    'analysis coverage': summary.analysis?.coverage || '-',
    'analysis passes': summary.analysis?.chunkCount || 0,
    'persona retries': summary.classification?.personaRetryCount || 0,
    'persona fallback': summary.classification?.personaFallbackCount || 0,
    'แคช': summary.cached ? 'ใช่' : 'ไม่ใช่',
  });

  const droppedReasons = summary.dataset?.droppedByReason || {};
  const personaCounts = summary.dataset?.personaCounts || {};
  const exampleCounts = summary.dataset?.exampleCounts || {};
  datasetEl.innerHTML = [
    '<div class="nerd-dataset-summary">',
    buildMetricCard('ทั้งหมด', formatNumber(summary.dataset?.totalMessages || 0), 'purple'),
    buildMetricCard('เก็บไว้', formatNumber(summary.dataset?.keptMessages || 0), 'accent'),
    buildMetricCard('ตัดออก', formatNumber(summary.dataset?.droppedMessages || 0)),
    buildMetricCard('สัดส่วนเก็บ', `${Math.round((summary.dataset?.keptRatio || 0) * 100)}%`),
    '</div>',
    Object.keys(droppedReasons).length
      ? `<div class="nerd-drop-reasons">${Object.entries(droppedReasons).map(([key, value]) => `<span class="nerd-drop-chip">${escapeHtml(key)}: ${escapeHtml(String(value))}</span>`).join('')}</div>`
      : '',
  ].join('');

  promptSizesEl.innerHTML = Object.entries(summary.promptMetrics || {})
    .map(([key, value]) => [
      '<div class="nerd-prompt-size-card">',
      `<div class="nerd-prompt-size-title">${escapeHtml(key)}</div>`,
      `<div class="nerd-prompt-size-row"><span class="left">ตัวอักษร</span><span class="right">${escapeHtml(formatNumber(value.chars || 0))}</span></div>`,
      `<div class="nerd-prompt-size-row"><span class="left">บรรทัด</span><span class="right">${escapeHtml(formatNumber(value.lines || 0))}</span></div>`,
      '</div>',
    ].join(''))
    .join('');

  personaEl.innerHTML = [
    buildKVGrid({
      'ตัวอย่าง incident': exampleCounts.incident_status || 0,
      'ตัวอย่าง feature': exampleCounts.feature_promo || 0,
      'ข้อความ incident': personaCounts.incident_status || 0,
      'ข้อความ feature': personaCounts.feature_promo || 0,
    }),
  ].join('');

  if (rawValue?.profiles && Object.keys(rawValue.profiles).length) {
    profilesGroup.style.display = '';
    profilesEl.innerHTML = Object.entries(rawValue.profiles).map(([persona, profile]) => [
      '<div class="nerd-profile-card">',
      `<div class="nerd-profile-title">${escapeHtml(persona)}</div>`,
      Object.entries(profile).map(([key, value]) => (
        `<div class="nerd-profile-detail"><span class="pk">${escapeHtml(key)}</span><span class="pv">${escapeHtml(String(value))}</span></div>`
      )).join(''),
      '</div>',
    ].join('')).join('');
  } else {
    profilesGroup.style.display = 'none';
    profilesEl.innerHTML = '';
  }
}

function updateNerdTrainStats(rawValue) {
  if (!rawValue) {
    appState.nerdTrainRaw = UI_STRINGS.emptyTrainStats;
    nerdTrainStatsEl.textContent = appState.nerdTrainRaw;
    renderNerdTrainVisual(null, null);
    return;
  }

  const stats = rawValue.stats || {};
  const prompts = rawValue.prompts || {};
  const summary = {
    trainedAt: rawValue.trainedAt || null,
    sourceFile: rawValue.sourceFile || null,
    hash: rawValue.hash || null,
    cached: Boolean(rawValue.cached),
    analysis: {
      coverage: rawValue.analysis?.coverage || rawValue.brandContext?.analysisMeta?.coverage || null,
      chunkCount: rawValue.analysis?.chunkCount || rawValue.brandContext?.analysisMeta?.chunkCount || 0,
      analyzedRecordCount: rawValue.analysis?.analyzedRecordCount || rawValue.brandContext?.analysisMeta?.analyzedRecordCount || 0,
    },
    classification: {
      personaRetryCount: rawValue.classification?.personaRetryCount || rawValue.brandContext?.classificationMeta?.personaRetryCount || 0,
      personaRepairUsed: Boolean(rawValue.classification?.personaRepairUsed || rawValue.brandContext?.classificationMeta?.personaRepairUsed),
      personaRepairCount: rawValue.classification?.personaRepairCount || rawValue.brandContext?.classificationMeta?.personaRepairCount || 0,
      personaFallbackCount: rawValue.classification?.personaFallbackCount || rawValue.brandContext?.classificationMeta?.personaFallbackCount || 0,
      personaFallbackRatio: rawValue.classification?.personaFallbackRatio || rawValue.brandContext?.classificationMeta?.personaFallbackRatio || 0,
    },
    dataset: {
      totalMessages: stats.totalMessages || 0,
      keptMessages: stats.keptMessages || 0,
      droppedMessages: stats.droppedMessages || 0,
      keptRatio: Number(stats.totalMessages ? ((stats.keptMessages || 0) / stats.totalMessages).toFixed(4) : 0),
      droppedByReason: stats.droppedByReason || {},
      personaCounts: stats.personaCounts || {},
      exampleCounts: stats.exampleCounts || {},
    },
    promptMetrics: {
      core_humanizer_rules: {
        chars: String(prompts.core_humanizer_rules || '').length,
        lines: countTextLines(prompts.core_humanizer_rules || ''),
      },
      incident_status: {
        chars: String(prompts.incident_status || '').length,
        lines: countTextLines(prompts.incident_status || ''),
      },
      feature_promo: {
        chars: String(prompts.feature_promo || '').length,
        lines: countTextLines(prompts.feature_promo || ''),
      },
    },
  };

  appState.nerdTrainRaw = safeJson(summary);
  nerdTrainStatsEl.textContent = appState.nerdTrainRaw;
  renderNerdTrainVisual(summary, rawValue);
}

function updateNerdChatStats(rawValue) {
  if (!rawValue) {
    appState.nerdChatRaw = UI_STRINGS.emptyChatStats;
    nerdChatStatsEl.textContent = appState.nerdChatRaw;
    renderNerdChatVisual(null);
    return;
  }

  appState.nerdChatRaw = safeJson(rawValue);
  nerdChatStatsEl.textContent = appState.nerdChatRaw;
  renderNerdChatVisual(rawValue);
}

async function copyText(text, targetStatusEl, successMessage) {
  try {
    await navigator.clipboard.writeText(String(text || ''));
    setStatus(targetStatusEl, successMessage, { type: 'success' });
  } catch (error) {
    setStatus(targetStatusEl, `${UI_STRINGS.copyFailed}: ${error.message || String(error)}`, { type: 'error' });
  }
}

function getFullViewRawText(viewId) {
  if (viewId === 'incident-prompt') {
    return appState.currentPrompts.incident_status || UI_STRINGS.emptyPrompt;
  }
  if (viewId === 'feature-prompt') {
    return appState.currentPrompts.feature_promo || UI_STRINGS.emptyPrompt;
  }
  if (viewId === 'general-prompt') {
    return appState.currentPrompts.general_update || UI_STRINGS.emptyPrompt;
  }
  if (viewId === 'community-prompt') {
    return appState.currentPrompts.community_engagement || UI_STRINGS.emptyPrompt;
  }
  if (viewId === 'sample-command') {
    return appState.sampleCommands[appState.activeSampleTab] || UI_STRINGS.emptySample;
  }
  if (viewId === 'input') {
    return buildInputPreviewText();
  }
  if (viewId === 'output') {
    return appState.lastOutputText || UI_STRINGS.emptyOutput;
  }
  return '';
}

function isCodeContent(viewId) {
  return viewId === 'sample-command';
}

function openModal(viewId) {
  const rawText = getFullViewRawText(viewId);
  const title = FULLVIEW_TITLE_MAP[viewId] || 'ดูเต็ม';
  const codeMode = isCodeContent(viewId);
  const defaultMode = codeMode ? 'raw' : 'rendered';

  appState.modal.currentRawText = rawText;
  appState.modal.currentMode = defaultMode;

  modalTitle.textContent = title;
  modalRaw.textContent = rawText;
  modalRendered.innerHTML = (viewId === 'sample-command')
    ? toMarkdown(`\`\`\`bash\n${rawText}\n\`\`\``)
    : toMarkdown(rawText);

  modalTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.modalMode === defaultMode);
  });
  modalRendered.hidden = defaultMode !== 'rendered';
  modalRaw.hidden = defaultMode !== 'raw';

  const modalTabsContainer = document.querySelector('.modal-tabs');
  if (modalTabsContainer) {
    modalTabsContainer.style.display = codeMode ? 'none' : 'flex';
  }

  modalOverlay.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  modalOverlay.classList.remove('is-open');
  document.body.style.overflow = '';
}

function setModalTab(mode) {
  appState.modal.currentMode = mode;
  modalTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.modalMode === mode);
  });
  modalRendered.hidden = mode !== 'rendered';
  modalRaw.hidden = mode !== 'raw';
}

async function loadCurrentStyle() {
  setStatus(styleStatusEl, UI_STRINGS.loadingCache, { loading: true });
  loadCurrentBtn.disabled = true;
  setSkeleton(styleSkeletonTargets, true);

  try {
    const response = await fetch('/api/style/current');
    const data = await response.json();

    if (response.status === 404) {
      applyStyleResult(null);
      setStatus(styleStatusEl, UI_STRINGS.missingStyleCache);
      return;
    }

    if (!response.ok) {
      throw new Error(data?.error || 'Failed to load style cache.');
    }

    applyStyleResult(data);
    setStatus(styleStatusEl, `โหลดแคชล่าสุดแล้ว | เทรนเมื่อ ${data.trainedAt || '-'}`, { type: 'success' });
  } catch (error) {
    applyStyleResult(null);
    setStatus(styleStatusEl, error.message || String(error), { type: 'error' });
  } finally {
    loadCurrentBtn.disabled = false;
    setSkeleton(styleSkeletonTargets, false);
  }
}

let isTraining = false;

async function trainStyle() {
  // Prevent double-click / duplicate API calls
  if (isTraining) return;
  isTraining = true;

  const useAI = useAIAnalysisInput?.checked || false;
  const trainModelValue = trainModelInput?.value?.trim() || DEFAULT_TRAIN_MODEL;
  const apiKeyValue = apiKeyInput.value.trim();

  // Show progress UI
  if (trainProgressEl) {
    trainProgressEl.hidden = false;
    setTrainPhase('read');
    setTrainProgressFill(10);
  }

  setStatus(styleStatusEl, useAI ? 'กำลังอ่านข้อมูลและส่งให้ AI วิเคราะห์สไตล์...' : UI_STRINGS.loadingStyle, { loading: true });
  trainBtn.disabled = true;
  loadCurrentBtn.disabled = true;
  setSkeleton(styleSkeletonTargets, true);
  if (useAI) {
    setStatus(styleStatusEl, 'Reading the dataset and preparing full cleaned analysis for AI...', { loading: true });
  }

  // Simulate read phase progress
  await sleep(300);
  setTrainProgressFill(25);

  if (useAI) {
    setTrainPhase('analyze');
    setTrainProgressFill(35);
    setStatus(styleStatusEl, 'AI กำลังสกัด Brand Voice, Tone & Mood จากข้อมูลจริง...', { loading: true });
  }

  if (useAI) {
    setStatus(styleStatusEl, 'AI is running multi-pass Brand Voice analysis across the full cleaned dataset...', { loading: true });
  }

  try {
    const response = await fetch('/api/style/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filePath: styleFilePathInput.value.trim(),
        force: false,
        apiKey: apiKeyValue,
        model: trainModelValue,
      }),
    });

    // Build phase
    setTrainPhase('build');
    setTrainProgressFill(75);
    setStatus(styleStatusEl, 'กำลังสร้าง Prompt จากผลวิเคราะห์...', { loading: true });
    await sleep(200);
    setStatus(styleStatusEl, 'Building prompts from the synthesized full-data style guide...', { loading: true });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.details || data?.error || 'Training failed.');
    }

    // Done phase
    setTrainPhase('done');
    setTrainProgressFill(100);

    applyStyleResult(data);

    const hasAI = data?.brandContext?.aiAnalysis ? ' + AI Analysis' : '';
    const passSummary = data?.analysis?.chunkCount ? ` | ${data.analysis.chunkCount} analysis passes` : '';
    const fallbackSummary = Number(data?.classification?.personaFallbackCount || 0) > 0
      ? ` | fallback ${data.classification.personaFallbackCount}`
      : '';
    setStatus(
      styleStatusEl,
      `เทรนสำเร็จ${hasAI} | kept ${data?.stats?.keptMessages || 0}/${data?.stats?.totalMessages || 0} ข้อความ`,
      { type: 'success' },
    );
    setStatus(
      styleStatusEl,
      `Training complete${hasAI}${passSummary}${fallbackSummary} | kept ${data?.stats?.keptMessages || 0}/${data?.stats?.totalMessages || 0} messages`,
      { type: 'success' },
    );
  } catch (error) {
    setTrainPhase('error');
    setTrainProgressFill(100);
    setStatus(styleStatusEl, error.message || String(error), { type: 'error' });
  } finally {
    isTraining = false;
    trainBtn.disabled = false;
    loadCurrentBtn.disabled = false;
    setSkeleton(styleSkeletonTargets, false);

    // Auto-hide progress after a delay
    setTimeout(() => {
      if (trainProgressEl) trainProgressEl.hidden = true;
    }, 3000);
  }
}

function buildChatPayload() {
  return {
    apiKey: apiKeyInput.value.trim(),
    model: modelInput.value.trim() || DEFAULT_CHAT_MODEL,
    extraSystemPrompt: systemPromptInput.value,
    userPrompt: userPromptInput.value,
    temperature: Number(temperatureInput.value || 0.7),
    maxTokens: Number(maxTokensInput.value || 1024),
    useTrainedStyle: useTrainedStyleInput.checked,
    styleMode: styleModeInput.value,
    outputLanguage: getOutputLanguageCode(),
    styleBudgetMode: styleBudgetModeInput.value,
    consistencyMode: consistencyModeInput.value,
    includeTopicAndSlug: true,
  };
}

function ensurePayloadValid(payload) {
  return Boolean(String(payload.userPrompt || '').trim() || String(payload.extraSystemPrompt || '').trim());
}

async function sendChat() {
  setStatus(statusEl, UI_STRINGS.loadingChat, { loading: true });
  sendBtn.disabled = true;
  consistencyBtn.disabled = true;
  setSkeleton(chatSkeletonTargets, true);

  const payload = buildChatPayload();
  const safePayload = sanitizePayloadForStats(payload);

  if (!ensurePayloadValid(payload)) {
    setStatus(statusEl, UI_STRINGS.missingInput, { type: 'error' });
    updateNerdChatStats({
      type: 'chat',
      error: UI_STRINGS.missingInput,
      request: safePayload,
    });
    sendBtn.disabled = false;
    consistencyBtn.disabled = false;
    setSkeleton(chatSkeletonTargets, false);
    return;
  }

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || 'Request failed.');
    }

    refreshOutputPreview(data.outputText || '');
    updateNerdChatStats(data.statsForNerds || {
      type: 'chat',
      request: safePayload,
      response: {
        topic: data.topic || null,
        slug: data.slug || null,
        usage: data.usage || null,
        model: data.model || null,
        qualityReport: data.styleInfo?.qualityReport || null,
      },
    });

    const promptTk = data.usage?.prompt_tokens ?? 0;
    const completionTk = data.usage?.completion_tokens ?? 0;
    const totalTk = promptTk + completionTk;

    setStatus(
      statusEl,
      `สำเร็จ — in: ${formatNumber(promptTk)}  out: ${formatNumber(completionTk)}  รวม: ${formatNumber(totalTk)} tokens`,
      { type: 'success' },
    );
  } catch (error) {
    refreshOutputPreview('');
    updateNerdChatStats({
      type: 'chat',
      error: error.message || String(error),
      request: safePayload,
    });
    setStatus(statusEl, error.message || String(error), { type: 'error' });
  } finally {
    sendBtn.disabled = false;
    consistencyBtn.disabled = false;
    setSkeleton(chatSkeletonTargets, false);
  }
}

async function runConsistencyCheck() {
  setStatus(statusEl, UI_STRINGS.loadingConsistency, { loading: true });
  consistencyBtn.disabled = true;
  sendBtn.disabled = true;
  setSkeleton(chatSkeletonTargets, true);

  const payload = {
    ...buildChatPayload(),
    runs: 5,
    similarityThreshold: 0.72,
  };
  const safePayload = sanitizePayloadForStats(payload);

  if (!ensurePayloadValid(payload)) {
    setStatus(statusEl, UI_STRINGS.missingInput, { type: 'error' });
    updateNerdChatStats({
      type: 'consistency-check',
      error: UI_STRINGS.missingInput,
      request: safePayload,
    });
    consistencyBtn.disabled = false;
    sendBtn.disabled = false;
    setSkeleton(chatSkeletonTargets, false);
    return;
  }

  try {
    const response = await fetch('/api/chat/consistency-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || 'Consistency check failed.');
    }

    const report = [
      '# Consistency Report',
      `- passed: ${data.passed}`,
      `- good_runs: ${data.goodRuns}/${data.runs}`,
      `- pass_target: ${data.passTarget}`,
      `- threshold: ${data.similarityThreshold}`,
      '',
      ...(data.outputs || []).map((item) => [
        `## Run ${item.round}`,
        `- topic: ${item.topic || '-'}`,
        `- slug: ${item.slug || '-'}`,
        `- avg_similarity: ${item.avgSimilarity}`,
        `- quality_ok: ${item.qualityReport?.ok}`,
        '',
        item.text || '',
        '',
      ].join('\n')),
    ].join('\n');

    refreshOutputPreview(report);
    updateNerdChatStats(data.statsForNerds || {
      type: 'consistency-check',
      request: safePayload,
      verdict: {
        passed: data.passed,
        goodRuns: data.goodRuns,
        runs: data.runs,
        passTarget: data.passTarget,
        similarityThreshold: data.similarityThreshold,
        similarityMatrix: data.similarityMatrix || [],
      },
      usageTotals: {},
    });

    const ut = data.statsForNerds?.usageTotals || data.usageTotals || {};
    const cPromptTk = ut.promptTokens || 0;
    const cCompletionTk = ut.completionTokens || 0;
    const cTotalTk = ut.totalTokens || (cPromptTk + cCompletionTk);
    const tokenInfo = cTotalTk > 0 ? ` — in: ${formatNumber(cPromptTk)}  out: ${formatNumber(cCompletionTk)}  รวม: ${formatNumber(cTotalTk)} tokens` : '';

    setStatus(
      statusEl,
      data.passed
        ? `ผ่านเกณฑ์ (${data.goodRuns}/${data.runs})${tokenInfo}`
        : `ยังไม่ผ่านเกณฑ์ (${data.goodRuns}/${data.runs})${tokenInfo}`,
      { type: data.passed ? 'success' : 'error' },
    );
  } catch (error) {
    updateNerdChatStats({
      type: 'consistency-check',
      error: error.message || String(error),
      request: safePayload,
    });
    setStatus(statusEl, error.message || String(error), { type: 'error' });
  } finally {
    consistencyBtn.disabled = false;
    sendBtn.disabled = false;
    setSkeleton(chatSkeletonTargets, false);
  }
}

// Track active preset chips
const activePresetKeys = new Set();

function composePresetText() {
  // Recompose from active presets — base rules once, then style goals
  const parts = [];
  const styleGoals = [];
  let hasStandalone = false;

  activePresetKeys.forEach((key) => {
    const preset = extraSystemPresets[key];
    if (!preset) return;
    if (preset.standalone) {
      hasStandalone = true;
      parts.push(preset.text);
    } else {
      styleGoals.push(preset.text);
    }
  });

  // Add base rules once if any non-standalone presets are active
  if (styleGoals.length > 0) {
    parts.push(presetBaseRules);
    parts.push(styleGoals.join('\n'));
  }

  return parts.join('\n\n');
}

function addPresetChip(presetKey) {
  const preset = extraSystemPresets[presetKey];
  if (!preset || activePresetKeys.has(presetKey)) return;

  activePresetKeys.add(presetKey);

  // Get the label from the select option
  const option = extraPresetInput.querySelector(`option[value="${presetKey}"]`);
  const label = option ? option.textContent : presetKey;

  // Create chip
  const chip = document.createElement('span');
  chip.className = 'preset-chip';
  chip.dataset.presetKey = presetKey;
  chip.innerHTML = `${escapeHtml(label)}<button type="button" class="chip-remove" title="ลบ">&times;</button>`;

  chip.querySelector('.chip-remove').addEventListener('click', () => {
    removePresetChip(presetKey);
  });

  activeChipsEl.appendChild(chip);

  if (presetKey === 'thai_baseline') {
    getOutputLanguageInputs().forEach((input) => {
      input.checked = input.value === 'th';
    });
    refreshOutputLanguageVisualState();
  }

  // Recompose textarea
  systemPromptInput.value = composePresetText();

  // Reset select
  extraPresetInput.value = '';

  refreshInputPreview();
  buildSampleCommands();
  setSampleTab(appState.activeSampleTab);
}

function removePresetChip(presetKey) {
  activePresetKeys.delete(presetKey);

  // Remove chip element
  const chip = activeChipsEl.querySelector(`[data-preset-key="${presetKey}"]`);
  if (chip) chip.remove();

  // Recompose textarea from remaining active presets
  systemPromptInput.value = composePresetText();

  refreshInputPreview();
  buildSampleCommands();
  setSampleTab(appState.activeSampleTab);
}

function setNerdPanel(targetPanel) {
  const nerdTabs = Array.from(document.querySelectorAll('.nerd-tab[data-nerd-panel]'));
  const nerdPanels = Array.from(document.querySelectorAll('.nerd-panel'));

  nerdTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.nerdPanel === targetPanel);
  });

  nerdPanels.forEach((panel) => {
    panel.classList.toggle('active', panel.dataset.panel === targetPanel);
  });
}

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    setTab(tab.dataset.target, tab.dataset.mode);
  });
});

sampleTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    setSampleTab(tab.dataset.sample);
  });
});

[systemPromptInput, userPromptInput].forEach((input) => {
  input.addEventListener('input', () => {
    refreshInputPreview();
    buildSampleCommands();
    setSampleTab(appState.activeSampleTab);
  });
});

[
  styleFilePathInput,
  modelInput,
  temperatureInput,
  maxTokensInput,
  styleModeInput,
  styleBudgetModeInput,
  consistencyModeInput,
].forEach((input) => {
  input.addEventListener('input', () => {
    buildSampleCommands();
    setSampleTab(appState.activeSampleTab);
  });
});

useTrainedStyleInput.addEventListener('change', () => {
  buildSampleCommands();
  setSampleTab(appState.activeSampleTab);
});

styleForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  await trainStyle();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await sendChat();
});

// Auto-insert preset on select change
extraPresetInput.addEventListener('change', () => {
  const key = extraPresetInput.value;
  if (key) addPresetChip(key);
});

temperatureInput.addEventListener('input', () => {
  temperatureValueEl.textContent = parseFloat(temperatureInput.value).toFixed(2);
});

loadCurrentBtn.addEventListener('click', loadCurrentStyle);
consistencyBtn.addEventListener('click', runConsistencyCheck);

clearCacheBtn.addEventListener('click', async () => {
  if (!confirm('ลบแคชทั้งหมด (memory + disk)?\nต้องเทรนใหม่หลังจากลบ')) return;
  clearCacheBtn.disabled = true;
  try {
    const response = await fetch('/api/style/cache', { method: 'DELETE' });
    const data = await response.json();
    applyStyleResult(null);
    setStatus(styleStatusEl, data.message || 'ลบแคชแล้ว', { type: 'success' });
  } catch (error) {
    setStatus(styleStatusEl, error.message || 'ลบแคชไม่สำเร็จ', { type: 'error' });
  } finally {
    clearCacheBtn.disabled = false;
  }
});

copyIncidentPromptBtn.addEventListener('click', async () => {
  await copyText(appState.currentPrompts.incident_status, styleStatusEl, 'คัดลอก incident prompt แล้ว');
});

copyFeaturePromptBtn.addEventListener('click', async () => {
  await copyText(appState.currentPrompts.feature_promo, styleStatusEl, 'คัดลอก feature prompt แล้ว');
});

if (copyGeneralPromptBtn) {
  copyGeneralPromptBtn.addEventListener('click', async () => {
    await copyText(appState.currentPrompts.general_update, styleStatusEl, 'คัดลอก general prompt แล้ว');
  });
}

if (copyCommunityPromptBtn) {
  copyCommunityPromptBtn.addEventListener('click', async () => {
    await copyText(appState.currentPrompts.community_engagement, styleStatusEl, 'คัดลอก community prompt แล้ว');
  });
}

copyActiveSampleBtn.addEventListener('click', async () => {
  await copyText(appState.sampleCommands[appState.activeSampleTab], styleStatusEl, 'คัดลอกตัวอย่าง cURL แล้ว');
});

copyOutputBtn.addEventListener('click', async () => {
  await copyText(appState.lastOutputText, statusEl, 'คัดลอกเอาต์พุตแล้ว');
});

copyNerdChatBtn.addEventListener('click', async () => {
  await copyText(appState.nerdChatRaw, statusEl, 'คัดลอก Chat Stats แล้ว');
});

copyNerdTrainBtn.addEventListener('click', async () => {
  await copyText(appState.nerdTrainRaw, styleStatusEl, 'คัดลอก Training Stats แล้ว');
});

modalCloseBtn.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (event) => {
  if (event.target === modalOverlay) {
    closeModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && modalOverlay.classList.contains('is-open')) {
    closeModal();
  }
});

modalTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    setModalTab(tab.dataset.modalMode);
  });
});

modalCopyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(appState.modal.currentRawText || '');
    modalCopyBtn.textContent = 'คัดลอกแล้ว';
    setTimeout(() => {
      modalCopyBtn.textContent = 'คัดลอก';
    }, 1500);
  } catch (error) {
    modalCopyBtn.textContent = 'ล้มเหลว';
    setTimeout(() => {
      modalCopyBtn.textContent = 'คัดลอก';
    }, 1500);
  }
});

document.querySelectorAll('.full-btn[data-fullview]').forEach((button) => {
  button.addEventListener('click', () => {
    openModal(button.dataset.fullview);
  });
});

const curlToggle = document.getElementById('curlToggle');
const curlBody = document.getElementById('curlBody');
const curlArrow = document.getElementById('curlArrow');
const nerdToggle = document.getElementById('nerdToggle');
const nerdBody = document.getElementById('nerdBody');
const nerdArrow = document.getElementById('nerdArrow');

curlToggle.addEventListener('click', () => {
  const isOpen = !curlBody.hidden;
  curlBody.hidden = isOpen;
  curlArrow.classList.toggle('is-open', !isOpen);
});

nerdToggle.addEventListener('click', () => {
  const isOpen = !nerdBody.hidden;
  nerdBody.hidden = isOpen;
  nerdArrow.classList.toggle('is-open', !isOpen);
});

document.querySelectorAll('.nerd-tab[data-nerd-panel]').forEach((tab) => {
  tab.addEventListener('click', () => {
    setNerdPanel(tab.dataset.nerdPanel);
  });
});

if (useAIAnalysisInput) {
  useAIAnalysisInput.checked = true;
  useAIAnalysisInput.disabled = true;
}
if (aiModelRow) {
  aiModelRow.hidden = false;
}

async function loadSavedChatStats() {
  try {
    const res = await fetch('/api/chat/stats');
    if (res.ok) {
      const data = await res.json();
      if (data?.empty) {
        updateNerdChatStats(null);
        return;
      }
      updateNerdChatStats(data);
      return;
    }
  } catch (e) {}
  updateNerdChatStats(null);
}

function renderPresetOptionsLegacyMojibake() {
  if (!extraPresetInput) {
    return;
  }

  const currentValue = extraPresetInput.value;
  const optionsHtml = [
    '<option value="" selected>เลือก preset เพิ่ม...</option>',
    ...getPromptPresetEntries().map(([key, preset]) => (
      `<option value="${escapeHtml(key)}">${escapeHtml(preset.label || key)}</option>`
    )),
  ].join('');

  extraPresetInput.innerHTML = optionsHtml;
  extraPresetInput.value = currentValue && extraSystemPresets[currentValue] ? currentValue : '';
}

function repairStaticThaiText() {
  const replacements = [
    ['main .subtitle', 'เทรนสไตล์จาก Discord JSON แล้วทดสอบ Markdown input/output กับ OpenRouter ได้ในหน้าเดียว'],
    ['#trainer-section .section-title h2', 'เทรนสไตล์'],
    ['label[for="styleFilePath"]', 'Training JSON file path (ไฟล์เทรน)'],
    ['#loadCurrentBtn', 'โหลดแคชล่าสุด'],
    ['#clearCacheBtn', 'ลบแคช'],
    ['#chat-section .section-title h2', 'ทดสอบแชต'],
    ['label[for="systemPrompt"]', 'คำสั่งเพิ่มเติม (Extra System Prompt)'],
    ['label[for="userPrompt"]', 'ข้อความจากผู้ใช้'],
    ['#sendBtn', 'ส่งไป OpenRouter'],
    ['#consistencyBtn', 'ทดสอบความสม่ำเสมอ 5 รอบ'],
    ['#inputRaw', 'ยังไม่มีอินพุต'],
    ['#outputRaw', 'ยังไม่มีเอาต์พุต'],
  ];

  replacements.forEach(([selector, text]) => {
    const element = document.querySelector(selector);
    if (element) {
      element.textContent = text;
    }
  });
}

async function bootstrapApp() {
  await loadPromptConfig();
  repairStaticThaiText();
  refreshInputPreview();
  refreshOutputPreview('');
  refreshPromptPreviews();
  updateStyleStats(null);
  updateNerdTrainStats(null);
  buildSampleCommands();
  setTab('input', 'raw');
  setTab('output', 'raw');
  setTab('incident-prompt', 'raw');
  setTab('feature-prompt', 'raw');
  setTab('general-prompt', 'raw');
  setTab('community-prompt', 'raw');
  setSampleTab('backend_all_in_one');
  await loadSavedChatStats();
  await loadCurrentStyle();
}

bootstrapApp();
