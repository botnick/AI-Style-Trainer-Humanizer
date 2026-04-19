const {
  DEFAULT_OUTPUT_LANGUAGE,
  getOutputLanguageMeta,
  STYLE_MODE_LABELS,
} = require('./promptConfig');

const ZERO_PROFILE = Object.freeze({
  sampleSize: 0,
  avgChars: 0,
  medianChars: 0,
  mentionRate: 0,
  headingRate: 0,
  bulletRate: 0,
  emojiRate: 0,
});

function uniqueList(values, limit = 6) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => String(value || '').trim())
        .filter(Boolean),
    ),
  ).slice(0, limit);
}

function createBlock(id, title, lines) {
  const body = Array.isArray(lines)
    ? lines.filter(Boolean).join('\n')
    : String(lines || '').trim();

  if (!body) {
    return null;
  }

  return {
    id,
    title,
    body,
  };
}

function stringifyPromptBlocks(blocks) {
  return (Array.isArray(blocks) ? blocks : [])
    .filter(Boolean)
    .map((block) => `# ${block.title}\n${block.body}`)
    .join('\n\n');
}

function resolveProfile(profile) {
  return profile && typeof profile === 'object'
    ? { ...ZERO_PROFILE, ...profile }
    : { ...ZERO_PROFILE };
}

function translationDisclosureRequired(outputLanguage) {
  const lang = getOutputLanguageMeta(outputLanguage);
  return Boolean(lang?.requireTranslationDisclosure);
}

function getTranslationDisclosureLine(outputLanguage) {
  const lang = getOutputLanguageMeta(outputLanguage);
  return String(lang?.translationDisclosure || '').trim();
}

function isTranslationDisclosurePattern(value) {
  const text = String(value || '').toLowerCase();
  return /translated by ai|adapted by ai|translated & adapted by ai|แปลโดย ai|ดัดแปลงโดย ai|由 ai 翻译|aiにより翻訳|ai가 번역|ໂດຍ ai/.test(text);
}

function buildRoleBlock({ brandContext = {}, outputLanguage = DEFAULT_OUTPUT_LANGUAGE }) {
  const lang = getOutputLanguageMeta(outputLanguage);
  const brandName = brandContext.guildName || brandContext.channelName || 'the brand';
  const channelName = brandContext.channelName || 'announcement';
  return createBlock('role', 'Role', [
    `You are the in-house copywriter for "${brandName}".`,
    `Primary channel: ${channelName}. Audience: existing users/customers.`,
    `Write in ${lang.label}. Output only the final content in Markdown.`,
  ]);
}

function buildCoreBrandRulesBlock({ brandContext = {} }) {
  return createBlock('core_brand_rules', 'Core Brand Rules', [
    'The training file is the source of truth for tone, pacing, sentence feel, and brand texture.',
    'User-provided facts control the content. The file-derived brand voice controls the sound.',
    'Examples are for style only. Never copy brand names, server/node IDs, URLs, product names, or facts from examples unless the user explicitly provided them.',
    brandContext.guildName
      ? `Do not introduce "${brandContext.guildName}" unless it is explicitly requested or already present in the user facts.`
      : '',
    'Never invent causes, compensation terms, dates, times, numbers, or recovery details that are not in the user prompt.',
    'If the user brief is vague, stay generic and factual. Do not pad with fake specifics.',
  ]);
}

