# AI Style Trainer & Humanizer

เทรนสไตล์การเขียนจาก Discord JSON แล้วใช้ AI สร้างเนื้อหาที่ดูเป็นมนุษย์ รองรับทุก Discord server และหลายภาษา

## วิธีเตรียมข้อมูล

ใช้ [DiscordChatExporter](https://github.com/tyrrrz/discordchatexporter) export ข้อมูลจาก Discord channel เป็น JSON

1. ดาวน์โหลด [DiscordChatExporter](https://github.com/tyrrrz/discordchatexporter/releases)
2. ใส่ Discord token → เลือก server → เลือก channel
3. Export เป็น **JSON** format
4. วางไฟล์ไว้ในโฟลเดอร์โปรเจกต์

## Setup

```bash
npm install
```

สร้าง `.env`:

```env
OPENROUTER_API_KEY=your_key_here
STYLE_TRAINING_FILE=./your-discord-export.json
```

```bash
npm start
```

เปิด http://localhost:3000

## API

| Endpoint | Method | Description |
|---|---|---|
| `/api/style/train` | POST | เทรนสไตล์จากไฟล์ JSON |
| `/api/style/current` | GET | ดู cache สไตล์ปัจจุบัน |
| `/api/style/cache` | DELETE | ล้าง cache |
| `/api/chat` | POST | ส่งข้อความให้ AI เขียน |
| `/api/chat/consistency-check` | POST | ทดสอบความสม่ำเสมอ |

### Chat Options

| Parameter | Values | Description |
|---|---|---|
| `styleMode` | `auto`, `incident_status`, `feature_promo`, `general_update`, `community_engagement` | เลือก persona |
| `outputLanguage` | `th`, `en`, `lo`, `zh`, `ja`, `ko` | ภาษา output |
| `styleBudgetMode` | `quality`, `balanced`, `lean` | ปริมาณข้อมูลใน prompt |
| `consistencyMode` | `strict`, `stable`, `creative` | ควบคุมความคงที่ |

## Tests

```bash
npm test
```
