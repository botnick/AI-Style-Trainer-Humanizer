const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const {
  STYLE_MODES,
  STYLE_BUDGET_MODES,
  CONSISTENCY_MODES,
  LANGUAGE_NAMES,
  DEFAULT_OUTPUT_LANGUAGE,
  getOutputLanguageMeta,
} = require('./promptConfig');
const {
  buildPromptBlocks,
  stringifyPromptBlocks,
  ZERO_PROFILE,
} = require('./promptComposer');

const CANONICAL_PERSONAS = Object.freeze(
  STYLE_MODES.filter((mode) => mode !== 'auto'),
);

const DEFAULT_BUDGET_CONFIG = Object.freeze({
  quality: {
    examples: 5,
    maxExampleChars: 220,
    includeChecklist: true,
  },
  balanced: {
    examples: 3,
    maxExampleChars: 160,
    includeChecklist: true,
  },
  lean: {
    examples: 2,
    maxExampleChars: 100,
    includeChecklist: false,
  },
});

const STYLE_GUIDE_SCHEMA = Object.freeze({
  summary: 'short Thai summary',
  brandVoice: 'Thai description',
  toneAndMood: 'Thai description',
  vocabularyAndPhrasing: 'Thai description',
  sentenceRhythm: 'Thai description',
  formalityAndParticles: 'Thai description',
  formattingHabits: 'Thai description',
  structureAndFlow: 'Thai description',
  personality: 'Thai description',
  naturalImperfections: 'Thai description',
  emojiUsage: 'Thai description',
  mentionUsage: 'Thai description',
  headingUsage: 'Thai description',
  lengthPreference: 'Thai description',
  signaturePhrases: ['phrase 1', 'phrase 2'],
  openings: ['opening 1', 'opening 2'],
  closings: ['closing 1', 'closing 2'],
  forbiddenPatterns: ['pattern 1', 'pattern 2'],
  personaNotes: {
    incident_status: 'Thai description',
    feature_promo: 'Thai description',
    general_update: 'Thai description',
    community_engagement: 'Thai description',
  },
});

const STYLE_ANALYSIS_CHUNK_CONFIG = Object.freeze({
  maxCharsPerChunk: 6000,
  maxRecordsPerChunk: 20,
});

const PERSONA_CLASSIFIER_CONFIG = Object.freeze({
  batchSize: 18,
  retryAttempts: 2,
  fallbackRatioThreshold: 0.4,
});

const STOP_TOKENS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'you',
  'your',
  'our',
  'are',
  'was',
  'were',
  'will',
  'ได้',
  'แล้ว',
  'และ',
  'ของ',
  'ที่',
  'ใน',
  'ให้',
  'จาก',
  'ทาง',
  'ครับ',
  'ค่ะ',
  'นะ',
  'เรา',
  'คุณ',
]);

function findDefaultTrainingFile(cwd) {
  let files = [];
  try {
    files = fs.readdirSync(cwd);
  } catch {
    return null;
  }

  const exact = files.find(
    (name) =>
      name.endsWith('.json')
      && name.includes('announcement')
      && name.includes('[1192348648995045397]'),
  );
  if (exact) {
    return path.join(cwd, exact);
  }

  const candidate = files.find(
    (name) => name.endsWith('.json') && name.toLowerCase().includes('announcement'),
  );
  if (candidate) {
    return path.join(cwd, candidate);
  }

  const firstJson = files.find((name) => name.endsWith('.json'));
  if (firstJson) {
    return path.join(cwd, firstJson);
  }

  return null;
}

function hashContent(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function normalizeWhitespace(value) {
  return String(value || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isMentionOnlyLine(line) {
  return /^(\|\|)?(@everyone|@here|<@!?&?\d+>|@member)(\|\|)?$/i.test(line.trim());
}

function isUrlOnlyLine(line) {
  return /^https?:\/\/\S+$/i.test(line.trim());
}

function isSymbolOnlyLine(line) {
  const trimmed = line.trim();
  if (!trimmed) {
    return false;
  }
  if (/[A-Za-z0-9\u0E00-\u0E7F]/.test(trimmed)) {
    return false;
  }
  return true;
}

function isEmojiSpamLine(line) {
  const trimmed = line.trim();
  if (!trimmed) {
    return false;
  }
  const emojiTokenPattern = /(?::[A-Za-z0-9_+-]+:|[\p{Extended_Pictographic}])/gu;
  const emojiTokens = trimmed.match(emojiTokenPattern) || [];
  if (emojiTokens.length < 4) {
    return false;
  }
  const remainder = trimmed.replace(emojiTokenPattern, '').replace(/\s+/g, '');
  const uniqueTokenCount = new Set(emojiTokens.map((item) => item.toLowerCase())).size;
  return uniqueTokenCount <= 2 && remainder.length <= 2;
}

function extractEmbedText(embeds) {
  if (!Array.isArray(embeds) || !embeds.length) {
    return '';
  }
  const parts = [];
  for (const embed of embeds) {
    const segments = [embed.title, embed.description].filter(Boolean);
    if (segments.length) {
      parts.push(segments.join(' - '));
    }
  }
  return parts.join('\n');
}

function extractAttachmentInfo(attachments) {
  if (!Array.isArray(attachments) || !attachments.length) {
    return '';
  }
  return attachments
    .map((att) => att.fileName || '')
    .filter(Boolean)
    .map((name) => `[attachment: ${name}]`)
    .join(' ');
}

function cleanMessageContent(content, options = {}) {
  const embedText = options.embedText || '';
  const attachmentText = options.attachmentText || '';

  const source = String(content || '').replace(/\r\n/g, '\n');
  const lines = source.split('\n');
  const droppedReasons = {
    mention_only: 0,
    url_only: 0,
    symbol_only: 0,
    emoji_spam: 0,
  };
  const cleanedLines = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      cleanedLines.push('');
      continue;
    }
    if (isMentionOnlyLine(trimmed)) {
      droppedReasons.mention_only += 1;
      continue;
    }
    if (isUrlOnlyLine(trimmed)) {
      droppedReasons.url_only += 1;
      continue;
    }
    if (isEmojiSpamLine(trimmed)) {
      droppedReasons.emoji_spam += 1;
      continue;
    }
    if (isSymbolOnlyLine(trimmed)) {
      droppedReasons.symbol_only += 1;
      continue;
    }
    cleanedLines.push(trimmed.replace(/[ \t]+/g, ' '));
  }

  const combinedParts = [cleanedLines.join('\n')];
  if (embedText) {
    combinedParts.push(embedText);
  }
  if (attachmentText) {
    combinedParts.push(attachmentText);
  }

  return {
    text: normalizeWhitespace(combinedParts.join('\n')),
    droppedReasons,
  };
}

function fallbackIntentSignals(text) {
  const source = normalizeWhitespace(text);
  const factCount = (source.match(/https?:\/\/|BK-\d+|\d{1,2}:\d{2}|\d{4}-\d{2}-\d{2}/g) || []).length;
  const lineCount = source ? source.split(/\r?\n/g).filter(Boolean).length : 0;
  return {
    factCount,
    lineCount,
    length: source.length,
  };
}

function classifyMessagePersona(text) {
  const signals = fallbackIntentSignals(text);
  if (signals.factCount >= 2 && signals.length <= 260) {
    return { persona: 'incident_status', source: 'fallback' };
  }
  if (signals.lineCount >= 3 || signals.length >= 280) {
    return { persona: 'feature_promo', source: 'fallback' };
  }
  if (signals.length <= 90) {
    return { persona: 'general_update', source: 'fallback' };
  }
  return { persona: 'community_engagement', source: 'fallback' };
}

function normalizePersonaName(value) {
  const source = String(value || '')
    .trim()
    .toLowerCase();
  if (!source) {
    return '';
  }

  const compact = source
    .replace(/[\s-]+/g, '_')
    .replace(/[^\w]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (CANONICAL_PERSONAS.includes(compact)) {
    return compact;
  }

  const aliasMap = {
    incident: 'incident_status',
    incidentstatus: 'incident_status',
    incident_update: 'incident_status',
    outage: 'incident_status',
    status: 'incident_status',
    feature: 'feature_promo',
    promo: 'feature_promo',
    featurepromo: 'feature_promo',
    feature_launch: 'feature_promo',
    launch: 'feature_promo',
    general: 'general_update',
    update: 'general_update',
    announcement: 'general_update',
    community: 'community_engagement',
    engagement: 'community_engagement',
    thanks: 'community_engagement',
    thankyou: 'community_engagement',
  };
  if (aliasMap[compact]) {
    return aliasMap[compact];
  }

  const noUnderscore = compact.replace(/_/g, '');
  if (aliasMap[noUnderscore]) {
    return aliasMap[noUnderscore];
  }

  return '';
}

function readPersonaRecordId(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return '';
  }
  const candidates = [
    item.id,
    item.messageId,
    item.message_id,
    item.recordId,
    item.record_id,
    item.key,
  ];
  for (const candidate of candidates) {
    const value = String(candidate || '').trim();
    if (value) {
      return value;
    }
  }
  return '';
}

function readPersonaLabel(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return '';
  }
  const candidates = [
    item.persona,
    item.label,
    item.intent,
    item.category,
    item.type,
  ];
  for (const candidate of candidates) {
    const normalized = normalizePersonaName(candidate);
    if (normalized) {
      return normalized;
    }
  }
  return '';
}

