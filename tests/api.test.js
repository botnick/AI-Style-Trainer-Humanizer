const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { createApp } = require('../server');

function createFixtureDataset(filePath) {
  fs.writeFileSync(filePath, JSON.stringify({
    guild: { id: 'g-test', name: 'TestServer', iconUrl: '' },
    channel: { id: 'c-test', name: 'test-announcements', type: 'GuildNews' },
    messages: [
      {
        id: '1',
        timestamp: '2026-01-01T10:00:00.000+07:00',
        content: '@everyone BK-2 outage. Investigating and fixing now. Check https://status.example.com',
        author: { name: 'admin-a' },
      },
      {
        id: '2',
        timestamp: '2026-01-01T11:00:00.000+07:00',
        content: 'Feature launch: player management dashboard is now available.',
        author: { name: 'admin-b' },
        embeds: [{ title: 'Dashboard Preview', description: 'Manage your server' }],
      },
      {
        id: '3',
        timestamp: '2026-01-01T12:00:00.000+07:00',
        content: 'ประกาศปรับเวลาปิดปรับปรุงประจำสัปดาห์เป็น 02:00-03:00 ตั้งแต่พรุ่งนี้',
        author: { name: 'admin-a' },
      },
      {
        id: '4',
        timestamp: '2026-01-01T13:00:00.000+07:00',
        content: 'ขอบคุณทุกคนที่ช่วยรายงานปัญหาเมื่อคืน ทีมเห็นทุกข้อความและขอบคุณที่อยู่กับเรา',
        author: { name: 'admin-b' },
      },
    ],
  }, null, 2), 'utf8');
}

function createAnalysisJson() {
  return JSON.stringify({
    summary: 'โทนสุภาพ เป็นกันเอง และไม่ดูเป็น AI',
    brandVoice: 'จริงใจ กระชับ และเป็นมนุษย์',
    toneAndMood: 'รับผิดชอบ อบอุ่น และตรงประเด็น',
    vocabularyAndPhrasing: 'ใช้คำง่าย อ่านลื่น ไม่ขายฝัน',
    sentenceRhythm: 'มีจังหวะสั้นยาวตามธรรมชาติ',
    formalityAndParticles: 'สุภาพแบบไม่แข็ง',
    formattingHabits: 'ชอบย่อหน้าสั้นและลิสต์เมื่อจำเป็น',
    structureAndFlow: 'เปิดเรื่องก่อนแล้วค่อยเติมรายละเอียดที่สำคัญ',
    personality: 'จริงใจ เห็นใจ และเชื่อถือได้',
    naturalImperfections: 'ฟังเหมือนคนในทีมพิมพ์เอง ไม่เนี้ยบเกินเหตุ',
    emojiUsage: 'ใช้เท่าที่จำเป็น',
    mentionUsage: 'ใช้เมื่อจำเป็นจริง ๆ',
    headingUsage: 'ใช้เมื่อข้อความยาว',
    lengthPreference: 'ความยาวพอดี อ่านจบเร็ว',
    signaturePhrases: ['อัปเดตสถานะล่าสุด', 'ขอบคุณที่รอ'],
    openings: ['อัปเดตสถานะล่าสุด', 'แจ้งให้ทราบ'],
    closings: ['ขอบคุณที่รอ', 'ขอบคุณทุกคนมากครับ'],
    forbiddenPatterns: ['translated by AI', 'as an AI', 'เรียนแจ้งเพื่อทราบว่า'],
    personaNotes: {
      incident_status: 'กระชับและคุม fact ให้แน่น',
      feature_promo: 'น่าอ่านแต่ไม่โอเวอร์',
      general_update: 'ตรงประเด็น',
      community_engagement: 'อบอุ่นและจริงใจ',
    },
  });
}

function createPersonaJson(userContent) {
  const records = JSON.parse(userContent);
  const mapping = {
    '1': 'incident_status',
    '2': 'feature_promo',
    '3': 'general_update',
    '4': 'community_engagement',
  };

  return JSON.stringify(records.map((record) => ({
    id: record.id,
    persona: mapping[record.id] || 'general_update',
  })));
}

