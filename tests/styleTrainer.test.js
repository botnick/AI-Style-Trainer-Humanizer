const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  classifyMessagePersona,
  cleanMessageContent,
  createStyleTrainer,
  jaccardSimilarity,
  normalizeForSimilarity,
  extractCommonPatterns,
  computeBudgetConfig,
  extractEmbedText,
  extractAttachmentInfo,
  buildAIAnalysisPrompt,
} = require('../styleTrainer');

function createFixtureDataset(filePath) {
  fs.writeFileSync(filePath, JSON.stringify({
    guild: { id: 'g1', name: 'TestGuild', iconUrl: '' },
    channel: { id: 'c1', name: 'announcements', type: 'GuildNews' },
    messages: [
      {
        id: 'a1',
        timestamp: '2026-01-01T00:00:00+07:00',
        content: 'แจ้งอัปเดตสถานะ BK-2 เวลา 20:00 ระบบยังอยู่ระหว่างแก้ไข ติดตามได้ที่ https://status.example.com',
        author: { name: 'admin-1' },
      },
      {
        id: 'a2',
        timestamp: '2026-01-01T01:00:00+07:00',
        content: 'เปิดตัวแดชบอร์ดใหม่สำหรับจัดการเซิร์ฟเวอร์ ใช้งานได้แล้ววันนี้ พร้อมวิธีใช้งานเบื้องต้น',
        author: { name: 'admin-2' },
      },
      {
        id: 'a3',
        timestamp: '2026-01-01T02:00:00+07:00',
        content: 'ประกาศปรับเวลาปิดปรับปรุงประจำสัปดาห์เป็น 02:00-03:00 ตั้งแต่พรุ่งนี้',
        author: { name: 'admin-1' },
      },
      {
        id: 'a4',
        timestamp: '2026-01-01T03:00:00+07:00',
        content: 'ขอบคุณทุกคนที่ช่วยรายงานปัญหาเมื่อคืน ทีมเห็นทุกข้อความและขอบคุณที่อยู่กับเรา',
        author: { name: 'admin-2' },
      },
    ],
  }, null, 2), 'utf8');
}

function createAnalysisJson() {
  return JSON.stringify({
    summary: 'โทนแบรนด์สุภาพ เป็นกันเอง และฟังเหมือนคนในทีมสื่อสารเอง',
    brandVoice: 'จริงใจ ชัดเจน ไม่เวิ่น และไม่แข็ง',
    toneAndMood: 'อบอุ่น สุภาพ แต่ไม่เป็นทางการเกินไป',
    vocabularyAndPhrasing: 'ใช้คำไทยธรรมชาติ เน้นคำที่ตรงและไม่โอเวอร์',
    sentenceRhythm: 'สลับสั้นยาวตามจังหวะการอ่านจริง',
    formalityAndParticles: 'ใช้ครับ/ค่ะตามบริบทแบบพอดี',
    formattingHabits: 'ชอบแยกย่อหน้าและลิสต์สั้นเมื่อจำเป็น',
    structureAndFlow: 'เปิดด้วยประเด็นหลัก แล้วค่อยตามด้วยรายละเอียดสำคัญ',
    personality: 'รับผิดชอบ ตรงไปตรงมา และเห็นใจผู้อ่าน',
    naturalImperfections: 'ไม่พยายามเนี้ยบเกินจนดูเหมือนบทความจากบอท',
    emojiUsage: 'ใช้เท่าที่จำเป็นและไม่ฟุ่มเฟือย',
    mentionUsage: 'ใช้ mention เฉพาะตอนต้องการดึงความสนใจจริง ๆ',
    headingUsage: 'ใช้หัวข้อเมื่อข้อความยาวหรือมีหลายประเด็น',
    lengthPreference: 'โดยมากยาวพอดี อ่านจบเร็ว',
    signaturePhrases: ['อัปเดตสถานะล่าสุด', 'ขอบคุณที่รอ'],
    openings: ['อัปเดตสถานะล่าสุด', 'แจ้งให้ทราบ'],
    closings: ['ขอบคุณที่รอ', 'ขอบคุณทุกคนมากครับ'],
    forbiddenPatterns: ['translated by AI', 'ในฐานะ AI', 'เรียนแจ้งเพื่อทราบว่า'],
    personaNotes: {
      incident_status: 'ต้องกระชับและคุมข้อเท็จจริงให้แน่น',
      feature_promo: 'น่าอ่านแต่ไม่ขายฝันเกินจริง',
      general_update: 'ชัดเจนและตรงประเด็น',
      community_engagement: 'อบอุ่นและขอบคุณอย่างจริงใจ',
    },
  });
}