function collectPersonaAssignmentsFromArray(items) {
  const assignments = new Map();
  if (!Array.isArray(items)) {
    return assignments;
  }

  for (const item of items) {
    const id = readPersonaRecordId(item);
    const persona = readPersonaLabel(item);
    if (!id || !persona) {
      continue;
    }
    assignments.set(String(id), persona);
  }
  return assignments;
}

function collectPersonaAssignmentsFromObject(obj) {
  const assignments = new Map();
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return assignments;
  }

  const arrayFields = ['assignments', 'results', 'data', 'items', 'messages', 'classification'];
  for (const field of arrayFields) {
    const fromArray = collectPersonaAssignmentsFromArray(obj[field]);
    for (const [id, persona] of fromArray.entries()) {
      assignments.set(id, persona);
    }
  }

  if (assignments.size) {
    return assignments;
  }

  for (const [key, value] of Object.entries(obj)) {
    const id = String(key || '').trim();
    const persona = normalizePersonaName(value);
    if (!id || !persona) {
      continue;
    }
    assignments.set(id, persona);
  }
  return assignments;
}

function parsePersonaAssignmentsFromJson(rawText) {
  const arrayParsed = extractJsonArray(rawText);
  if (Array.isArray(arrayParsed)) {
    const assignments = collectPersonaAssignmentsFromArray(arrayParsed);
    if (assignments.size) {
      return assignments;
    }
  }

  const objectParsed = extractJsonObject(rawText);
  if (objectParsed && typeof objectParsed === 'object') {
    const assignments = collectPersonaAssignmentsFromObject(objectParsed);
    if (assignments.size) {
      return assignments;
    }
  }

  return new Map();
}