function createFetchStub() {
  const capturedPayloads = [];

  const fakeFetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    capturedPayloads.push(body);
    const systemContent = String(body.messages?.[0]?.content || '');
    const userContent = String(body.messages?.[1]?.content || '');

    if (systemContent.includes('Return ONLY valid JSON array')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'persona-run',
          model: body.model,
          usage: { prompt_tokens: 180, completion_tokens: 60, total_tokens: 240 },
          choices: [{ message: { content: createPersonaJson(userContent) } }],
        }),
      };
    }

    if (systemContent.includes('Return ONLY valid JSON. No markdown, no code fences, no commentary.')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'analysis-run',
          model: body.model,
          usage: { prompt_tokens: 220, completion_tokens: 120, total_tokens: 340 },
          choices: [{ message: { content: createAnalysisJson() } }],
        }),
      };
    }

    const languageMatch = systemContent.match(/Output language:\s*([^.]+)\./i);
    const language = languageMatch ? languageMatch[1] : 'Thai';
    const conciseHint = systemContent.includes('Keep concise') ? ' Keep concise.' : '';
    const disclosureByLanguage = {
      English: 'Translated & adapted by AI.',
      Japanese: 'AIにより翻訳・文脈適応しています。',
      Korean: 'AI가 번역 및 맥락 적응을 수행했습니다.',
      Lao: 'ແປ ແລະ ປັບໃຫ້ເໝາະສົມໂດຍ AI',
      'Simplified Chinese': '由 AI 翻译并本地化适配',
    };
    const disclosureLine = disclosureByLanguage[language] || '';

    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: 'chat-run',
        model: body.model || 'google/gemini-2.5-flash',
        usage: {
          prompt_tokens: 120,
          completion_tokens: 60,
          total_tokens: 180,
        },
        choices: [
          {
            message: {
              content: [
                'Topic: BK-2 Service Update',
                'Slug: bk-2-service-update',
                '',
                'Content:',
                `BK-2 update for ${language}. Check https://status.example.com at 20:00.${conciseHint}`,
                disclosureLine,
              ].join('\n'),
            },
          },
        ],
      }),
    };
  };

  return { fakeFetch, capturedPayloads };
}

test('prompt config exposes canonical runtime config for the frontend', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'realms-config-'));
  const { fakeFetch } = createFetchStub();
  const { app } = createApp({
    cwd: tempDir,
    autoTrainOnStart: false,
    fetchImpl: fakeFetch,
  });

  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address();
  let response = await fetch(`http://127.0.0.1:${port}/api/prompt-config`);
  assert.equal(response.status, 200);

  const data = await response.json();
  assert.equal(data.training.analysisRequired, true);
  assert.equal(data.canonicalFields.extraSystemPrompt, 'extraSystemPrompt');
  assert.ok(Array.isArray(data.presets));
  assert.ok(Array.isArray(data.outputLanguages));
  assert.ok(data.outputLanguages.some((item) => item.code === 'th'));

  response = await fetch(`http://127.0.0.1:${port}/api/chat/stats`);
  assert.equal(response.status, 200);
  const stats = await response.json();
  assert.equal(stats.empty, true);
  assert.equal(stats.type, 'empty');
});

