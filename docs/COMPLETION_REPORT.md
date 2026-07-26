# Project Ember — Vertical Slice Completion Report

อัปเดตล่าสุด: 2026-07-26

## วงจรที่รองรับ

`Starting Memory → Forest → Survival/Camp → Mira → Craft Build → Cave → Push/Return → Boss → Death/Victory → Chronicle → New Loop → Echo`

## Gates

- Gate A: tap-to-move, context action และ gather แบบกัน double reward
- Gate B: action-based nourishment, camp rest และ supply warnings
- Gate C: Sword/Bow loadout, Sword Guard/Counter, Poison Coating และ Venomous Heart modifier
- Gate D: enemy phases, summons, poison และ Venom Cone telegraph
- Gate E: Mira, Alchemy, cave loot และ push/return summary
- Gate F: death-lock, Chronicle, Starting Memory, Ember, Victory และ Echo

## Reliability

- Save: IndexedDB `current`, `backup`, `death-lock`
- Persisted run state: time, HP, nourishment, position, inventory, equipped weapon, gathered nodes, defeated forest threats, Mira, camp storage, relics, build tags และ key events
- Scene transitions save ก่อน combat/cave
- Death Chronicle อ่าน build/event จริงจาก run
- Victory reconciliation รวม loot และหัก consumable ที่ใช้จริงก่อนปิดลูป

## Content lock

- 1 biome: Temperate Forest
- 4 POIs: abandoned camp, Mira, mini cave, echo site
- Resources: wood, stone, berry, fiber, herb
- Forest enemies: Wolf, Spider
- Weapons: Sword, Bow
- Build: Poison Bow
- Relics: Venomous Heart, Ancient Compass, Ember Keeper
- Boss: Spider Matriarch
- Exploration rules: deterministic weather/exposure and Ancient Compass POI reveal

## Quality checks

ใช้คำสั่ง:

```bash
npm run check
npm test
npm run build
```

ทดสอบ browser ที่ viewport 390×844 และตรวจ console error/warning ก่อนส่งแต่ละ milestone

Automated checks ยืนยันกฎและความถูกต้องเชิงเทคนิค ส่วน Acceptance ที่วัดความเข้าใจ ความรู้สึก หรือความอยากเล่นต่อใน Gate A–F ต้องยืนยันแยกด้วย moderated playtest จากผู้เล่นจริง จึงยังไม่ถือว่าผ่านเชิงคุณภาพจาก test suite เพียงอย่างเดียว

## Deferred beyond the Vertical Slice

- Content หลาย biome และ story campaign
- Full sprite/animation set
- Dedicated accessibility/audio settings
- Cloud save, accounts, multiplayer และ telemetry