function repairPersonaAssignmentsFromText(rawText) {
  const source = String(rawText || '');
  if (!source.trim()) {
    return new Map();
  }

  const assignments = new Map();
  const objectChunks = source.match(/\{[^{}]{0,400}\}/g) || [];
  for (const chunk of objectChunks) {
    const idMatch = chunk.match(/["']?(?:id|message[_ ]?id|record[_ ]?id|key)["']?\s*[:=]\s*["']?([A-Za-z0-9_-]+)["']?/i);
    const personaMatch = chunk.match(/["']?(?:persona|label|intent|category|type)["']?\s*[:=]\s*["']?([A-Za-z0-9_\-\s]+)["']?/i);
    const id = String(idMatch?.[1] || '').trim();
    const persona = normalizePersonaName(personaMatch?.[1] || '');
    if (!id || !persona) {
      continue;
    }
    assignments.set(id, persona);
  }

  const pairMatches = source.matchAll(/([A-Za-z0-9_-]{1,80})\s*(?:->|=>|:)\s*(incident_status|feature_promo|general_update|community_engagement|incident|feature|general|community|engagement|promo|status|update)/gi);
  for (const match of pairMatches) {
    const id = String(match?.[1] || '').trim();
    const persona = normalizePersonaName(match?.[2] || '');
    if (!id || !persona) {
      continue;
    }
    assignments.set(id, persona);
  }

  return assignments;
}

function tokenizeForSearch(text) {
  const source = String(text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ');
  const rawTokens = source.match(/[\p{L}\p{N}\u0E00-\u0E7F-]{2,}/gu) || [];
  return rawTokens.filter((token) => !STOP_TOKENS.has(token));
}

function buildRetrievalIndex(records) {
  const byPersona = {};
  for (const persona of CANONICAL_PERSONAS) {
    byPersona[persona] = [];
  }

  const allDocs = records.map((record) => {
    const tokens = tokenizeForSearch(record.cleanedText);
    const tokenSet = new Set(tokens);
    return {
      ...record,
      tokens,
      tokenSet,
    };
  });

  const df = new Map();
  for (const doc of allDocs) {
    for (const token of doc.tokenSet) {
      df.set(token, (df.get(token) || 0) + 1);
    }
    if (byPersona[doc.persona]) {
      byPersona[doc.persona].push(doc);
    }
  }

  const docCount = allDocs.length || 1;
  const idfMap = new Map();
  for (const [token, count] of df.entries()) {
    idfMap.set(token, Math.log((1 + docCount) / (1 + count)) + 1);
  }

  return {
    allDocs,
    byPersona,
    idfMap,
  };
}

function scoreRecordAgainstQuery(record, queryTokenSet, idfMap) {
  let overlapScore = 0;
  for (const token of queryTokenSet) {
    if (record.tokenSet.has(token)) {
      overlapScore += idfMap.get(token) || 1;
    }
  }

  const qualitySignal = 1 / (1 + Math.max(0, record.cleanedText.length - 500) / 1200);
  const structureSignal = record.hasHeading || record.hasBullets ? 0.08 : 0;
  return overlapScore + qualitySignal + structureSignal;
}

function truncateForPrompt(text, maxChars) {
  const normalized = normalizeWhitespace(text);
  if (normalized.length <= maxChars) {
    return normalized;
  }
  return `${normalized.slice(0, maxChars)}...`;
}

function retrieveFewShotExamples({
  index,
  persona,
  queryText,
  maxSamples,
  maxExampleChars,
}) {
  const docs = index.byPersona[persona] || [];
  const queryTokens = tokenizeForSearch(queryText);
  const queryTokenSet = new Set(queryTokens);

  const scored = docs.map((doc) => ({
    doc,
    score: scoreRecordAgainstQuery(doc, queryTokenSet, index.idfMap, persona),
  }));

  scored.sort((a, b) => b.score - a.score);

  const seen = new Set();
  const output = [];
  for (const entry of scored) {
    const normalized = entry.doc.cleanedText.toLowerCase();
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    output.push({
      id: entry.doc.id,
      text: truncateForPrompt(entry.doc.cleanedText, maxExampleChars),
      score: Number(entry.score.toFixed(4)),
    });
    if (output.length >= maxSamples) {
      break;
    }
  }

  return output;
}

function resolvePersonaFromIndex({
  index,
  queryText,
  fallbackPersona = 'general_update',
}) {
  const queryTokens = tokenizeForSearch(queryText);
  const queryTokenSet = new Set(queryTokens);
  if (!queryTokenSet.size) {
    return {
      persona: fallbackPersona,
      source: 'fallback_default',
      rankedPersonas: [],
      topExampleIds: [],
    };
  }

  const scored = index.allDocs.map((doc) => ({
    doc,
    score: scoreRecordAgainstQuery(doc, queryTokenSet, index.idfMap),
  }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  if (!scored.length) {
    return {
      persona: fallbackPersona,
      source: 'fallback_default',
      rankedPersonas: [],
      topExampleIds: [],
    };
  }

  const aggregate = new Map();
  for (const entry of scored) {
    aggregate.set(entry.doc.persona, (aggregate.get(entry.doc.persona) || 0) + entry.score);
  }

  const rankedPersonas = Array.from(aggregate.entries())
    .map(([persona, score]) => ({ persona, score: Number(score.toFixed(4)) }))
    .sort((a, b) => b.score - a.score);

  return {
    persona: rankedPersonas[0]?.persona || fallbackPersona,
    source: 'retrieval_dynamic',
    rankedPersonas,
    topExampleIds: scored.slice(0, 5).map((entry) => entry.doc.id),
  };
}

function average(numbers) {
  if (!numbers.length) {
    return 0;
  }
  return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

function median(numbers) {
  if (!numbers.length) {
    return 0;
  }
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function buildPersonaProfile(records, persona) {
  const scoped = records.filter((item) => item.persona === persona);
  const lengths = scoped.map((item) => item.cleanedText.length);
  const mentionCount = scoped.filter((item) => item.hasMassMention).length;
  const bulletCount = scoped.filter((item) => item.hasBullets).length;
  const headingCount = scoped.filter((item) => item.hasHeading).length;
  const emojiCount = scoped.filter((item) => item.hasEmoji).length;

  return {
    sampleSize: scoped.length,
    avgChars: Number(average(lengths).toFixed(1)),
    medianChars: Number(median(lengths).toFixed(1)),
    mentionRate: scoped.length ? Number((mentionCount / scoped.length).toFixed(3)) : 0,
    bulletRate: scoped.length ? Number((bulletCount / scoped.length).toFixed(3)) : 0,
    headingRate: scoped.length ? Number((headingCount / scoped.length).toFixed(3)) : 0,
    emojiRate: scoped.length ? Number((emojiCount / scoped.length).toFixed(3)) : 0,
  };
}

function extractOpeningLine(text) {
  const lines = String(text || '')
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) {
    return '';
  }
  const first = lines[0];
  if (first.length > 120 || first.length < 6) {
    return '';
  }
  return first;
}

function extractClosingLine(text) {
  const lines = String(text || '')
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return '';
  }
  const last = lines[lines.length - 1];
  if (last.length > 100 || last.length < 4) {
    return '';
  }
  return last;
}

function extractCommonPatterns(records) {
  const greetings = {};
  const closings = {};
  const structures = {};
  const topPhrases = {};

  for (const persona of CANONICAL_PERSONAS) {
    const scoped = records.filter((record) => record.persona === persona);
    const openingFreq = new Map();
    const closingFreq = new Map();
    const phraseFreq = new Map();

    for (const record of scoped) {
      const opening = extractOpeningLine(record.cleanedText);
      if (opening) {
        openingFreq.set(opening, (openingFreq.get(opening) || 0) + 1);
      }
      const closing = extractClosingLine(record.cleanedText);
      if (closing) {
        closingFreq.set(closing, (closingFreq.get(closing) || 0) + 1);
      }

      const words = record.cleanedText.split(/\s+/g).filter(Boolean);
      for (let n = 3; n <= Math.min(8, words.length); n += 1) {
        for (let i = 0; i <= words.length - n; i += 1) {
          const chunk = words.slice(i, i + n).join(' ');
          if (chunk.length >= 12 && chunk.length <= 80) {
            phraseFreq.set(chunk, (phraseFreq.get(chunk) || 0) + 1);
          }
        }
      }
    }

    greetings[persona] = Array.from(openingFreq.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([text]) => text);

    closings[persona] = Array.from(closingFreq.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([text]) => text);

    topPhrases[persona] = Array.from(phraseFreq.entries())
      .filter(([, count]) => count >= 3)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([text]) => text);

    const profile = buildPersonaProfile(records, persona);
    const flowParts = [];
    if (greetings[persona].length) {
      flowParts.push('opening');
    }
    flowParts.push('body');
    if (profile.mentionRate > 0.3) {
      flowParts.push('mention');
    }
    if (profile.bulletRate > 0.2) {
      flowParts.push('bullet-points');
    }
    if (closings[persona].length) {
      flowParts.push('closing');
    }

    structures[persona] = {
      flow: flowParts.join(' -> '),
      hasHeadings: profile.headingRate > 0.15,
      hasBullets: profile.bulletRate > 0.15,
      hasEmoji: profile.emojiRate > 0.3,
      hasMentions: profile.mentionRate > 0.2,
    };
  }

  return {
    greetings,
    closings,
    structures,
    topPhrases,
  };
}

function computeBudgetConfig(stats) {
  const datasetSize = stats?.keptMessages || 0;
  if (datasetSize <= 0) {
    return DEFAULT_BUDGET_CONFIG;
  }
  const scale = Math.min(1, datasetSize / 50);
  return {
    quality: {
      examples: Math.max(2, Math.min(8, Math.round(5 * scale))),
      maxExampleChars: Math.max(100, Math.min(300, Math.round(220 * scale))),
      includeChecklist: true,
    },
    balanced: {
      examples: Math.max(2, Math.min(5, Math.round(3 * scale))),
      maxExampleChars: Math.max(80, Math.min(200, Math.round(160 * scale))),
      includeChecklist: true,
    },
    lean: {
      examples: Math.max(1, Math.min(3, Math.round(2 * scale))),
      maxExampleChars: Math.max(60, Math.min(140, Math.round(100 * scale))),
      includeChecklist: false,
    },
  };
}

function sampleMessagesForAI(records, maxSamples = 30) {
  const sampled = [];
  const perPersona = Math.max(3, Math.ceil(maxSamples / CANONICAL_PERSONAS.length));

  for (const persona of CANONICAL_PERSONAS) {
    const scoped = records
      .filter((record) => record.persona === persona && record.cleanedText.length >= 40)
      .sort((a, b) => b.cleanedText.length - a.cleanedText.length);

    if (!scoped.length) {
      continue;
    }

    const picks = [];
    const seenPrefixes = new Set();
    for (const item of scoped) {
      if (picks.length >= perPersona) {
        break;
      }
      const prefix = item.cleanedText.slice(0, 60).toLowerCase();
      if (seenPrefixes.has(prefix)) {
        continue;
      }
      seenPrefixes.add(prefix);
      picks.push(item);
    }
    sampled.push(...picks);
  }

  return sampled.slice(0, maxSamples);
}

function buildAIAnalysisPrompt(records, brandContext) {
  const samples = sampleMessagesForAI(records, 32);
  const brandName = brandContext?.guildName || 'the brand';
  const channelName = brandContext?.channelName || 'announcement';
  const messagesBlock = samples.map((record) => `--- [${record.persona}] ---\n${record.cleanedText}`).join('\n\n');

  const systemPrompt = [
    'You are a Thai brand writing analyst.',
    `Analyze ${samples.length} real messages from "${brandName}" in channel "${channelName}".`,
    'Return ONLY valid JSON. No markdown, no code fences, no commentary.',
    'Use Thai for all descriptive values in the JSON.',
    'The JSON must follow this exact schema:',
    JSON.stringify({
      summary: 'short Thai summary',
      brandVoice: 'Thai description',
      toneAndMood: 'Thai description',
      vocabularyAndPhrasing: 'Thai description',
      sentenceRhythm: 'Thai description',
      formalityAndParticles: 'Thai description',
      formattingHabits: 'Thai description',
      structureAndFlow: 'Thai description',
      personality: 'Thai description',
      naturalImperfections: 'Thai description',
      emojiUsage: 'Thai description',
      mentionUsage: 'Thai description',
      headingUsage: 'Thai description',
      lengthPreference: 'Thai description',
      signaturePhrases: ['phrase 1', 'phrase 2'],
      openings: ['opening 1', 'opening 2'],
      closings: ['closing 1', 'closing 2'],
      forbiddenPatterns: ['pattern 1', 'pattern 2'],
      personaNotes: {
        incident_status: 'Thai description',
        feature_promo: 'Thai description',
        general_update: 'Thai description',
        community_engagement: 'Thai description',
      },
    }, null, 2),
    'Focus on what makes the writing sound human, Thai-native, brand-consistent, and not AI-generated.',
    'forbiddenPatterns must capture wording or habits that make the output sound robotic, generic, translated, or off-brand.',
  ].join('\n');

  return {
    systemPrompt,
    userContent: [
      `ข้อความตัวอย่างจริง ${samples.length} ข้อความจาก ${brandName}:`,
      '',
      messagesBlock,
      '',
      'วิเคราะห์จากข้อความจริงในไฟล์เพื่อสรุป style guide ที่ช่วยให้เขียนแทนได้เหมือนต้นฉบับมากที่สุด',
      'โฟกัสความเป็นมนุษย์ ความลื่นไหล ความเป็นไทย และสิ่งที่ต้องห้ามเพื่อไม่ให้งานดูเป็น AI',
    ].join('\n'),
    sampleCount: samples.length,
  };
}

function getStyleGuideSchemaText() {
  return JSON.stringify(STYLE_GUIDE_SCHEMA, null, 2);
}

function buildChunkedStyleAnalysisInputs(records, brandContext, options = {}) {
  const sourceRecords = Array.isArray(records) ? records : [];
  const normalizedRecords = sourceRecords
    .map((record) => ({
      ...record,
      cleanedText: normalizeWhitespace(record.cleanedText),
    }))
    .filter((record) => record.cleanedText);

  const maxCharsPerChunk = Number.isFinite(options.maxCharsPerChunk)
    ? Math.max(1200, Math.floor(options.maxCharsPerChunk))
    : STYLE_ANALYSIS_CHUNK_CONFIG.maxCharsPerChunk;
  const maxRecordsPerChunk = Number.isFinite(options.maxRecordsPerChunk)
    ? Math.max(1, Math.floor(options.maxRecordsPerChunk))
    : STYLE_ANALYSIS_CHUNK_CONFIG.maxRecordsPerChunk;

  const rawChunks = [];
  let currentRecords = [];
  let currentCharCount = 0;

  const pushChunk = () => {
    if (!currentRecords.length) {
      return;
    }
    rawChunks.push({
      records: currentRecords,
      charCount: currentCharCount,
    });
    currentRecords = [];
    currentCharCount = 0;
  };

  for (const record of normalizedRecords) {
    const messageBlock = `--- [${record.persona}] (${record.id}) ---\n${record.cleanedText}`;
    const separatorChars = currentRecords.length ? 2 : 0;
    const wouldOverflow = currentRecords.length
      && (
        currentRecords.length >= maxRecordsPerChunk
        || currentCharCount + separatorChars + messageBlock.length > maxCharsPerChunk
      );

    if (wouldOverflow) {
      pushChunk();
    }

    const chunkSeparatorChars = currentRecords.length ? 2 : 0;
    currentRecords.push({
      ...record,
      analysisBlock: messageBlock,
    });
    currentCharCount += chunkSeparatorChars + messageBlock.length;

    if (currentRecords.length >= maxRecordsPerChunk || currentCharCount >= maxCharsPerChunk) {
      pushChunk();
    }
  }

  pushChunk();

  const brandName = brandContext?.guildName || 'the brand';
  const channelName = brandContext?.channelName || 'announcement';
  const totalChunks = rawChunks.length || 1;

  return rawChunks.map((chunk, index) => {
    const chunkIndex = index + 1;
    const recordCount = chunk.records.length;
    const messagesBlock = chunk.records.map((record) => record.analysisBlock).join('\n\n');

    return {
      task: 'style_analysis_chunk',
      chunkIndex,
      totalChunks,
      recordCount,
      charCount: chunk.charCount,
      recordIds: chunk.records.map((record) => record.id),
      records: chunk.records,
      systemPrompt: [
        'You are a Thai brand writing analyst.',
        `Analyze chunk ${chunkIndex}/${totalChunks} for "${brandName}" in channel "${channelName}".`,
        `This chunk contains ${recordCount} cleaned real messages from the training dataset.`,
        'Return ONLY valid JSON. No markdown, no code fences, no commentary.',
        'Use Thai for all descriptive values in the JSON.',
        'If a signal is unclear from this chunk alone, use an empty string or empty array instead of guessing.',
        'Focus on what makes the writing sound human, Thai-native, brand-consistent, and not AI-generated.',
        'forbiddenPatterns must capture wording or habits that make the output sound robotic, generic, translated, or off-brand.',
        'The JSON must follow this exact schema:',
        getStyleGuideSchemaText(),
      ].join('\n'),
      userContent: [
        `Chunk ${chunkIndex}/${totalChunks} contains ${recordCount} cleaned messages from ${brandName}.`,
        'These messages preserve useful body text plus embed/attachment text while dropping noise-only lines.',
        '',
        messagesBlock,
        '',
        'Analyze only the observed writing signals in this chunk.',
        'Do not guess missing traits. Leave unknown fields empty.',
      ].join('\n'),
    };
  });
}

function buildFinalStyleSynthesisPrompt({
  chunkReports,
  brandContext,
  profiles,
  commonPatterns,
  analysisMeta,
}) {
  const brandName = brandContext?.guildName || 'the brand';
  const channelName = brandContext?.channelName || 'announcement';

  const synthesisPayload = {
    analysisCoverage: analysisMeta?.coverage || 'full_cleaned',
    analyzedRecordCount: analysisMeta?.analyzedRecordCount || 0,
    chunkCount: analysisMeta?.chunkCount || 0,
    analyzedCharCount: analysisMeta?.analyzedCharCount || 0,
    profiles,
    commonPatterns,
    chunkAnalyses: chunkReports.map((report) => ({
      chunkIndex: report.chunkIndex,
      recordCount: report.recordCount,
      charCount: report.charCount,
      analysis: report.analysis,
    })),
  };

  return {
    task: 'style_analysis_synthesis',
    systemPrompt: [
      'You are a Thai brand writing analyst.',
      `Synthesize a final brand style guide for "${brandName}" in channel "${channelName}" from chunk analyses that together cover the full cleaned dataset.`,
      'Return ONLY valid JSON. No markdown, no code fences, no commentary.',
      'Use Thai for all descriptive values in the JSON.',
      'Prefer signals that recur across chunks. Ignore one-off outliers unless they are strongly supported by profiles/commonPatterns.',
      'Use profiles and commonPatterns to calibrate length, structure, openings, closings, and persona-specific notes.',
      'Focus on what makes the writing sound human, Thai-native, brand-consistent, and not AI-generated.',
      'forbiddenPatterns must capture wording or habits that make the output sound robotic, generic, translated, or off-brand.',
      'The JSON must follow this exact schema:',
      getStyleGuideSchemaText(),
    ].join('\n'),
    userContent: JSON.stringify(synthesisPayload, null, 2),
  };
}

function buildPersonaClassificationPrompt(records, brandContext, options = {}) {
  const brandName = brandContext?.guildName || 'the brand';
  const allowed = CANONICAL_PERSONAS.join(', ');
  const strict = Boolean(options.strict);
  const examples = records.map((record) => ({
    id: record.id,
    text: record.cleanedText,
  }));

  const systemPrompt = [
    'You classify announcement-style messages by communicative intent.',
    `Brand context: ${brandName}.`,
    `Allowed personas: ${allowed}.`,
    'Return ONLY valid JSON array. No markdown, no code fences, no extra text.',
    'Each item must be: {"id":"message-id","persona":"one-allowed-persona"}',
    'Choose the closest communicative intent from the allowed personas even if the boundaries overlap.',
    'Focus on the job of the message, not specific keywords.',
    strict ? `The JSON array must include exactly ${records.length} items, one per input id.` : '',
    strict ? 'If the response is not valid JSON array, it is considered a failed output.' : '',
  ].join('\n');

  return {
    systemPrompt,
    userContent: JSON.stringify(examples, null, 2),
  };
}

function extractJsonObject(text) {
  const source = String(text || '').trim();
  if (!source) {
    return null;
  }

  const fenced = source.match(/```json\s*([\s\S]*?)```/i);
  const candidateText = fenced ? fenced[1] : source;
  const firstBrace = candidateText.indexOf('{');
  const lastBrace = candidateText.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  try {
    return JSON.parse(candidateText.slice(firstBrace, lastBrace + 1));
  } catch {
    return null;
  }
}

function extractJsonArray(text) {
  const source = String(text || '').trim();
  if (!source) {
    return null;
  }

  const fenced = source.match(/```json\s*([\s\S]*?)```/i);
  const candidateText = fenced ? fenced[1] : source;
  const firstBracket = candidateText.indexOf('[');
  const lastBracket = candidateText.lastIndexOf(']');
  if (firstBracket === -1 || lastBracket === -1 || lastBracket <= firstBracket) {
    return null;
  }

  try {
    return JSON.parse(candidateText.slice(firstBracket, lastBracket + 1));
  } catch {
    return null;
  }
}

function extractLegacySection(rawText, key) {
  const source = String(rawText || '');
  const pattern = new RegExp(`${key}:\\s*([\\s\\S]*?)(?=\\n[A-Z_]+:|$)`, 'i');
  const match = source.match(pattern);
  return match ? normalizeWhitespace(match[1]) : '';
}

function normalizeStringArray(values, limit = 8) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => normalizeWhitespace(value))
        .filter(Boolean),
    ),
  ).slice(0, limit);
}

function deriveLengthPreference(profiles) {
  const medians = Object.values(profiles || {})
    .map((profile) => Number(profile?.medianChars || 0))
    .filter((value) => value > 0);

  if (!medians.length) {
    return '';
  }

  const min = Math.min(...medians);
  const max = Math.max(...medians.map((value) => Math.round(value * 1.8)));
  return `ส่วนใหญ่ข้อความอยู่ราว ${min}-${max} ตัวอักษรตาม persona และไม่ควรยืดเกินจำเป็น`;
}

function buildStructuredStyleGuide({
  rawAnalysis,
  profiles,
  commonPatterns,
}) {
  const rawText = normalizeWhitespace(rawAnalysis);
  const parsed = extractJsonObject(rawText);

  const styleGuide = {
    summary: normalizeWhitespace(parsed?.summary || extractLegacySection(rawText, 'SUMMARY')),
    brandVoice: normalizeWhitespace(parsed?.brandVoice || extractLegacySection(rawText, 'BRAND_VOICE')),
    toneAndMood: normalizeWhitespace(parsed?.toneAndMood || extractLegacySection(rawText, 'TONE_AND_MOOD')),
    vocabularyAndPhrasing: normalizeWhitespace(parsed?.vocabularyAndPhrasing || extractLegacySection(rawText, 'VOCABULARY')),
    sentenceRhythm: normalizeWhitespace(parsed?.sentenceRhythm || ''),
    formalityAndParticles: normalizeWhitespace(parsed?.formalityAndParticles || ''),
    formattingHabits: normalizeWhitespace(parsed?.formattingHabits || extractLegacySection(rawText, 'FORMATTING')),
    structureAndFlow: normalizeWhitespace(parsed?.structureAndFlow || extractLegacySection(rawText, 'STRUCTURE')),
    personality: normalizeWhitespace(parsed?.personality || extractLegacySection(rawText, 'PERSONALITY')),
    naturalImperfections: normalizeWhitespace(parsed?.naturalImperfections || ''),
    emojiUsage: normalizeWhitespace(parsed?.emojiUsage || ''),
    mentionUsage: normalizeWhitespace(parsed?.mentionUsage || ''),
    headingUsage: normalizeWhitespace(parsed?.headingUsage || ''),
    lengthPreference: normalizeWhitespace(parsed?.lengthPreference || deriveLengthPreference(profiles)),
    signaturePhrases: normalizeStringArray(parsed?.signaturePhrases),
    openings: normalizeStringArray(parsed?.openings),
    closings: normalizeStringArray(parsed?.closings),
    forbiddenPatterns: normalizeStringArray(parsed?.forbiddenPatterns),
    personaNotes: {
      incident_status: normalizeWhitespace(parsed?.personaNotes?.incident_status || ''),
      feature_promo: normalizeWhitespace(parsed?.personaNotes?.feature_promo || ''),
      general_update: normalizeWhitespace(parsed?.personaNotes?.general_update || ''),
      community_engagement: normalizeWhitespace(parsed?.personaNotes?.community_engagement || ''),
    },
  };

  if (!styleGuide.summary) {
    styleGuide.summary = normalizeWhitespace([
      styleGuide.brandVoice,
      styleGuide.toneAndMood,
      styleGuide.personality,
    ].filter(Boolean).join(' | '));
  }
  if (!styleGuide.signaturePhrases.length) {
    styleGuide.signaturePhrases = normalizeStringArray(Object.values(commonPatterns?.topPhrases || {}).flat(), 8);
  }
  if (!styleGuide.openings.length) {
    styleGuide.openings = normalizeStringArray(Object.values(commonPatterns?.greetings || {}).flat(), 6);
  }
  if (!styleGuide.closings.length) {
    styleGuide.closings = normalizeStringArray(Object.values(commonPatterns?.closings || {}).flat(), 6);
  }
  if (!styleGuide.forbiddenPatterns.length) {
    const donts = extractLegacySection(rawText, 'DONTS');
    styleGuide.forbiddenPatterns = normalizeStringArray(
      donts
        .split(/\r?\n/g)
        .map((line) => line.replace(/^[-*\d.\s]+/, '').trim())
        .filter(Boolean),
      8,
    );
  }

  if (!styleGuide.summary && !styleGuide.brandVoice && !styleGuide.toneAndMood) {
    throw new Error('AI style analysis did not return a usable structured guide.');
  }

  return styleGuide;
}

async function analyzeFullCleanedCorpus({
  records,
  brandContext,
  profiles,
  commonPatterns,
  analyzeWithAI,
}) {
  if (typeof analyzeWithAI !== 'function') {
    throw new Error('AI style analysis is required for training.');
  }

  const chunkInputs = buildChunkedStyleAnalysisInputs(records, brandContext);
  if (!chunkInputs.length) {
    throw new Error('No cleaned messages available for AI style analysis.');
  }

  const chunkReports = [];
  for (const chunkInput of chunkInputs) {
    const rawChunkAnalysis = await analyzeWithAI({
      task: chunkInput.task,
      systemPrompt: chunkInput.systemPrompt,
      userContent: chunkInput.userContent,
      chunkIndex: chunkInput.chunkIndex,
      totalChunks: chunkInput.totalChunks,
      chunkRecordCount: chunkInput.recordCount,
      chunkRecordIds: chunkInput.recordIds,
      analysisCoverage: 'full_cleaned',
    });

    if (!rawChunkAnalysis || typeof rawChunkAnalysis !== 'string' || rawChunkAnalysis.trim().length < 20) {
      throw new Error(`AI style analysis chunk ${chunkInput.chunkIndex}/${chunkInput.totalChunks} returned empty output.`);
    }

    const parsedChunkAnalysis = extractJsonObject(rawChunkAnalysis);
    if (!parsedChunkAnalysis || typeof parsedChunkAnalysis !== 'object' || Array.isArray(parsedChunkAnalysis)) {
      throw new Error(`AI style analysis chunk ${chunkInput.chunkIndex}/${chunkInput.totalChunks} returned invalid JSON.`);
    }

    chunkReports.push({
      chunkIndex: chunkInput.chunkIndex,
      recordCount: chunkInput.recordCount,
      charCount: chunkInput.charCount,
      analysis: parsedChunkAnalysis,
    });
  }

  const analysisMeta = {
    coverage: 'full_cleaned',
    chunkCount: chunkInputs.length,
    analyzedRecordCount: chunkInputs.reduce((sum, chunk) => sum + chunk.recordCount, 0),
    analyzedCharCount: chunkInputs.reduce((sum, chunk) => sum + chunk.charCount, 0),
    chunkCharLimit: STYLE_ANALYSIS_CHUNK_CONFIG.maxCharsPerChunk,
    chunkRecordLimit: STYLE_ANALYSIS_CHUNK_CONFIG.maxRecordsPerChunk,
  };

  const synthesisPrompt = buildFinalStyleSynthesisPrompt({
    chunkReports,
    brandContext,
    profiles,
    commonPatterns,
    analysisMeta,
  });
  const finalAnalysis = await analyzeWithAI({
    task: synthesisPrompt.task,
    systemPrompt: synthesisPrompt.systemPrompt,
    userContent: synthesisPrompt.userContent,
    chunkCount: analysisMeta.chunkCount,
    analyzedRecordCount: analysisMeta.analyzedRecordCount,
    analysisCoverage: analysisMeta.coverage,
  });

  if (!finalAnalysis || typeof finalAnalysis !== 'string' || finalAnalysis.trim().length < 40) {
    throw new Error('AI style analysis synthesis returned empty output.');
  }

  return {
    rawAnalysis: finalAnalysis.trim(),
    analysisMeta,
    chunkReports,
  };
}

async function assignPersonasWithAI(records, classifyWithAI, brandContext) {
  if (typeof classifyWithAI !== 'function') {
    throw new Error('AI persona classification is required for training.');
  }

  const assignments = new Map();
  const assignmentSources = new Map();
  let personaRetryCount = 0;
  let personaRepairUsed = false;
  let personaRepairCount = 0;
  let personaFallbackCount = 0;
  const sourceCounts = { ai: 0, repair: 0, fallback: 0 };

  for (let start = 0; start < records.length; start += PERSONA_CLASSIFIER_CONFIG.batchSize) {
    const batch = records.slice(start, start + PERSONA_CLASSIFIER_CONFIG.batchSize);
    const batchAssignments = new Map();
    const rawOutputs = [];

    for (let attempt = 0; attempt <= PERSONA_CLASSIFIER_CONFIG.retryAttempts; attempt += 1) {
      const strict = attempt > 0;
      if (strict) {
        personaRetryCount += 1;
      }
      const prompt = buildPersonaClassificationPrompt(batch, brandContext, { strict });
      const raw = await classifyWithAI({
        task: 'persona_classification',
        systemPrompt: prompt.systemPrompt,
        userContent: prompt.userContent,
        batchRecords: batch,
        classificationAttempt: attempt + 1,
        strictSchema: strict,
      });
      rawOutputs.push(String(raw || ''));

      const parsedAssignments = parsePersonaAssignmentsFromJson(raw);
      for (const [id, persona] of parsedAssignments.entries()) {
        if (!batch.some((record) => String(record.id) === id)) {
          continue;
        }
        if (!batchAssignments.has(id)) {
          batchAssignments.set(id, persona);
        }
      }

      if (batchAssignments.size === batch.length) {
        break;
      }
    }

    if (batchAssignments.size < batch.length) {
      const repairedAssignments = repairPersonaAssignmentsFromText(rawOutputs.join('\n\n'));
      for (const [id, persona] of repairedAssignments.entries()) {
        if (!batch.some((record) => String(record.id) === id)) {
          continue;
        }
        if (!batchAssignments.has(id)) {
          batchAssignments.set(id, persona);
          assignmentSources.set(id, 'repair');
          personaRepairUsed = true;
          personaRepairCount += 1;
          sourceCounts.repair += 1;
        }
      }
    }

    for (const record of batch) {
      const id = String(record.id);
      if (batchAssignments.has(id)) {
        assignments.set(id, batchAssignments.get(id));
        if (!assignmentSources.has(id)) {
          assignmentSources.set(id, 'ai');
          sourceCounts.ai += 1;
        }
        continue;
      }

      const fallback = classifyMessagePersona(record.cleanedText);
      assignments.set(id, fallback.persona);
      assignmentSources.set(id, 'fallback');
      sourceCounts.fallback += 1;
      personaFallbackCount += 1;
    }
  }

  const fallbackRatio = records.length
    ? personaFallbackCount / records.length
    : 0;
  if (fallbackRatio > PERSONA_CLASSIFIER_CONFIG.fallbackRatioThreshold) {
    throw new Error(
      `Persona fallback ratio ${fallbackRatio.toFixed(3)} exceeded threshold ${PERSONA_CLASSIFIER_CONFIG.fallbackRatioThreshold.toFixed(2)}.`,
    );
  }

  return {
    records: records.map((record) => {
      const id = String(record.id);
      return {
        ...record,
        persona: assignments.get(id) || 'general_update',
        classificationSource: assignmentSources.get(id) || 'fallback',
      };
    }),
    meta: {
      policy: 'retry_repair_fallback',
      personaRetryCount,
      personaRepairUsed,
      personaRepairCount,
      personaFallbackCount,
      personaFallbackRatio: Number(fallbackRatio.toFixed(4)),
      personaSourceCounts: sourceCounts,
      fallbackRatioThreshold: PERSONA_CLASSIFIER_CONFIG.fallbackRatioThreshold,
      retryAttempts: PERSONA_CLASSIFIER_CONFIG.retryAttempts,
    },
  };
}

function readAndProcessDataset(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  const sourceMessages = Array.isArray(parsed.messages) ? parsed.messages : [];

  const guildMeta = {
    name: parsed.guild?.name || '',
    id: parsed.guild?.id || '',
    iconUrl: parsed.guild?.iconUrl || '',
  };
  const channelMeta = {
    name: parsed.channel?.name || '',
    id: parsed.channel?.id || '',
    type: parsed.channel?.type || '',
  };

  const authorMap = new Map();
  for (const message of sourceMessages) {
    const author = message?.author;
    if (author?.name && !authorMap.has(author.name)) {
      authorMap.set(author.name, {
        name: author.name,
        nickname: author.nickname || '',
        messageCount: 0,
      });
    }
    if (author?.name && authorMap.has(author.name)) {
      authorMap.get(author.name).messageCount += 1;
    }
  }

  const stats = {
    totalMessages: sourceMessages.length,
    keptMessages: 0,
    droppedMessages: 0,
    droppedByReason: {
      empty_after_clean: 0,
      too_short: 0,
      mention_only: 0,
      url_only: 0,
      symbol_only: 0,
      emoji_spam: 0,
    },
    personaCounts: {},
  };

  const records = [];
  for (const message of sourceMessages) {
    const rawContent = String(message?.content || '');
    const embedText = extractEmbedText(message?.embeds);
    const attachmentText = extractAttachmentInfo(message?.attachments);
    const cleaned = cleanMessageContent(rawContent, { embedText, attachmentText });

    for (const [key, value] of Object.entries(cleaned.droppedReasons)) {
      stats.droppedByReason[key] += value;
    }

    if (!cleaned.text) {
      stats.droppedMessages += 1;
      stats.droppedByReason.empty_after_clean += 1;
      continue;
    }
    if (cleaned.text.length < 12) {
      stats.droppedMessages += 1;
      stats.droppedByReason.too_short += 1;
      continue;
    }

    records.push({
      id: String(message?.id || `msg-${records.length + 1}`),
      timestamp: message?.timestamp || '',
      author: message?.author?.name || '',
      cleanedText: cleaned.text,
      hasMassMention: /@everyone|@here/i.test(rawContent),
      hasBullets: /^\s*[-*•]\s+/m.test(cleaned.text),
      hasHeading: /^#{1,4}\s/m.test(cleaned.text),
      hasEmoji: /[\p{Extended_Pictographic}]/u.test(rawContent),
    });
  }

  return {
    hash: hashContent(raw),
    stats,
    records,
    guildMeta,
    channelMeta,
    authors: Array.from(authorMap.values()),
  };
}

function buildDatasetStats(baseStats, records) {
  const personaCounts = {};
  for (const persona of CANONICAL_PERSONAS) {
    personaCounts[persona] = 0;
  }
  for (const record of records) {
    if (!personaCounts[record.persona]) {
      personaCounts[record.persona] = 0;
    }
    personaCounts[record.persona] += 1;
  }

  return {
    ...baseStats,
    keptMessages: records.length,
    personaCounts,
  };
}

function resolveDefaultPersona(stats) {
  const entries = Object.entries(stats?.personaCounts || {})
    .filter(([, count]) => Number(count) > 0)
    .sort((a, b) => b[1] - a[1]);

  return entries[0]?.[0] || 'general_update';
}

function extractFactsFromInput(text) {
  const source = String(text || '');
  const lines = source
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter(Boolean);

  const urls = Array.from(new Set(source.match(/https?:\/\/\S+/gi) || []));
  const identifiers = Array.from(
    new Set(source.match(/\b(?:BK-\d+|[A-Z]{1,6}-\d{1,4}|v?\d+(?:\.\d+){1,3})\b/g) || []),
  );
  const times = Array.from(new Set(source.match(/\b\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\b/g) || []));
  const dates = Array.from(
    new Set(source.match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?)\b/g) || []),
  );

  const explicitFacts = [];
  for (const line of lines) {
    if (line.length > 200) {
      continue;
    }
    if (line.includes(':') || /\b(?:BK-|v\d|\d{1,2}:\d{2}|https?:\/\/)/i.test(line)) {
      explicitFacts.push(line);
    }
  }

  return {
    urls,
    identifiers,
    times,
    dates,
    explicitFacts: Array.from(new Set(explicitFacts)).slice(0, 10),
  };
}

