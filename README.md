# AI Style Trainer & Humanizer

เทรนสไตล์งานเขียนจากไฟล์ Discord JSON แล้วนำผลไปสร้าง system prompt แบบยึดเสียงแบรนด์จากข้อมูลจริง เพื่อให้ output ดูเป็นมนุษย์ ลื่นไหล และสอดคล้องกับบริบทการใช้งานจริง

## สิ่งที่อัปเดตล่าสุด

- Training-first เต็มรูปแบบ: ใช้ `cleanedText` ทั้งชุดจากไฟล์จริง (รวม embed/attachment text) สำหรับ AI style analysis
- Full-cleaned multi-pass analysis: วิเคราะห์แบบแบ่ง chunk แล้วสังเคราะห์ผลรวมเป็น style guide เดียว
- Persona classification แบบทนทาน: `Retry + Repair + Fallback` ต่อ batch แทน fail ทันทีเมื่อ JSON เพี้ยน
- Quality guardrail: ถ้า fallback ratio สูงเกินค่าเริ่มต้น `0.40` ระบบจะ fail และไม่ทับ cache เดิม
- Prompt runtime มาตรฐานเดียวกันทุก flow: `role -> core brand rules -> anti-AI humanizer -> language -> persona -> file-derived style guide -> facts -> few-shot -> output contract -> final instruction`
- Preset และ `extraSystemPrompt` เป็น soft modifier เท่านั้น และห้าม override เสียงแบรนด์จากไฟล์
- ค่าเริ่มต้น trained flow ใช้ `styleBudgetMode=quality`

## นโยบายภาษา (Language Policy)

- ภาษาไทย (`th`): เน้น humanizer ไทยเต็มรูปแบบและไม่ต้องมีข้อความ disclosure ท้ายงาน
- ภาษาต่างประเทศ (`en`, `lo`, `zh`, `ja`, `ko`): ต้องเขียนแบบ native และ culturally adapted
- ถ้ามีมุก/สำนวนไทยที่แปลตรงแล้วไม่เข้าใจ ต้อง rewrite ให้เป็นบริบทภาษาปลายทาง
- ภาษาต่างประเทศต้องมี transparency footer ท้ายข้อความ (กำหนดต่อภาษาใน config)

## เตรียมข้อมูลเทรน

ใช้ [DiscordChatExporter](https://github.com/Tyrrrz/DiscordChatExporter) เพื่อ export channel เป็น JSON

1. ดาวน์โหลด DiscordChatExporter จากหน้า release
2. ใส่ token และเลือก server/channel
3. export เป็น `JSON`
4. วางไฟล์ไว้ในโปรเจกต์ (เช่น `./your-discord-export.json`)

## Setup

```bash
npm install
```

สร้างไฟล์ `.env`:

```env
OPENROUTER_API_KEY=your_key_here
STYLE_TRAINING_FILE=./your-discord-export.json
```

รันแอป:

```bash
npm start
```

เปิดที่ [http://localhost:3000](http://localhost:3000)

## API

| Endpoint | Method | คำอธิบาย |
|---|---|---|
| `/api/style/train` | POST | เทรนจากไฟล์ JSON และสร้าง prompt pack + style guide |
| `/api/style/current` | GET | ดู cache ที่ใช้งานอยู่ |
| `/api/style/cache` | DELETE | ลบ cache |
| `/api/chat` | POST | สร้างข้อความจาก trained/untrained flow |
| `/api/chat/consistency-check` | POST | ยิงหลายรอบเพื่อตรวจความคงเส้นคงวา |
| `/api/chat/stats` | GET | ดูสถิติการรันล่าสุด |

## Train Diagnostics (non-breaking fields)

ผลจาก `/api/style/train` จะมี diagnostics เพิ่มเพื่อ debug ได้ง่ายขึ้น เช่น:

- `analysis.coverage` เช่น `full_cleaned`
- `analysis.chunkCount`
- `analysis.analyzedRecordCount`
- `classification.personaRetryCount`
- `classification.personaRepairUsed`
- `classification.personaRepairCount`
- `classification.personaFallbackCount`
- `classification.personaFallbackRatio`

## Chat Options

| Parameter | Values | คำอธิบาย |
|---|---|---|
| `styleMode` | `auto`, `incident_status`, `feature_promo`, `general_update`, `community_engagement` | เลือก persona |
| `outputLanguage` | `th`, `en`, `lo`, `zh`, `ja`, `ko` | ภาษา output |
| `styleBudgetMode` | `quality`, `balanced`, `lean` | งบ prompt |
| `consistencyMode` | `strict`, `stable`, `creative` | โหมดความคงเส้นคงวา |

หมายเหตุ: หาก `useTrainedStyle=true` และไม่ได้ส่ง `styleBudgetMode` มา ระบบจะใช้ `quality` เป็นค่าเริ่มต้น

## Tests

```bash
npm test
```

