const express = require('express');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const {
  STYLE_MODES,
  STYLE_MODE_OPTIONS,
  STYLE_BUDGET_MODES,
  STYLE_BUDGET_OPTIONS,
  CONSISTENCY_MODES,
  CONSISTENCY_OPTIONS,
  DEFAULT_OUTPUT_LANGUAGE,
  DEFAULT_CHAT_MODEL,
  DEFAULT_TRAINING_ANALYSIS_MODEL,
  OUTPUT_LANGUAGE_KEYS,
  PRESET_BASE_RULES,
  parseOutputLanguage,
  getOutputLanguageMeta,
  getPromptPresetList,
} = require('./promptConfig');
const {
  buildPromptBlocks,
  stringifyPromptBlocks,
  ZERO_PROFILE,
} = require('./promptComposer');
const {
  createStyleTrainer,
  findDefaultTrainingFile,
  recommendGenerationControls,
  jaccardSimilarity,
} = require('./styleTrainer');

function countLines(value) {
  return String(value || '').split(/\r?\n/g).length;
}

function approxTokens(value) {
  return Math.ceil(String(value || '').length / 4);
}

function summarizeFacts(text) {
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

function buildLanguageMixSummary(text) {
  const source = String(text || '');
  const summary = {
    chars: source.length,
    latinChars: 0,
    thaiChars: 0,
    laoChars: 0,
    cjkChars: 0,
    digitChars: 0,
    whitespaceChars: 0,
    otherChars: 0,
  };

  for (const char of source) {
    if (/\s/u.test(char)) {
      summary.whitespaceChars += 1;
      continue;
    }
    if (/[A-Za-z]/u.test(char)) {
      summary.latinChars += 1;
      continue;
    }
    if (/[0-9]/u.test(char)) {
      summary.digitChars += 1;
      continue;
    }

    const code = char.codePointAt(0);
    if (code >= 0x0E00 && code <= 0x0E7F) {
      summary.thaiChars += 1;
      continue;
    }
    if (code >= 0x0E80 && code <= 0x0EFF) {
      summary.laoChars += 1;
      continue;
    }
    if (
      (code >= 0x3040 && code <= 0x30FF)
      || (code >= 0x31F0 && code <= 0x31FF)
      || (code >= 0x4E00 && code <= 0x9FFF)
      || (code >= 0xAC00 && code <= 0xD7AF)
    ) {
      summary.cjkChars += 1;
      continue;
    }
    summary.otherChars += 1;
  }

  return summary;
}

function buildEncodingStats({ systemPrompt, userPrompt, outputText }) {
  const fields = {
    system: String(systemPrompt || ''),
    user: String(userPrompt || ''),
    output: String(outputText || ''),
  };

  const replacementCharCount = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, (value.match(/\uFFFD/g) || []).length]),
  );

  return {
    replacementCharCount,
    languageMixSummary: {
      system: buildLanguageMixSummary(fields.system),
      user: buildLanguageMixSummary(fields.user),
      output: buildLanguageMixSummary(fields.output),
    },
  };
}

function normalizeAssistantContent(content) {
  if (typeof content === 'string') {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') {
          return part;
        }
        if (!part || typeof part !== 'object') {
          return '';
        }
        if (typeof part.text === 'string') {
          return part.text;
        }
        if (typeof part.content === 'string') {
          return part.content;
        }
        if (part.type === 'text' && typeof part.value === 'string') {
          return part.value;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n')
      .trim();
  }

  if (content && typeof content === 'object') {
    if (typeof content.text === 'string') {
      return content.text.trim();
    }
    if (typeof content.content === 'string') {
      return content.content.trim();
    }
  }

  return '';
}

function parseTopicSlugFromOutput(outputText) {
  const source = String(outputText || '').replace(/\r\n/g, '\n').trim();
  if (!source) {
    return {
      topic: null,
      slug: null,
      outputText: '',
    };
  }

  const lines = source.split('\n');
  let topic = null;
  let slug = null;
  const bodyLines = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!topic) {
      const topicMatch = trimmed.match(/^Topic:\s*(.+)$/i);
      if (topicMatch) {
        topic = topicMatch[1].trim();
        continue;
      }
    }
    if (!slug) {
      const slugMatch = trimmed.match(/^Slug:\s*(.+)$/i);
      if (slugMatch) {
        slug = slugMatch[1].trim();
        continue;
      }
    }
    if (!bodyLines.length && /^Content:\s*$/i.test(trimmed)) {
      continue;
    }
    bodyLines.push(line);
  }

  const body = bodyLines.join('\n').trim();
  return {
    topic,
    slug,
    outputText: body || source,
  };
}