function approxTokens(text) {
  return Math.ceil(String(text || '').length / 4);
}

function buildPromptPack({
  index,
  profiles,
  stats,
  brandContext,
  commonPatterns,
}) {
  const exampleCounts = {};
  const prompts = {};

  const coreBlocks = buildPromptBlocks({
    brandContext,
    outputLanguage: DEFAULT_OUTPUT_LANGUAGE,
    persona: 'general_update',
    profile: profiles.general_update || ZERO_PROFILE,
    commonPatterns,
    styleGuide: brandContext.styleGuide || null,
    factBlock: extractFactsFromInput(''),
    examples: [],
    includeTopicAndSlug: false,
    trained: true,
  }).slice(0, 6);

  prompts.core_humanizer_rules = stringifyPromptBlocks(coreBlocks);

  for (const persona of CANONICAL_PERSONAS) {
    const profile = profiles[persona] || ZERO_PROFILE;
    const examples = retrieveFewShotExamples({
      index,
      persona,
      queryText: '',
      maxSamples: 4,
      maxExampleChars: 180,
    });

    exampleCounts[persona] = examples.length;
    prompts[persona] = stringifyPromptBlocks(buildPromptBlocks({
      brandContext,
      outputLanguage: DEFAULT_OUTPUT_LANGUAGE,
      persona,
      profile,
      commonPatterns,
      styleGuide: brandContext.styleGuide || null,
      factBlock: extractFactsFromInput(''),
      examples,
      includeTopicAndSlug: true,
      trained: true,
    }));
  }

  return {
    prompts,
    exampleCounts,
  };
}