function createPersonaJson(records) {
  const mapping = {
    a1: 'incident_status',
    a2: 'feature_promo',
    a3: 'general_update',
    a4: 'community_engagement',
  };

  return JSON.stringify(records.map((record) => ({
    id: record.id,
    persona: mapping[record.id] || 'general_update',
  })));
}

test('cleanMessageContent removes non-informational lines and keeps useful text', () => {
  const input = [
    '@everyone',
    'https://status.example.com',
    ':partyblob: :partyblob: :partyblob: :partyblob:',
    '!!!',
    'System recovered successfully. Sorry for inconvenience.',
  ].join('\n');

  const result = cleanMessageContent(input);
  assert.equal(result.text, 'System recovered successfully. Sorry for inconvenience.');
  assert.equal(result.droppedReasons.mention_only, 1);
  assert.equal(result.droppedReasons.url_only, 1);
  assert.equal(result.droppedReasons.emoji_spam, 1);
  assert.equal(result.droppedReasons.symbol_only, 1);
});

test('extract helpers keep embed and attachment text', () => {
  const merged = cleanMessageContent('Server update announcement', {
    embedText: 'Realms Status - All systems operational',
    attachmentText: '[attachment: screenshot.png]',
  });
  assert.ok(merged.text.includes('Realms Status'));
  assert.ok(merged.text.includes('[attachment: screenshot.png]'));

  const embedText = extractEmbedText([
    { title: 'Realms Status', description: 'All systems go', fields: [] },
    { title: 'Another embed' },
  ]);
  assert.ok(embedText.includes('Realms Status'));
  assert.ok(embedText.includes('All systems go'));

  const attachmentText = extractAttachmentInfo([
    { fileName: 'screenshot.png' },
    { fileName: 'log.txt' },
  ]);
  assert.ok(attachmentText.includes('[attachment: screenshot.png]'));
  assert.ok(attachmentText.includes('[attachment: log.txt]'));
});

test('classifyMessagePersona remains a lightweight fallback helper', () => {
  const result = classifyMessagePersona('BK-2 outage update at 20:00 with https://status.example.com');
  assert.ok([
    'incident_status',
    'feature_promo',
    'general_update',
    'community_engagement',
  ].includes(result.persona));
  assert.equal(result.source, 'fallback');
});

test('computeBudgetConfig scales with dataset size', () => {
  const small = computeBudgetConfig({ keptMessages: 10 });
  const large = computeBudgetConfig({ keptMessages: 100 });

  assert.ok(small.quality.examples <= large.quality.examples);
  assert.ok(small.quality.maxExampleChars <= large.quality.maxExampleChars);
  assert.equal(large.quality.examples, 5);
});

test('extractCommonPatterns finds recurring patterns', () => {
  const records = [];
  for (let i = 0; i < 5; i += 1) {
    records.push({
      persona: 'incident_status',
      cleanedText: 'แจ้งให้ทราบ\nเซิร์ฟเวอร์ BK-2 มีปัญหา\nขอบคุณที่รอ',
      hasMassMention: true,
      hasBullets: false,
      hasHeading: false,
      hasEmoji: false,
    });
  }

  const patterns = extractCommonPatterns(records);
  assert.ok(Array.isArray(patterns.greetings.incident_status));
  assert.ok(Array.isArray(patterns.closings.incident_status));
  assert.ok(typeof patterns.structures.incident_status.flow === 'string');
});