function buildPromptCompositionStats({ systemPrompt, blocks, styleInfo }) {
  return {
    promptChars: String(systemPrompt || '').length,
    promptLines: countLines(systemPrompt),
    approxPromptTokens: styleInfo?.approxPromptTokens || approxTokens(systemPrompt),
    fixedSystemBlocks: Array.isArray(styleInfo?.fixedSystemBlocks)
      ? styleInfo.fixedSystemBlocks
      : (Array.isArray(blocks) ? blocks.map((block) => block.id) : []),
    blockTitles: Array.isArray(blocks) ? blocks.map((block) => block.title) : [],
  };
}

function buildChatStatsForNerds({
  payload,
  systemPrompt,
  blocks,
  promptComposition,
  outputText,
  usage,
  styleInfo,
  consistencyMode,
  qualityReport,
}) {
  return {
    type: 'chat',
    request: {
      model: payload.model,
      useTrainedStyle: Boolean(payload.useTrainedStyle),
      requestedStyleMode: payload.styleMode,
      outputLanguage: payload.outputLanguage,
      styleBudgetMode: payload.styleBudgetMode,
      consistencyMode,
      includeTopicAndSlug: Boolean(payload.includeTopicAndSlug),
      temperature: payload.temperature,
      maxTokens: payload.maxTokens,
      extraSystemPromptChars: String(payload.extraSystemPrompt || '').length,
      userPromptChars: String(payload.userPrompt || '').length,
    },
    promptComposition,
    encoding: buildEncodingStats({
      systemPrompt,
      userPrompt: payload.userPrompt,
      outputText,
    }),
    usage: usage || null,
    response: {
      outputChars: String(outputText || '').length,
      outputLines: countLines(outputText),
    },
    styleInfo,
    qualityReport: qualityReport || null,
  };
}

function composeSystemPrompt({
  styleTrainer,
  useTrainedStyle,
  styleMode,
  styleBudgetMode,
  includeTopicAndSlug,
  userPrompt,
  extraSystemPrompt,
  outputLanguage,
}) {
  const requestedMode = STYLE_MODES.includes(styleMode) ? styleMode : 'auto';
  const requestedBudgetMode = STYLE_BUDGET_MODES.includes(styleBudgetMode)
    ? styleBudgetMode
    : (useTrainedStyle ? 'quality' : 'balanced');

  if (useTrainedStyle) {
    const trained = styleTrainer.resolvePrompt({
      styleMode: requestedMode,
      styleBudgetMode: requestedBudgetMode,
      includeTopicAndSlug,
      userPrompt,
      extraSystemPrompt,
      outputLanguage,
    });

    if (trained) {
      return {
        systemPrompt: trained.prompt,
        blocks: trained.blocks,
        styleInfo: {
          applied: true,
          requested: true,
          requestedMode,
          requestedBudgetMode,
          requestedTopicSlug: includeTopicAndSlug,
          resolvedMode: trained.resolvedMode,
          styleBudgetMode: trained.styleBudgetMode,
          outputLanguage,
          reason: 'trained_style_applied',
          classification: trained.classification,
          retrievedExamples: trained.retrievedExamples,
          retrievedExampleIds: trained.retrievedExampleIds,
          approxPromptTokens: trained.approxPromptTokens,
          factSummary: trained.factBlock,
          factBlock: trained.factBlock,
          fixedSystemBlocks: trained.fixedBlockIds,
        },
      };
    }
  }

  const fallbackMode = requestedMode === 'auto' ? 'general_update' : requestedMode;
  const factBlock = summarizeFacts([userPrompt, extraSystemPrompt].filter(Boolean).join('\n'));
  const blocks = buildPromptBlocks({
    brandContext: {},
    outputLanguage,
    persona: fallbackMode,
    profile: ZERO_PROFILE,
    commonPatterns: {},
    styleGuide: null,
    factBlock,
    examples: [],
    includeTopicAndSlug,
    extraSystemPrompt,
    trained: false,
  });
  const systemPrompt = stringifyPromptBlocks(blocks);

  return {
    systemPrompt,
    blocks,
    styleInfo: {
      applied: false,
      requested: Boolean(useTrainedStyle),
      requestedMode,
      requestedBudgetMode,
      requestedTopicSlug: includeTopicAndSlug,
      resolvedMode: fallbackMode,
      styleBudgetMode: requestedBudgetMode,
      outputLanguage,
      reason: useTrainedStyle ? 'trained_cache_missing_fallback_to_untrained' : 'untrained_prompt',
      classification: {
        persona: fallbackMode,
        source: useTrainedStyle ? 'fallback_untrained' : 'untrained_default',
      },
      retrievedExamples: [],
      retrievedExampleIds: [],
      approxPromptTokens: approxTokens(systemPrompt),
      factSummary: factBlock,
      factBlock,
      fixedSystemBlocks: blocks.map((block) => block.id),
    },
  };
}

