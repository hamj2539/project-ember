# Project Ember — GDD Vertical Slice v0.4

## v0.5 Multi-Region addendum

```text
Temperate Forest → Ashen Grove → Ruined Wetlands → Cave variant → Boss
```

Each region has an isolated deterministic seed, gathered-resource state and
defeated-enemy state. Travel is a committed save boundary. Reloading returns to
the same region without regenerating completed content. The first cave POI is a
region exit; the final cave POI enters the dungeon.

Region exits show travel time and supply risk before confirmation. Travel
consumes action-based game time and nourishment; critically low HP or
nourishment blocks departure until the player recovers.

Before leaving a region, the player must gather three nodes, defeat one threat
and resolve that biome's signature POI. Exit UI and Journal expose this
checklist rather than hiding progression requirements.

At a ready exit, the player chooses a Direct Route or Safe Trail. Direct is
faster and preserves food; Safe spends one Berry and 30 additional minutes to
lower travel risk by one tier. A failed save rolls the decision back atomically.

## 1. High concept

เกม Survival Roguelike สำหรับเว็บที่ผู้เล่นเริ่มใหม่ในโลกสุ่ม เอาตัวรอด สำรวจ และประกอบ Build จากสิ่งที่พบ เมื่อตาย โลก ฐาน และตัวละครในลูปนั้นหายไป แต่ความรู้และ Echo จากอดีตอาจกลับมาเปลี่ยนโลกในอนาคต

## 2. North Star และแรงขับ

- North Star: **ตายแล้วอยากเล่นต่อ**
- Discovery: “รอบหน้าจะเจออะไร?”
- Build experimentation: “ของที่พบรอบนี้จะต่อเป็น Build แบบไหน?”
- Decision core: **“กลับพร้อมสิ่งที่มี หรือเสี่ยงไปต่อ?”**
- Promise: **ไม่มีชีวิตไหนสูญเปล่า**

## 3. Design principles

1. Death must hurt, teach, and create possibility.
2. Known rules, unknown world.
3. Randomness ต้องเปลี่ยนการตัดสินใจ ไม่ใช่แค่เปลี่ยนหน้าตา
4. Survival สร้างการวางแผน ไม่ใช่งานเติมหลอด
5. Auto handles certainty; player handles uncertainty.
6. Do → Understand → Automate.
7. Synergy สำคัญกว่า raw stats.
8. โลกหนาแน่นและมีความหมาย ไม่จำเป็นต้องใหญ่
9. เกมหยุดรอเมื่อการตัดสินใจของผู้เล่นสำคัญ
10. ปิดเว็บแล้วโลกหยุด ไม่มี offline punishment

## 4. Vertical Slice flow

```text
เลือก Starting Memory
→ เกิดในป่าแบบสุ่ม
→ หาอาหาร ไม้ หิน และตั้งกองไฟ
→ คราฟต์ Sword หรือ Bow
→ พบและช่วย Mira
→ ปลด Alchemy Station + Poison Coating
→ สร้าง Poison Bow synergy
→ เข้าถ้ำ 3–5 ห้อง
→ Supply ลดและเกิดคำถามกลับ/ไปต่อ
→ สู้ Spider Matriarch
→ ชนะหรือตาย
→ Chronicle + Legacy
→ เริ่มลูปใหม่
→ พบ Lost Item หรือ Old Corpse จากลูปก่อน
```

Target run สำหรับ slice: 30–90 นาทีสะสม; early failure 10–20 นาที

## 5. Control model

### Exploration

- Tap-to-move บน square tile grid
- Real-time presentation แต่การกระทำใช้ game-time cost
- แตะวัตถุเพื่อเดินเข้า range และแสดง context action
- Auto path ทำได้เฉพาะเส้นทางที่รู้จัก
- Unknown POI, NPC, threat และ resource crisis หยุดเกมรอผู้เล่น

### Combat

- Tactical turn-based บน square grid ขนาดเล็ก
- Trivial encounter ใช้ quick resolve ในอนาคต; slice เน้น manual encounter
- การโจมตีอันตรายต้อง telegraph อย่างน้อย 1 turn