test('buildAIAnalysisPrompt requests strict JSON style-guide output', () => {
  const prompt = buildAIAnalysisPrompt([
    { id: 'a1', persona: 'incident_status', cleanedText: 'แจ้งอัปเดตสถานะล่าสุด BK-2' },
    { id: 'a2', persona: 'feature_promo', cleanedText: 'เปิดตัวแดชบอร์ดใหม่แล้ววันนี้' },
  ], {
    guildName: 'TestGuild',
    channelName: 'announcements',
  });

  assert.ok(prompt.systemPrompt.includes('Return ONLY valid JSON'));
  assert.ok(prompt.systemPrompt.includes('"forbiddenPatterns"'));
  assert.ok(prompt.userContent.includes('TestGuild'));
});

test('trainer requires AI style analysis for training', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'style-trainer-required-'));
  const filePath = path.join(tempDir, 'announcement.json');
  createFixtureDataset(filePath);

  const trainer = createStyleTrainer({ cwd: tempDir });
  await assert.rejects(
    () => trainer.train({ filePath, force: true }),
    /AI style analysis is required for training/i,
  );
});

test('trainer stores structured style guide and resolves persona dynamically from retrieval', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'style-trainer-dynamic-'));
  const filePath = path.join(tempDir, 'announcement.json');
  createFixtureDataset(filePath);

  const trainer = createStyleTrainer({ cwd: tempDir });
  const result = await trainer.train({
    filePath,
    force: true,
    analyzeWithAI: async ({ task }) => {
      assert.equal(task, 'style_analysis');
      return createAnalysisJson();
    },
    classifyWithAI: async ({ task, batchRecords }) => {
      assert.equal(task, 'persona_classification');
      return createPersonaJson(batchRecords);
    },
  });

  assert.ok(result.brandContext.styleGuide);
  assert.equal(result.brandContext.styleGuide.brandVoice, 'จริงใจ ชัดเจน ไม่เวิ่น และไม่แข็ง');
  assert.ok(result.brandContext.styleGuide.forbiddenPatterns.includes('translated by AI'));
  assert.ok(result.prompts.incident_status.includes('File-Derived Style Guide'));

  const resolved = trainer.resolvePrompt({
    styleMode: 'auto',
    styleBudgetMode: 'quality',
    includeTopicAndSlug: true,
    userPrompt: 'ช่วยเขียนอัปเดต BK-2 เวลา 20:00 พร้อมลิงก์ https://status.example.com',
    extraSystemPrompt: 'Keep concise',
    outputLanguage: 'en',
  });

  assert.equal(resolved.resolvedMode, 'incident_status');
  assert.equal(resolved.classification.source, 'retrieval_dynamic');
  assert.ok(resolved.retrievedExamples.length >= 1);
  assert.ok(resolved.prompt.includes('Output language: English.'));
  assert.ok(resolved.prompt.includes('Do not append notes such as "translated by AI"'));
  assert.deepEqual(
    resolved.blocks.map((block) => block.id),
    [
      'role',
      'core_brand_rules',
      'anti_ai_humanizer_rules',
      'language_rules',
      'persona_rules',
      'file_derived_style_guide',
      'runtime_soft_modifiers',
      'facts',
      'few_shot_examples',
      'output_contract',
      'final_instruction',
    ],
  );
});

test('similarity helpers produce stable values', () => {
  const a = normalizeForSimilarity('System recovered on BK-2');
  const b = normalizeForSimilarity('System recovered on BK-2 now');
  const c = normalizeForSimilarity('New feature launch today');
  const ab = jaccardSimilarity(a, b);
  const ac = jaccardSimilarity(a, c);
  assert.equal(ab > ac, true);
  assert.equal(ab <= 1 && ab >= 0, true);
});
