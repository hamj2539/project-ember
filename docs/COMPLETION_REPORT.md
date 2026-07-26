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
- Campaign/loop seed สร้างแผนที่ใหม่ ส่วน reload ใช้ seed เดิมจาก Save
- Generated forest รับประกันว่า POI, ศัตรู และทรัพยากรเข้าถึงได้จากจุดเริ่ม

## Post-slice expansion

### v0.5 Multi-Region foundation

- Fixed route: Temperate Forest → Ashen Grove → Ruined Wetlands → Cave/Boss
- The first region's cave POI is now a travel exit
- Region-specific deterministic seeds
- Gathered resources and defeated threats persist independently per region
- Save-before-travel and reload into the current region
- Route consequences: Wraith, Poison+Mira and Bleed trails select cave paths
- Route-specific cave entry rewards and visible path reason
- Victory Chronicle records both completed regions and the full route
- Ruined Wetlands adds Mire Stalker, Bog Leech and Blackwater/Sunken Road events
- Travel risk preview, 45/60-minute costs, supply warnings and lethal-state guard
- Wetlands Antidote build: Blackwater Moss → Mire Antidote → poison cleanse
- Route Journal: region status, progress counts, travel history and Cave forecast
- Regional POIs replace duplicated Mira markers in Ashen Grove and Wetlands
- Biome hazards: Exposure, Ash Heat and Mire Fog with shelter mitigation
- Region objective gates prevent skipping biome content before travel/Cave
- Travel choice: Direct Route versus slower Berry-funded Safe Trail
- Regional event choices give Ash Shrine and Sunken Archive two persistent outcomes each
- Regional event outcomes now alter the Cave path and its entry preparation reward
- Drowned Vault adds a third five-room Cave route with Wetlands-specific loot
- Bog Colossus adds a Wetlands boss with a telegraphed Miasma Slam
- Each boss now has a distinct telegraph name, warning message and tile color
- Regional choices now unlock story chapters and one of five persistent campaign endings
- Each campaign ending now echoes into the opening and Journal of the next loop
- Campaign endings grant a small one-time Legacy Boon when the next run starts
- Boss readiness now checks live Cave loot and boss-specific countermeasures
- Venom Cone and Miasma Slam now apply Poison that validates Antidote preparation
- Optional Cave rooms now award a distinct route-specific Relic
- Cave room, loot, gate and outcome copy now matches all three route identities
- Region travel now resolves deterministic route-specific encounters
- Regional event choices now expose meaningful HP and time trade-offs
- Regional events now block choices projected to become lethal from time or hazards
- Travel choices now preview seeded encounter time and block lethal route outcomes
- Gate G now has an automated save/reload and route-to-ending regression suite
- Phaser remains Arcade-only and now has an explicit 1.3 MB vendor chunk budget
- Portrait shell sizing now preserves 9:16 without stretching on 390×844 screens
- Gate G automated coverage added; player acceptance remains pending

- Map Code แบบสั้นสำหรับตรวจสอบ seed ระหว่าง playtest
- Reset สร้าง campaign seed ใหม่ และลูปใหม่สร้าง loop seed ใหม่
- Item rarity: Common, Uncommon และ Rare
- Echo เลือกไอเท็มและจำนวนแบบ seeded ตาม rarity พร้อม Preview ก่อนรับ
- Echo ไม่ถูก consume เมื่อกระเป๋าเต็ม
- Audio toggle และ Reduced Motion บันทึกใน local preferences
- High Contrast, Large Text และ keyboard exploration controls
- Sprite atlas 16 ชิ้นสำหรับผู้เล่น ศัตรู ทรัพยากร POI และ combat effects
- WebP sprite payload 325 KB จาก PNG เดิมประมาณ 1.47 MB
- แยก Phaser Arcade-only vendor chunk เพื่อ browser cache; game code chunk ประมาณ 117 KB

## Content lock

- 2 seeded biomes: Temperate Forest and Ashen Grove
- 4 POIs: abandoned camp, Mira, mini cave, echo site
- Resources: wood, stone, berry, fiber, herb
- World enemies: Wolf, Spider, Boar, Ember Wraith
- Weapons: Sword, Bow
- Builds: Poison Bow and Bleed Sword
- Relics: Venomous Heart, Ancient Compass, Ember Keeper
- Seeded caves: Spider Nest / Ashen Hollow
- Bosses: Spider Matriarch / Ash Wyrm
- Story campaign: 3 chapters with five event types
- Exploration rules: deterministic weather/exposure and Ancient Compass POI reveal

## Quality checks

ใช้คำสั่ง:

```bash
npm run check
npm test
npm run build
```

ทดสอบ browser ที่ viewport 390×844 และตรวจ console error/warning ก่อนส่งแต่ละ milestone

ผ่าน full-loop smoke test จากผู้ใช้หนึ่งรอบ รวม combat return, Chronicle, new loop และ reset/map-seed flow

Automated checks ยืนยันกฎและความถูกต้องเชิงเทคนิค ส่วน Acceptance ที่วัดความเข้าใจ ความรู้สึก หรือความอยากเล่นต่อใน Gate A–F ต้องยืนยันแยกด้วย moderated playtest จากผู้เล่นจริง จึงยังไม่ถือว่าผ่านเชิงคุณภาพจาก test suite เพียงอย่างเดียว

## Deferred beyond the Vertical Slice

- Content หลาย biome และ story campaign
- Full frame-by-frame animation set
- Accessibility เพิ่มเติม เช่น text scaling, high contrast และ remappable controls
- Cloud save, accounts, multiplayer และ telemetry