test('style training requires API key and preserves trained flow contracts', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'realms-style-'));
  const fixturePath = path.join(tempDir, 'announcement.json');
  createFixtureDataset(fixturePath);

  const { fakeFetch, capturedPayloads } = createFetchStub();
  const { app } = createApp({
    cwd: tempDir,
    autoTrainOnStart: false,
    fetchImpl: fakeFetch,
  });

  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const originalApiKey = process.env.OPENROUTER_API_KEY;

  process.env.OPENROUTER_API_KEY = '';
  let response;
  let body;
  try {
    response = await fetch(`${baseUrl}/api/style/train`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath: fixturePath, force: true }),
    });
    assert.equal(response.status, 400);
    body = await response.json();
    assert.match(String(body.error || ''), /api key is required/i);
  } finally {
    process.env.OPENROUTER_API_KEY = originalApiKey;
  }

  response = await fetch(`${baseUrl}/api/style/train`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filePath: fixturePath,
      force: true,
      apiKey: 'test-key',
      model: 'x-ai/grok-4.20-multi-agent',
    }),
  });
  assert.equal(response.status, 200);
  const trained = await response.json();
  assert.ok(trained.brandContext.styleGuide);
  assert.equal(trained.analysis.coverage, 'full_cleaned');
  assert.equal(trained.analysis.chunkCount, 1);
  assert.equal(trained.brandContext.guildName, 'TestServer');
  assert.ok(trained.prompts.incident_status.includes('File-Derived Style Guide'));
  assert.ok(trained.prompts.community_engagement);
  assert.equal(
    capturedPayloads.filter((payload) => String(payload.messages?.[0]?.content || '').includes('Return ONLY valid JSON. No markdown, no code fences, no commentary.')).length,
    2,
  );

  response = await fetch(`${baseUrl}/api/style/current`);
  assert.equal(response.status, 200);
  body = await response.json();
  assert.equal(body.brandContext.styleGuide.brandVoice, 'จริงใจ กระชับ และเป็นมนุษย์');

  response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-key',
      model: 'google/gemini-2.5-flash',
      userPrompt: 'Please write outage recovery update for BK-2 at 20:00 with status URL https://status.example.com',
      systemPrompt: 'Keep concise',
      useTrainedStyle: true,
      styleMode: 'auto',
      outputLanguage: 'en',
      consistencyMode: 'strict',
      includeTopicAndSlug: true,
      temperature: 0.9,
    }),
  });
  assert.equal(response.status, 200);
  const chat = await response.json();
  assert.equal(chat.styleInfo.applied, true);
  assert.equal(chat.styleInfo.styleBudgetMode, 'quality');
  assert.equal(chat.topic, 'BK-2 Service Update');
  assert.equal(chat.slug, 'bk-2-service-update');
  assert.equal(typeof chat.statsForNerds, 'object');
  assert.equal(chat.statsForNerds.request.outputLanguage, 'en');
  assert.equal(typeof chat.statsForNerds.encoding.languageMixSummary.output.latinChars, 'number');
  assert.ok(chat.statsForNerds.promptComposition.fixedSystemBlocks.includes('file_derived_style_guide'));
  assert.ok(chat.outputText.includes('Translated & adapted by AI.'));
  assert.equal(chat.styleInfo.qualityReport?.ok, true);

  const latestChatPayload = capturedPayloads[capturedPayloads.length - 1];
  assert.equal(latestChatPayload.temperature <= 0.25, true);
  assert.equal(latestChatPayload.top_p, 0.8);
  assert.ok(latestChatPayload.messages[0].content.includes('Output language: English.'));
  assert.ok(latestChatPayload.messages[0].content.includes('Keep concise'));

  response = await fetch(`${baseUrl}/api/chat/consistency-check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-key',
      model: 'google/gemini-2.5-flash',
      userPrompt: 'Please write outage recovery update for BK-2',
      useTrainedStyle: true,
      styleMode: 'incident_status',
      outputLanguage: 'ja',
      styleBudgetMode: 'balanced',
      consistencyMode: 'strict',
      includeTopicAndSlug: true,
      runs: 3,
      similarityThreshold: 0.6,
    }),
  });
  assert.equal(response.status, 200);
  const consistency = await response.json();
  assert.equal(consistency.runs, 3);
  assert.equal(consistency.outputs.length, 3);
  assert.equal(typeof consistency.passed, 'boolean');
  assert.ok(consistency.usageTotals.totalTokens > 0);

  const consistencyPayloads = capturedPayloads.filter((payload) => (
    String(payload.messages?.[0]?.content || '').includes('Output language: Japanese.')
  ));
  assert.equal(consistencyPayloads.length >= 3, true);
  assert.ok(consistency.outputs.every((item) => item.text.includes('AIにより翻訳・文脈適応しています。')));

  response = await fetch(`${baseUrl}/api/chat/stats`);
  assert.equal(response.status, 200);
  body = await response.json();
  assert.equal(body.type, 'consistency-check');
});

test('chat rejects unsupported outputLanguage', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'realms-style-lang-'));
  const { fakeFetch } = createFetchStub();
  const { app } = createApp({
    cwd: tempDir,
    autoTrainOnStart: false,
    fetchImpl: fakeFetch,
  });

  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-key',
      userPrompt: 'hello',
      outputLanguage: 'invalid-lang',
    }),
  });

  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(String(body.error || ''), /outputLanguage must be one of/i);
});