function validateOutputQuality({
  outputText,
  resolvedMode,
  factBlock,
  profile,
  outputLanguage = DEFAULT_OUTPUT_LANGUAGE,
}) {
  const warnings = [];
  const output = String(outputText || '');
  const lower = output.toLowerCase();
  const languageMeta = getOutputLanguageMeta(outputLanguage);
  const disclosureLine = String(languageMeta?.translationDisclosure || '').trim();
  const requireDisclosure = Boolean(languageMeta?.requireTranslationDisclosure);
  const disclosureLower = disclosureLine.toLowerCase();
  const hasConfiguredDisclosure = disclosureLower && lower.includes(disclosureLower);
  const hasGenericDisclosure = /translated by ai|adapted by ai|translated & adapted by ai|แปลโดย ai|ดัดแปลงโดย ai|由 ai 翻译|aiにより翻訳|ai가 번역|ໂດຍ ai/.test(lower);
  const hasDisclosure = Boolean(hasConfiguredDisclosure || hasGenericDisclosure);

  if (/as an ai|language model|i am an ai|i'm an ai/.test(lower)) {
    warnings.push('Output contains AI self-reference.');
  }
  if (!requireDisclosure && hasDisclosure) {
    warnings.push('Output still exposes AI involvement.');
  }
  if (requireDisclosure && !hasDisclosure) {
    warnings.push('Output is missing required translation disclosure for non-Thai output.');
  }

  const maxLength = profile && profile.avgChars > 0
    ? Math.round(profile.avgChars * 3)
    : 1800;
  if (resolvedMode === 'incident_status' && output.length > maxLength) {
    warnings.push(`Incident output may be too long (${output.length} chars, ~3x avg ${profile?.avgChars || '?' }).`);
  }

  if (factBlock?.identifiers?.length) {
    const foundId = factBlock.identifiers.some((id) => output.includes(id));
    if (!foundId) {
      warnings.push('Output omitted all key identifiers from fact block.');
    }
  }

  if (factBlock?.urls?.length) {
    const hasAnyUrl = factBlock.urls.some((url) => output.includes(url));
    if (!hasAnyUrl) {
      warnings.push('Output omitted all URLs from fact block.');
    }
  }

  const uniqueLineCount = new Set(
    output
      .split(/\r?\n/g)
      .map((line) => line.trim())
      .filter(Boolean),
  ).size;
  const totalLineCount = output
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter(Boolean).length;

  if (totalLineCount >= 4 && uniqueLineCount / totalLineCount < 0.7) {
    warnings.push('Output has repeated lines/phrases.');
  }

  return {
    warnings,
    ok: warnings.length === 0,
  };
}