function buildAntiAiHumanizerBlock({
  outputLanguage = DEFAULT_OUTPUT_LANGUAGE,
  styleGuide = null,
}) {
  const requiresDisclosure = translationDisclosureRequired(outputLanguage);
  const disclosureLine = getTranslationDisclosureLine(outputLanguage);
  const forbiddenPatterns = uniqueList(styleGuide?.forbiddenPatterns, 8)
    .filter((pattern) => !(requiresDisclosure && isTranslationDisclosurePattern(pattern)));
  const lines = [
    'The writing must feel like it came from a real human on the team, not from an AI assistant.',
    requiresDisclosure
      ? 'Do not mention AI/prompting/analysis inside the body. Keep transparency in one short disclosure footer only.'
      : 'Never mention AI, translation, prompting, analysis, or the writing process.',
    requiresDisclosure
      ? 'Never output self-referential phrases like "as an AI" or long process explanations.'
      : 'Never output phrases like "as an AI", "translated by AI", "adapted by AI", or equivalent wording in any language.',
    'Avoid textbook transitions, essay-like padding, stiff summaries, or overly polished corporate filler.',
    'Prefer natural sentence length variation, soft cadence, and human imperfections when they fit the trained style.',
    'Do not sound generic, over-explanatory, or emotionally exaggerated beyond what the file supports.',
  ];

  if (requiresDisclosure && disclosureLine) {
    lines.push(`Required transparency footer (exactly once, final line): "${disclosureLine}"`);
  }

  if (outputLanguage === 'th') {
    lines.push('Thai output must feel natively Thai: smooth, warm, natural, and never like translated or robotic Thai.');
    lines.push('Do not overuse formal Thai filler, rigid transition phrases, or essay-style endings unless the file clearly uses them.');
    lines.push('Use Thai politeness particles and sentence endings in a way that sounds like real Thai team communication, not scripted template Thai.');
  }

  if (styleGuide?.naturalImperfections) {
    lines.push(`Natural texture to preserve: ${styleGuide.naturalImperfections}`);
  }
  if (styleGuide?.sentenceRhythm) {
    lines.push(`Sentence rhythm to preserve: ${styleGuide.sentenceRhythm}`);
  }
  if (forbiddenPatterns.length) {
    lines.push(`Patterns that must not appear: ${forbiddenPatterns.join(' | ')}`);
  }

  return createBlock('anti_ai_humanizer_rules', 'Anti-AI Humanizer Rules', lines);
}

function buildLanguageRulesBlock({ outputLanguage = DEFAULT_OUTPUT_LANGUAGE }) {
  const lang = getOutputLanguageMeta(outputLanguage);
  const requiresDisclosure = translationDisclosureRequired(outputLanguage);
  const disclosureLine = getTranslationDisclosureLine(outputLanguage);
  const lines = [
    lang.directive,
    lang.nativeHint,
    'Culturally adapt humor, idioms, rhythm, and politeness. Never translate word-for-word.',
    'If a Thai joke/slang/reference will confuse target readers, rewrite it into a culturally equivalent native expression.',
    requiresDisclosure && disclosureLine
      ? `Append one transparent translation footer as the last line: "${disclosureLine}".`
      : 'Do not append notes such as "translated by AI", "adapted by AI", "as an AI", or any equivalent disclosure.',
  ];
  return createBlock('language_rules', 'Language Rules', lines);
}

function buildPersonaRulesBlock({
  persona = 'incident_status',
  profile = ZERO_PROFILE,
  commonPatterns = {},
  styleGuide = null,
}) {
  const safeProfile = resolveProfile(profile);
  const structure = commonPatterns?.structures?.[persona] || {};
  const openings = uniqueList(commonPatterns?.greetings?.[persona], 3);
  const closings = uniqueList(commonPatterns?.closings?.[persona], 3);
  const personaNotes = styleGuide?.personaNotes?.[persona];
  const traits = [];

  if (structure.hasHeadings) traits.push('uses headings');
  if (structure.hasBullets) traits.push('uses bullet points');
  if (structure.hasEmoji) traits.push('uses emoji');
  if (structure.hasMentions) traits.push('uses mentions when needed');

  const lines = [
    `Mode: ${STYLE_MODE_LABELS[persona] || persona}.`,
    safeProfile.sampleSize > 0
      ? `Typical length from the file: avg ${safeProfile.avgChars} chars, median ${safeProfile.medianChars} chars.`
      : 'No file-specific length signal is available, so keep the response concise and practical.',
    structure.flow ? `Typical flow from the file: ${structure.flow}.` : '',
    traits.length ? `Observed format traits: ${traits.join(', ')}.` : '',
    openings.length ? `Recurring openings from the file: ${openings.join(' | ')}` : '',
    closings.length ? `Recurring closings from the file: ${closings.join(' | ')}` : '',
    personaNotes ? `Persona note from style analysis: ${personaNotes}` : '',
  ];

  return createBlock('persona_rules', 'Persona Rules', lines);
}