function extractErrorMessage(error) {
  if (!error) {
    return 'Unknown error.';
  }
  return error.message || String(error);
}

function createApp(options = {}) {
  const cwd = options.cwd || process.cwd();
  const fetchImpl = options.fetchImpl || global.fetch;
  const autoTrainOnStart = options.autoTrainOnStart !== false;
  const styleTrainer = createStyleTrainer({ cwd });
  const app = express();
  const publicDir = path.join(cwd, 'public');
  let lastChatStats = null;

  if (typeof fetchImpl !== 'function') {
    throw new Error('A fetch implementation is required.');
  }

  async function callOpenRouter({
    apiKey,
    model,
    messages,
    temperature,
    top_p,
    max_tokens,
  }) {
    const response = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
        'X-Title': process.env.OPENROUTER_APP_NAME || 'AI Realms',
      },
      body: JSON.stringify({
        model,
        temperature,
        top_p,
        max_tokens,
        messages,
      }),
    });

    const data = await response.json().catch(async () => {
      const text = await response.text();
      throw new Error(text || `OpenRouter request failed with status ${response.status}.`);
    });

    if (!response.ok) {
      const detail = data?.error?.message || data?.error || data?.message || response.statusText;
      throw new Error(`OpenRouter request failed: ${detail}`);
    }

    return data;
  }

  function createTrainingAiRunner({ apiKey, model }) {
    return async function runTrainingTask(taskPayload) {
      const isPersonaTask = taskPayload.task === 'persona_classification';
      const isSynthesisTask = taskPayload.task === 'style_analysis_synthesis';
      const response = await callOpenRouter({
        apiKey,
        model,
        temperature: isPersonaTask ? 0 : 0.2,
        top_p: 0.9,
        max_tokens: isPersonaTask ? 2200 : (isSynthesisTask ? 2600 : 1800),
        messages: [
          { role: 'system', content: taskPayload.systemPrompt },
          { role: 'user', content: taskPayload.userContent },
        ],
      });

      return normalizeAssistantContent(response?.choices?.[0]?.message?.content);
    };
  }

  app.use(express.json({ limit: '4mb' }));
  app.use(express.static(publicDir));

  app.get('/api/prompt-config', (_req, res) => {
    res.json({
      outputLanguages: OUTPUT_LANGUAGE_KEYS.map((code) => getOutputLanguageMeta(code)),
      presets: getPromptPresetList(),
      presetBaseRules: PRESET_BASE_RULES,
      styleModes: STYLE_MODE_OPTIONS,
      styleBudgetModes: STYLE_BUDGET_OPTIONS,
      consistencyModes: CONSISTENCY_OPTIONS,
      training: {
        analysisRequired: true,
        defaultModel: DEFAULT_TRAINING_ANALYSIS_MODEL,
      },
      canonicalFields: {
        extraSystemPrompt: 'extraSystemPrompt',
        deprecatedAliases: ['systemPrompt'],
      },
    });
  });

  app.get('/api/style/current', (_req, res) => {
    const current = styleTrainer.getCurrent();
    if (!current) {
      res.status(404).json({ error: 'No trained style cache found.' });
      return;
    }
    res.json(current);
  });

  app.delete('/api/style/cache', (_req, res) => {
    styleTrainer.clearCache();
    res.json({ cleared: true, message: 'Style cache cleared.' });
  });

  app.post('/api/style/train', async (req, res) => {
    const filePath = req.body?.filePath;
    const force = Boolean(req.body?.force);
    const apiKey = String(req.body?.apiKey || process.env.OPENROUTER_API_KEY || '').trim();
    const model = String(req.body?.model || DEFAULT_TRAINING_ANALYSIS_MODEL).trim();

    if (!apiKey) {
      res.status(400).json({
        error: 'OpenRouter API key is required for training because AI style analysis is mandatory.',
      });
      return;
    }

    try {
      const aiRunner = createTrainingAiRunner({ apiKey, model });
      const result = await styleTrainer.train({
        filePath,
        force,
        analyzeWithAI: aiRunner,
        classifyWithAI: aiRunner,
      });
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error: 'Training failed.',
        details: extractErrorMessage(error),
      });
    }
  });

  app.get('/api/chat/stats', (_req, res) => {
    if (!lastChatStats) {
      res.json({
        type: 'empty',
        empty: true,
        message: 'No chat stats yet.',
      });
      return;
    }
    res.json(lastChatStats);
  });

  app.post('/api/chat', async (req, res) => {
    const apiKey = String(req.body?.apiKey || process.env.OPENROUTER_API_KEY || '').trim();
    if (!apiKey) {
      res.status(400).json({ error: 'OpenRouter API key is required.' });
      return;
    }

    const parsedLanguage = parseOutputLanguage(req.body?.outputLanguage);
    if (!parsedLanguage.valid) {
      res.status(400).json({
        error: `outputLanguage must be one of: ${OUTPUT_LANGUAGE_KEYS.join(', ')}`,
      });
      return;
    }

    const payload = {
      apiKey: '<redacted>',
      model: String(req.body?.model || DEFAULT_CHAT_MODEL).trim(),
      userPrompt: String(req.body?.userPrompt || ''),
      extraSystemPrompt: String(
        req.body?.extraSystemPrompt ?? req.body?.systemPrompt ?? '',
      ),
      useTrainedStyle: Boolean(req.body?.useTrainedStyle),
      styleMode: String(req.body?.styleMode || 'auto'),
      outputLanguage: parsedLanguage.value,
      styleBudgetMode: String(
        req.body?.styleBudgetMode || (req.body?.useTrainedStyle ? 'quality' : 'balanced'),
      ),
      consistencyMode: String(req.body?.consistencyMode || 'stable'),
      includeTopicAndSlug: req.body?.includeTopicAndSlug !== false,
      temperature: Number(req.body?.temperature ?? 0.7),
      maxTokens: Number(req.body?.maxTokens || 1024),
    };

    if (!payload.userPrompt.trim() && !payload.extraSystemPrompt.trim()) {
      res.status(400).json({ error: 'Please provide a user prompt or an extra system prompt.' });
      return;
    }

    const promptResult = composeSystemPrompt({
      styleTrainer,
      useTrainedStyle: payload.useTrainedStyle,
      styleMode: payload.styleMode,
      styleBudgetMode: payload.styleBudgetMode,
      includeTopicAndSlug: payload.includeTopicAndSlug,
      userPrompt: payload.userPrompt,
      extraSystemPrompt: payload.extraSystemPrompt,
      outputLanguage: payload.outputLanguage,
    });

    const controls = recommendGenerationControls({
      styleBudgetMode: promptResult.styleInfo.styleBudgetMode,
      consistencyMode: payload.consistencyMode,
      requestedTemperature: payload.temperature,
    });

    try {
      const raw = await callOpenRouter({
        apiKey,
        model: payload.model,
        temperature: controls.temperature,
        top_p: controls.top_p,
        max_tokens: payload.maxTokens,
        messages: [
          { role: 'system', content: promptResult.systemPrompt },
          { role: 'user', content: payload.userPrompt },
        ],
      });

      const assistantContent = normalizeAssistantContent(raw?.choices?.[0]?.message?.content);
      const parsed = parseTopicSlugFromOutput(assistantContent);
      const validationProfile = styleTrainer.getValidationProfile(promptResult.styleInfo.resolvedMode);
      const qualityReport = styleTrainer.validateOutputQuality({
        outputText: parsed.outputText,
        resolvedMode: promptResult.styleInfo.resolvedMode,
        factBlock: promptResult.styleInfo.factBlock,
        profile: validationProfile,
        outputLanguage: payload.outputLanguage,
      });

      const styleInfo = {
        ...promptResult.styleInfo,
        qualityReport,
      };

      const promptComposition = buildPromptCompositionStats({
        systemPrompt: promptResult.systemPrompt,
        blocks: promptResult.blocks,
        styleInfo,
      });
      const statsForNerds = buildChatStatsForNerds({
        payload,
        systemPrompt: promptResult.systemPrompt,
        blocks: promptResult.blocks,
        promptComposition,
        outputText: parsed.outputText,
        usage: raw?.usage || null,
        styleInfo: {
          ...styleInfo,
          factBlock: undefined,
        },
        consistencyMode: controls.consistencyMode,
        qualityReport,
      });
      lastChatStats = statsForNerds;

      res.json({
        id: raw?.id || null,
        model: raw?.model || payload.model,
        usage: raw?.usage || null,
        topic: parsed.topic,
        slug: parsed.slug,
        outputText: parsed.outputText,
        raw,
        styleInfo: {
          ...styleInfo,
          factBlock: undefined,
        },
        statsForNerds,
      });
    } catch (error) {
      const statsForNerds = {
        type: 'chat',
        request: payload,
        error: extractErrorMessage(error),
      };
      lastChatStats = statsForNerds;
      res.status(500).json({
        error: extractErrorMessage(error),
        statsForNerds,
      });
    }
  });

  app.post('/api/chat/consistency-check', async (req, res) => {
    const apiKey = String(req.body?.apiKey || process.env.OPENROUTER_API_KEY || '').trim();
    if (!apiKey) {
      res.status(400).json({ error: 'OpenRouter API key is required.' });
      return;
    }

    const parsedLanguage = parseOutputLanguage(req.body?.outputLanguage);
    if (!parsedLanguage.valid) {
      res.status(400).json({
        error: `outputLanguage must be one of: ${OUTPUT_LANGUAGE_KEYS.join(', ')}`,
      });
      return;
    }

    const runs = Math.max(1, Math.min(10, Number(req.body?.runs || 5)));
    const similarityThreshold = Number(req.body?.similarityThreshold || 0.72);
    const payload = {
      apiKey: '<redacted>',
      model: String(req.body?.model || DEFAULT_CHAT_MODEL).trim(),
      userPrompt: String(req.body?.userPrompt || ''),
      extraSystemPrompt: String(
        req.body?.extraSystemPrompt ?? req.body?.systemPrompt ?? '',
      ),
      useTrainedStyle: Boolean(req.body?.useTrainedStyle),
      styleMode: String(req.body?.styleMode || 'auto'),
      outputLanguage: parsedLanguage.value,
      styleBudgetMode: String(
        req.body?.styleBudgetMode || (req.body?.useTrainedStyle ? 'quality' : 'balanced'),
      ),
      consistencyMode: String(req.body?.consistencyMode || 'stable'),
      includeTopicAndSlug: req.body?.includeTopicAndSlug !== false,
      temperature: Number(req.body?.temperature ?? 0.7),
      maxTokens: Number(req.body?.maxTokens || 1024),
    };

    if (!payload.userPrompt.trim() && !payload.extraSystemPrompt.trim()) {
      res.status(400).json({ error: 'Please provide a user prompt or an extra system prompt.' });
      return;
    }

    const promptResult = composeSystemPrompt({
      styleTrainer,
      useTrainedStyle: payload.useTrainedStyle,
      styleMode: payload.styleMode,
      styleBudgetMode: payload.styleBudgetMode,
      includeTopicAndSlug: payload.includeTopicAndSlug,
      userPrompt: payload.userPrompt,
      extraSystemPrompt: payload.extraSystemPrompt,
      outputLanguage: payload.outputLanguage,
    });
    const controls = recommendGenerationControls({
      styleBudgetMode: promptResult.styleInfo.styleBudgetMode,
      consistencyMode: payload.consistencyMode,
      requestedTemperature: payload.temperature,
    });

    try {
      const outputs = [];
      const usageTotals = {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      };

      for (let round = 1; round <= runs; round += 1) {
        const raw = await callOpenRouter({
          apiKey,
          model: payload.model,
          temperature: controls.temperature,
          top_p: controls.top_p,
          max_tokens: payload.maxTokens,
          messages: [
            { role: 'system', content: promptResult.systemPrompt },
            { role: 'user', content: payload.userPrompt },
          ],
        });

        const assistantContent = normalizeAssistantContent(raw?.choices?.[0]?.message?.content);
        const parsed = parseTopicSlugFromOutput(assistantContent);
        const qualityReport = styleTrainer.validateOutputQuality({
          outputText: parsed.outputText,
          resolvedMode: promptResult.styleInfo.resolvedMode,
          factBlock: promptResult.styleInfo.factBlock,
          profile: styleTrainer.getValidationProfile(promptResult.styleInfo.resolvedMode),
          outputLanguage: payload.outputLanguage,
        });

        usageTotals.promptTokens += Number(raw?.usage?.prompt_tokens || 0);
        usageTotals.completionTokens += Number(raw?.usage?.completion_tokens || 0);
        usageTotals.totalTokens += Number(
          raw?.usage?.total_tokens
          || (Number(raw?.usage?.prompt_tokens || 0) + Number(raw?.usage?.completion_tokens || 0)),
        );

        outputs.push({
          round,
          topic: parsed.topic,
          slug: parsed.slug,
          text: parsed.outputText,
          qualityReport,
          usage: raw?.usage || null,
        });
      }

      const similarityMatrix = outputs.map((left) => (
        outputs.map((right) => Number(jaccardSimilarity(left.text, right.text).toFixed(4)))
      ));

      outputs.forEach((item, index) => {
        const row = similarityMatrix[index].filter((_, colIndex) => colIndex !== index);
        item.avgSimilarity = row.length
          ? Number((row.reduce((sum, value) => sum + value, 0) / row.length).toFixed(4))
          : 1;
      });

      const passTarget = Math.max(1, Math.ceil(runs * 0.8));
      const goodRuns = outputs.filter(
        (item) => item.avgSimilarity >= similarityThreshold && item.qualityReport?.ok !== false,
      ).length;
      const passed = goodRuns >= passTarget;

      const statsForNerds = {
        type: 'consistency-check',
        request: {
          ...payload,
          runs,
          similarityThreshold,
        },
        promptComposition: buildPromptCompositionStats({
          systemPrompt: promptResult.systemPrompt,
          blocks: promptResult.blocks,
          styleInfo: promptResult.styleInfo,
        }),
        encoding: buildEncodingStats({
          systemPrompt: promptResult.systemPrompt,
          userPrompt: payload.userPrompt,
          outputText: outputs.map((item) => item.text).join('\n\n'),
        }),
        usageTotals,
        verdict: {
          passed,
          goodRuns,
          runs,
          passTarget,
          similarityThreshold,
        },
        styleInfo: {
          ...promptResult.styleInfo,
          factBlock: undefined,
        },
      };
      lastChatStats = statsForNerds;

      res.json({
        outputs,
        similarityMatrix,
        passed,
        goodRuns,
        runs,
        passTarget,
        similarityThreshold,
        usageTotals,
        statsForNerds,
      });
    } catch (error) {
      const statsForNerds = {
        type: 'consistency-check',
        request: payload,
        error: extractErrorMessage(error),
      };
      lastChatStats = statsForNerds;
      res.status(500).json({
        error: extractErrorMessage(error),
        statsForNerds,
      });
    }
  });

  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    const indexPath = path.join(publicDir, 'index.html');
    if (!fs.existsSync(indexPath)) {
      res.status(404).send('Not found');
      return;
    }
    res.sendFile(indexPath);
  });

  if (autoTrainOnStart) {
    const defaultFile = findDefaultTrainingFile(cwd);
    const apiKey = String(process.env.OPENROUTER_API_KEY || '').trim();
    if (defaultFile && apiKey) {
      const aiRunner = createTrainingAiRunner({
        apiKey,
        model: DEFAULT_TRAINING_ANALYSIS_MODEL,
      });
      styleTrainer.train({
        absoluteFilePath: defaultFile,
        force: false,
        analyzeWithAI: aiRunner,
        classifyWithAI: aiRunner,
      }).catch((error) => {
        console.warn(`Auto-train skipped: ${extractErrorMessage(error)}`);
      });
    } else if (defaultFile && !apiKey) {
      console.warn('Default training file found, but OPENROUTER_API_KEY is missing so AI-required auto-train was skipped.');
    }
  }

  return {
    app,
    styleTrainer,
    composeSystemPrompt: (params) => composeSystemPrompt({ styleTrainer, ...params }),
    normalizeAssistantContent,
  };
}

function startServer(options = {}) {
  const port = Number(options.port || process.env.PORT || 3000);
  const { app } = createApp(options);
  return app.listen(port, () => {
    console.log(`AI Realms listening on http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  startServer,
  normalizeAssistantContent,
  composeSystemPrompt,
};