## 6. Portrait experience

หน้าจอแบ่งเป็น 4 เขต:

```text
┌──────────────────────┐
│ Status strip  10%    │
├──────────────────────┤
│                      │
│ World / Combat 58%   │
│                      │
├──────────────────────┤
│ Context tray  12%    │
├──────────────────────┤
│ Primary actions 20%  │
└──────────────────────┘
```

- HUD บนสุดแสดง HP, Nourishment, Exposure warning, เวลา และอากาศ
- World viewport ใช้พื้นที่มากที่สุด; กล้องจัดตัวละครต่ำกว่ากึ่งกลางเล็กน้อยเพื่อเห็นทางข้างหน้า
- Context tray แสดงสิ่งที่เลือก, risk และปุ่มเดียวที่สำคัญที่สุด
- Bottom navigation มี 4 จุด: Backpack, Craft, Camp/Build, Journal
- Combat แทน bottom navigation ด้วย 3 skill slots + Move/Attack/End Turn
- แผง Inventory/Crafting เป็น bottom sheet สูง 55–78% ไม่เปลี่ยนหน้าเต็มโดยไม่จำเป็น
- ปุ่มแตะขั้นต่ำ 48×48 CSS px; ระยะห่างขั้นต่ำ 8px
- ข้อมูลสำคัญห้ามสื่อด้วยสีอย่างเดียว

## 7. Systems in scope

### Survival

- Health
- Nourishment: ลดตามเวลาและกิจกรรม; Hungry → Weak → Starving → Critical
- Vertical Slice ยังไม่มี separate thirst, sanity หรือ disease simulation

### Inventory

- 18 slots
- Stackable items และ bulky item 2 slots
- Shared camp storage

### Crafting

- Field, Workbench และ Alchemy recipes
- Craft เป็น transaction: หักของและให้ผลลัพธ์พร้อมกัน

### Build

- Sword: melee, Guard/Counter identity
- Bow: ranged, ammo, preparation
- Poison Coating + Bow + Mira = first visible synergy

### NPC

- Mira คนเดียว
- Recruitment event, Trust 0–3, Alchemy capability
- Slice ไม่ทำ individual hunger, schedule, romance หรือ social simulation

### Death / Legacy / Echo

- Lost: run world, camp, inventory, current NPC state
- Remembered: chronicle, discovered blueprint, starting memory
- Echo slice: Lost Item หรือ Old Corpse
- Death flow ต้องกลับสู่ New Loop ได้ภายใน 30 วินาทีเมื่อ skip summary

## 8. Vertical Slice content

- Biome: Temperate Forest
- Region: 1 active region + mini cave
- POI: abandoned camp, Mira event, cave entrance, echo site
- NPC: Mira
- Weapons: Sword, Bow
- Enemies: Wolf, Spider, Spider Matriarch
- Relics: Venomous Heart, Ancient Compass, Ember Keeper
- Starting memories: Survivor’s Pack, Hunter’s Instinct
- Recipes: Campfire, Bandage, Sword, Bow, Arrow, Workbench, Alchemy Station, Poison Coating

## 9. Success gates

1. Portrait controls ใช้นิ้วโป้งเดียวได้สำหรับ exploration
2. ผู้เล่นเคยคิดว่า “เสบียงพอไหม?”
3. Sword กับ Bow เล่นต่างกันจริง
4. Mira ทำให้แผนของ run เปลี่ยน
5. ก่อนบอสมีจังหวะลังเลกลับ/ไปต่อ
6. ความตายอธิบายสาเหตุได้และไม่รู้สึกสุ่มโกง
7. Echo ทำให้ผู้เล่นเชื่อมโยงกับ run ก่อน
8. ผู้เล่นสมัครใจกดเริ่มลูปใหม่

## 10. Explicit non-goals

Landscape-first UI, multiplayer, login, cloud save, real-money gacha, city builder, farming ลึก, outposts, complex economy, party RPG, romance, huge skill tree, post-game และ full story