function buildFileDerivedStyleGuideBlock({
  styleGuide = null,
  commonPatterns = {},
}) {
  if (!styleGuide) {
    return createBlock('file_derived_style_guide', 'File-Derived Style Guide', [
      'No trained style guide is available. Use a neutral, human, brand-safe voice.',
    ]);
  }

  const signaturePhrases = uniqueList(
    styleGuide.signaturePhrases && styleGuide.signaturePhrases.length
      ? styleGuide.signaturePhrases
      : Object.values(commonPatterns?.topPhrases || {}).flat(),
    6,
  );
  const openings = uniqueList(
    styleGuide.openings && styleGuide.openings.length
      ? styleGuide.openings
      : Object.values(commonPatterns?.greetings || {}).flat(),
    6,
  );
  const closings = uniqueList(
    styleGuide.closings && styleGuide.closings.length
      ? styleGuide.closings
      : Object.values(commonPatterns?.closings || {}).flat(),
    6,
  );
  const lines = [
    styleGuide.summary ? `Summary: ${styleGuide.summary}` : '',
    styleGuide.brandVoice ? `Brand voice: ${styleGuide.brandVoice}` : '',
    styleGuide.toneAndMood ? `Tone and mood: ${styleGuide.toneAndMood}` : '',
    styleGuide.vocabularyAndPhrasing ? `Vocabulary and phrasing: ${styleGuide.vocabularyAndPhrasing}` : '',
    styleGuide.formalityAndParticles ? `Formality and particles/register: ${styleGuide.formalityAndParticles}` : '',
    styleGuide.formattingHabits ? `Formatting habits: ${styleGuide.formattingHabits}` : '',
    styleGuide.structureAndFlow ? `Structure and flow: ${styleGuide.structureAndFlow}` : '',
    styleGuide.personality ? `Personality signal: ${styleGuide.personality}` : '',
    styleGuide.lengthPreference ? `Length preference: ${styleGuide.lengthPreference}` : '',
    styleGuide.emojiUsage ? `Emoji usage: ${styleGuide.emojiUsage}` : '',
    styleGuide.mentionUsage ? `Mention usage: ${styleGuide.mentionUsage}` : '',
    styleGuide.headingUsage ? `Heading usage: ${styleGuide.headingUsage}` : '',
    signaturePhrases.length ? `Signature phrases from the file: ${signaturePhrases.join(' | ')}` : '',
    openings.length ? `Openings to echo naturally: ${openings.join(' | ')}` : '',
    closings.length ? `Closings to echo naturally: ${closings.join(' | ')}` : '',
  ];

  return createBlock('file_derived_style_guide', 'File-Derived Style Guide', lines);
}

function buildRuntimeSoftModifierBlock({ extraSystemPrompt = '' }) {
  const value = String(extraSystemPrompt || '').trim();
  if (!value) {
    return null;
  }

  return createBlock('runtime_soft_modifiers', 'Runtime Soft Modifiers', [
    'Apply these only if they do not conflict with the file-derived brand voice or the user-provided facts.',
    value,
  ]);
}

function buildFactsBlock({ factBlock = {} }) {
  const explicitFacts = uniqueList(factBlock.explicitFacts, 10);
  const identifiers = uniqueList(factBlock.identifiers, 6);
  const times = uniqueList(factBlock.times, 6);
  const dates = uniqueList(factBlock.dates, 6);
  const urls = uniqueList(factBlock.urls, 6);

  const lines = [
    explicitFacts.length ? explicitFacts.map((item) => `- ${item}`).join('\n') : '',
    identifiers.length ? `Identifiers: ${identifiers.join(', ')}` : '',
    times.length ? `Times: ${times.join(', ')}` : '',
    dates.length ? `Dates: ${dates.join(', ')}` : '',
    urls.length ? `URLs: ${urls.join(', ')}` : '',
    !explicitFacts.length && !identifiers.length && !times.length && !dates.length && !urls.length
      ? '(No user-provided facts.)'
      : '',
  ];

  return createBlock('facts', 'Facts', lines);
}