function normalizeForSimilarity(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[`*_~>#|()[\]{}.,!?;:'"\\/+=-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function jaccardSimilarity(a, b) {
  const aTokens = new Set(tokenizeForSearch(normalizeForSimilarity(a)));
  const bTokens = new Set(tokenizeForSearch(normalizeForSimilarity(b)));
  if (!aTokens.size && !bTokens.size) {
    return 1;
  }
  let intersection = 0;
  for (const token of aTokens) {
    if (bTokens.has(token)) {
      intersection += 1;
    }
  }
  const union = new Set([...aTokens, ...bTokens]).size || 1;
  return intersection / union;
}

function recommendGenerationControls({
  styleBudgetMode = 'quality',
  consistencyMode = 'stable',
  requestedTemperature = 0.7,
}) {
  const mode = CONSISTENCY_MODES.includes(consistencyMode) ? consistencyMode : 'stable';
  const budget = STYLE_BUDGET_MODES.includes(styleBudgetMode) ? styleBudgetMode : 'quality';
  const temp = Number(requestedTemperature);

  if (mode === 'strict') {
    return {
      consistencyMode: mode,
      styleBudgetMode: budget,
      temperature: Math.min(Number.isFinite(temp) ? temp : 0.25, 0.25),
      top_p: 0.8,
    };
  }
  if (mode === 'creative') {
    return {
      consistencyMode: mode,
      styleBudgetMode: budget,
      temperature: Number.isFinite(temp) ? temp : 0.7,
      top_p: 0.95,
    };
  }
  return {
    consistencyMode: mode,
    styleBudgetMode: budget,
    temperature: Math.min(Number.isFinite(temp) ? temp : 0.35, 0.35),
    top_p: 0.9,
  };
}

function rebuildInternalCache(publicCache, records) {
  const index = buildRetrievalIndex(records);
  const profiles = publicCache.profiles || {};
  for (const persona of CANONICAL_PERSONAS) {
    if (!profiles[persona]) {
      profiles[persona] = buildPersonaProfile(records, persona);
    }
  }
  const stats = publicCache.stats || buildDatasetStats({
    totalMessages: records.length,
    keptMessages: records.length,
    droppedMessages: 0,
    droppedByReason: {},
    personaCounts: {},
  }, records);
  const brandContext = publicCache.brandContext || {};
  const commonPatterns = publicCache.commonPatterns || extractCommonPatterns(records);
  const analysis = publicCache.analysis || brandContext.analysisMeta || null;
  const classification = publicCache.classification || brandContext.classificationMeta || null;

  return {
    index,
    records,
    profiles,
    stats,
    brandContext,
    commonPatterns,
    analysis,
    classification,
    dynamicBudgetConfig: computeBudgetConfig(stats),
    defaultPersona: resolveDefaultPersona(stats),
  };
}

function createStyleTrainer(options = {}) {
  const cwd = options.cwd || process.cwd();
  const cacheFilePath = path.join(cwd, '.style-cache.json');
  let publicCache = null;
  let internalCache = null;

  function saveCacheToDisk() {
    if (!publicCache || !internalCache) {
      return;
    }
    try {
      const diskData = {
        version: 2,
        publicCache,
        records: internalCache.records,
      };
      fs.writeFileSync(cacheFilePath, JSON.stringify(diskData), 'utf8');
    } catch (err) {
      console.warn(`Failed to save style cache to disk: ${err.message}`);
    }
  }

  function loadCacheFromDisk() {
    try {
      if (!fs.existsSync(cacheFilePath)) {
        return false;
      }
      const raw = fs.readFileSync(cacheFilePath, 'utf8');
      const diskData = JSON.parse(raw);
      if (!diskData || !diskData.publicCache || !Array.isArray(diskData.records)) {
        return false;
      }

      publicCache = diskData.publicCache;
      internalCache = rebuildInternalCache(publicCache, diskData.records);
      return true;
    } catch (err) {
      console.warn(`Failed to load style cache from disk: ${err.message}`);
      return false;
    }
  }

  loadCacheFromDisk();

  async function train(params = {}) {
    const filePath = params.filePath
      ? path.resolve(cwd, params.filePath)
      : (params.absoluteFilePath || findDefaultTrainingFile(cwd));
    const force = Boolean(params.force);
    const analyzeWithAI = typeof params.analyzeWithAI === 'function' ? params.analyzeWithAI : null;
    const classifyWithAI = typeof params.classifyWithAI === 'function'
      ? params.classifyWithAI
      : analyzeWithAI;

    if (!filePath) {
      throw new Error('No training JSON file found.');
    }
    if (!fs.existsSync(filePath)) {
      throw new Error(`Training file not found: ${filePath}`);
    }
    if (!analyzeWithAI) {
      throw new Error('AI style analysis is required for training.');
    }

    const dataset = readAndProcessDataset(filePath);
    if (
      publicCache
      && !force
      && publicCache.hash === dataset.hash
      && publicCache.sourceFile === filePath
    ) {
      return { ...publicCache, cached: true };
    }

    const baseBrandContext = {
      guildName: dataset.guildMeta.name,
      guildId: dataset.guildMeta.id,
      guildIconUrl: dataset.guildMeta.iconUrl,
      channelName: dataset.channelMeta.name,
      channelId: dataset.channelMeta.id,
      channelType: dataset.channelMeta.type,
      authors: dataset.authors,
      aiAnalysis: null,
      styleGuide: null,
    };

    const classificationResult = await assignPersonasWithAI(dataset.records, classifyWithAI, baseBrandContext);
    const classifiedRecords = classificationResult.records;
    const stats = buildDatasetStats(dataset.stats, classifiedRecords);

    const profiles = {};
    for (const persona of CANONICAL_PERSONAS) {
      profiles[persona] = buildPersonaProfile(classifiedRecords, persona);
    }

    const commonPatterns = extractCommonPatterns(classifiedRecords);
    const analysisResult = await analyzeFullCleanedCorpus({
      records: classifiedRecords,
      brandContext: baseBrandContext,
      profiles,
      commonPatterns,
      analyzeWithAI,
    });

    const styleGuide = buildStructuredStyleGuide({
      rawAnalysis: analysisResult.rawAnalysis,
      profiles,
      commonPatterns,
    });

    const brandContext = {
      ...baseBrandContext,
      aiAnalysis: analysisResult.rawAnalysis,
      styleGuide,
      analysisMeta: analysisResult.analysisMeta,
      classificationMeta: classificationResult.meta,
    };

    const index = buildRetrievalIndex(classifiedRecords);
    const promptPack = buildPromptPack({
      index,
      profiles,
      stats,
      brandContext,
      commonPatterns,
    });

    publicCache = {
      trainedAt: new Date().toISOString(),
      sourceFile: filePath,
      hash: dataset.hash,
      stats: {
        ...stats,
        exampleCounts: promptPack.exampleCounts,
      },
      analysis: analysisResult.analysisMeta,
      classification: classificationResult.meta,
      prompts: promptPack.prompts,
      profiles,
      brandContext,
      commonPatterns,
    };

    internalCache = {
      index,
      records: classifiedRecords,
      profiles,
      stats,
      brandContext,
      commonPatterns,
      analysis: analysisResult.analysisMeta,
      classification: classificationResult.meta,
      dynamicBudgetConfig: computeBudgetConfig(stats),
      defaultPersona: resolveDefaultPersona(stats),
    };

    saveCacheToDisk();
    return { ...publicCache, cached: false };
  }

  function getCurrent() {
    return publicCache;
  }

  function clearCache() {
    publicCache = null;
    internalCache = null;
    try {
      if (fs.existsSync(cacheFilePath)) {
        fs.unlinkSync(cacheFilePath);
      }
    } catch (err) {
      console.warn(`Failed to delete cache file: ${err.message}`);
    }
    return { cleared: true };
  }

  function resolvePrompt(params = {}) {
    if (!publicCache || !internalCache) {
      return null;
    }

    const requestedMode = STYLE_MODES.includes(params.styleMode)
      ? params.styleMode
      : 'auto';
    const styleBudgetMode = STYLE_BUDGET_MODES.includes(params.styleBudgetMode)
      ? params.styleBudgetMode
      : 'quality';
    const includeTopicAndSlug = params.includeTopicAndSlug !== false;
    const outputLanguage = params.outputLanguage || DEFAULT_OUTPUT_LANGUAGE;
    const inputForClassification = String(params.userPrompt || '').trim();
    const extraContext = String(params.extraSystemPrompt || '').trim();
    const queryText = [inputForClassification, extraContext].filter(Boolean).join('\n');

    let resolvedMode = requestedMode;
    let classification = null;
    if (requestedMode === 'auto') {
      classification = resolvePersonaFromIndex({
        index: internalCache.index,
        queryText,
        fallbackPersona: internalCache.defaultPersona,
      });
      resolvedMode = classification.persona || internalCache.defaultPersona;
    } else {
      classification = {
        persona: requestedMode,
        source: 'requested',
      };
    }

    const budgetConfig = internalCache.dynamicBudgetConfig || DEFAULT_BUDGET_CONFIG;
    const budget = budgetConfig[styleBudgetMode] || budgetConfig.quality;
    const factBlock = extractFactsFromInput(queryText);
    const examples = retrieveFewShotExamples({
      index: internalCache.index,
      persona: resolvedMode,
      queryText,
      maxSamples: budget.examples,
      maxExampleChars: budget.maxExampleChars,
    });

    const blocks = buildPromptBlocks({
      brandContext: internalCache.brandContext,
      outputLanguage,
      persona: resolvedMode,
      profile: internalCache.profiles[resolvedMode] || ZERO_PROFILE,
      commonPatterns: internalCache.commonPatterns,
      styleGuide: internalCache.brandContext.styleGuide || null,
      factBlock,
      examples,
      includeTopicAndSlug,
      extraSystemPrompt: extraContext,
      trained: true,
    });
    const prompt = stringifyPromptBlocks(blocks);

    return {
      prompt,
      blocks,
      fixedBlockIds: blocks.map((block) => block.id),
      resolvedMode,
      classification,
      styleBudgetMode,
      includeTopicAndSlug,
      factBlock,
      retrievedExamples: examples,
      retrievedExampleIds: examples.map((item) => item.id),
      approxPromptTokens: approxTokens(prompt),
    };
  }

  function getValidationProfile(resolvedMode) {
    if (!internalCache || !internalCache.profiles) {
      return null;
    }
    return internalCache.profiles[resolvedMode] || null;
  }

  return {
    train,
    getCurrent,
    clearCache,
    resolvePrompt,
    validateOutputQuality,
    getValidationProfile,
  };
}

module.exports = {
  STYLE_MODES,
  STYLE_BUDGET_MODES,
  CONSISTENCY_MODES,
  LANGUAGE_NAMES,
  cleanMessageContent,
  classifyMessagePersona,
  createStyleTrainer,
  findDefaultTrainingFile,
  normalizeForSimilarity,
  jaccardSimilarity,
  recommendGenerationControls,
  extractCommonPatterns,
  computeBudgetConfig,
  extractEmbedText,
  extractAttachmentInfo,
  buildAIAnalysisPrompt,
  sampleMessagesForAI,
  buildChunkedStyleAnalysisInputs,
  buildFinalStyleSynthesisPrompt,
};