function buildFewShotExamplesBlock({ examples = [] }) {
  const normalized = Array.isArray(examples) ? examples : [];
  if (!normalized.length) {
    return createBlock('few_shot_examples', 'Few-Shot Examples', '(none)');
  }

  return createBlock(
    'few_shot_examples',
    'Few-Shot Examples',
    normalized.map((example, index) => `${index + 1}. ${String(example.text || '').trim()}`).join('\n'),
  );
}

function buildOutputContractBlock({
  includeTopicAndSlug = true,
  outputLanguage = DEFAULT_OUTPUT_LANGUAGE,
}) {
  const lang = getOutputLanguageMeta(outputLanguage);
  const requiresDisclosure = translationDisclosureRequired(outputLanguage);
  const disclosureLine = getTranslationDisclosureLine(outputLanguage);
  if (!includeTopicAndSlug) {
    return createBlock('output_contract', 'Output Contract', [
      `Return only the ${lang.label} announcement body in Markdown.`,
      'Do not add notes, explanations, or metadata outside the content itself.',
      requiresDisclosure && disclosureLine
        ? `Final line must be exactly: "${disclosureLine}".`
        : '',
    ]);
  }

  return createBlock('output_contract', 'Output Contract', [
    `Topic: <${lang.label} title>`,
    'Slug: <ascii-hyphen-slug>',
    '',
    '<announcement body>',
    '',
    'Topic must be concise and factual. Slug must be lowercase ASCII. Body must use verified facts only.',
    requiresDisclosure && disclosureLine
      ? `After the body, append one final disclosure line exactly: "${disclosureLine}".`
      : '',
  ]);
}

function buildFinalInstructionBlock({
  outputLanguage = DEFAULT_OUTPUT_LANGUAGE,
  trained = true,
}) {
  const lang = getOutputLanguageMeta(outputLanguage);
  const requiresDisclosure = translationDisclosureRequired(outputLanguage);
  const disclosureLine = getTranslationDisclosureLine(outputLanguage);
  return createBlock('final_instruction', 'Final Instruction', [
    `Write one ${lang.label} announcement now.`,
    trained
      ? 'The file-derived brand voice is the top priority for tone, rhythm, and sentence feel.'
      : 'No trained file is available, so keep the voice neutral, human, and brand-safe.',
    'Use only the user-provided facts for the actual content.',
    'If runtime modifiers conflict with the file-derived brand voice, ignore the conflicting part.',
    requiresDisclosure && disclosureLine
      ? `Return only the final announcement and end with this exact disclosure line: "${disclosureLine}".`
      : 'Return only the final announcement. Never reveal or hint at AI involvement.',
  ]);
}

function buildPromptBlocks({
  brandContext = {},
  outputLanguage = DEFAULT_OUTPUT_LANGUAGE,
  persona = 'incident_status',
  profile = ZERO_PROFILE,
  commonPatterns = {},
  styleGuide = null,
  factBlock = {},
  examples = [],
  includeTopicAndSlug = true,
  extraSystemPrompt = '',
  trained = true,
}) {
  return [
    buildRoleBlock({ brandContext, outputLanguage }),
    buildCoreBrandRulesBlock({ brandContext }),
    buildAntiAiHumanizerBlock({ outputLanguage, styleGuide }),
    buildLanguageRulesBlock({ outputLanguage }),
    buildPersonaRulesBlock({ persona, profile, commonPatterns, styleGuide }),
    buildFileDerivedStyleGuideBlock({ styleGuide, commonPatterns }),
    buildRuntimeSoftModifierBlock({ extraSystemPrompt }),
    buildFactsBlock({ factBlock }),
    buildFewShotExamplesBlock({ examples }),
    buildOutputContractBlock({ includeTopicAndSlug, outputLanguage }),
    buildFinalInstructionBlock({ outputLanguage, trained }),
  ].filter(Boolean);
}

module.exports = {
  ZERO_PROFILE,
  buildPromptBlocks,
  stringifyPromptBlocks,
};
