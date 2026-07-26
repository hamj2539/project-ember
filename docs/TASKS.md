# Project Ember — Initial Task Board

ทำตามลำดับ Gate ห้ามเริ่มงานหลัง Gate จนกว่า Gate ปัจจุบันผ่าน

## Definition of Done สำหรับทุก Task

- TypeScript strict compile ผ่าน
- Tests ที่เกี่ยวข้องผ่าน
- `npm run build` ผ่าน
- Touch flow ทดสอบที่ 390×844
- ไม่มี scope เพิ่มนอก Task
- อัปเดตเอกสารถ้าสัญญา public เปลี่ยน

---

## CORE-001 — Project Bootstrap

**Goal:** เปิด Portrait Phaser shell ได้ทั้งมือถือและเดสก์ท็อป

**Requirements**

- Phaser 4.2, TypeScript, Vite, Vitest
- Logical canvas 540×960, FIT, CENTER_BOTH
- BootScene → WorldScene
- portrait HTML shell, safe-area, landscape rotate overlay
- pause game on landscape/hidden tab

**Acceptance**

- `npm run dev`, `check`, `test`, `build` ผ่าน
- 360×640 ไม่มี horizontal scroll
- desktop canvas กึ่งกลางและไม่กว้างเกิน 540px
- rotate overlay ไม่ทำลาย state

**Out of scope:** game grid, save, art, audio

---

## CORE-002 — Portrait World Grid

**Goal:** แสดง square grid และ camera viewport ที่อ่านง่ายในแนวตั้ง

**Requirements**

- tile 60 logical px
- generated placeholder grid อย่างน้อย 15×24
- walkable/blocked tiles
- coordinate conversion and overlay-safe hit areas
- player anchor around y=62% of world viewport

**Acceptance**

- grid ไม่ถูก HUD/bottom actions รับ tap แทน
- world resize ไม่เปลี่ยน logical coordinate
- unit tests สำหรับ conversion และ bounds

**Out of scope:** pathfinding, procedural biome, sprites

---

## CORE-003 — Tap-to-Move

**Goal:** แตะ tile แล้วเดินด้วย A*

**Requirements**

- orthogonal only
- target occupied → nearest interaction tile
- recalculate or stop when blocked
- input emits command; Scene does not mutate run state

**Acceptance**

- reachable target reached deterministically
- blocked/unreachable target gives feedback and no error
- touch and mouse use same command path
- path tests cover obstacle and no-path cases

**Out of scope:** enemies, auto exploration, animation polish

---

## CORE-004 — Context Interaction

**Goal:** เลือก tree/stone/ground item และทำ action จาก portrait context tray

**Requirements**

- select target
- walk into Manhattan range 1
- show one primary action and cancel
- resolve gather time cost

**Acceptance**

- action tray does not obscure target
- unavailable action explains why
- double tap cannot duplicate reward

**Out of scope:** inventory UI, tool bonuses

### Gate A

ผู้ทดสอบเดินและเก็บ placeholder ด้วยนิ้วโป้งเดียวได้โดยไม่แตะผิดบ่อย

---

## INV-001 — Item Registry and Inventory

**Goal:** inventory 18 slots แบบ transaction-safe

**Requirements**

- item definitions from JSON
- stack, bulky=2, add/remove/query
- reject partial mutation when capacity insufficient

**Acceptance**

- unit tests: stack merge, full bag, bulky, rollback, invalid quantity
- no negative amounts or unknown IDs

**Out of scope:** drag/drop, equipment

---

## TIME-001 — Game Clock

**Goal:** action-based game time

**Requirements**

- movement 2 minutes, gather 10 minutes
- derived day/time
- pause with overlay/hidden tab
- emit time advanced event

**Acceptance**

- no time changes while app inactive
- deterministic clock tests

---

## SURV-001 — Nourishment

**Goal:** ทำให้ supply เป็นการตัดสินใจ ไม่ใช่ real-time timer

**Requirements**

- consume by game minutes/activity
- stages Hungry/Weak/Starving/Critical
- HP drain only at Critical
- HUD indicator with icon + text

**Acceptance**

- threshold boundary tests
- close/reopen does not consume nourishment

### Gate B

Playtest ต้องมีจังหวะที่ผู้เล่นถามว่า “อาหารพอไหม?”

---

## CRAFT-001 — Recipe Engine

**Goal:** craft transaction จาก data

**Requirements**

- station and NPC tag requirements
- atomic consume/produce
- game-time cost
- domain events

**Acceptance**

- success, missing material, capacity, missing station และ rollback tests

---

## BUILD-001 — Sword and Bow

**Goal:** อาวุธสองแบบเล่นต่างกัน

**Requirements**

- equipment slot
- Sword range 1 + Guard
- Bow range 2–5 + Arrow + adjacency restriction
- 3 portrait combat action slots

**Acceptance**

- player can explain the tactical difference
- input remains thumb reachable

---

## BUILD-002 — Poison Synergy

**Goal:** first recognizable build

**Requirements**

- poison coating item
- apply to equipped bow
- poison stacks and turn-end damage
- Venomous Heart rule modifier

**Acceptance**

- poison build is mechanically different, not only damage bonus
- status save/load round-trip

### Gate C

ผู้เล่นเรียก run นี้ว่า “Poison Bow build” ได้เอง

---

## COMBAT-001 — Tactical Loop

**Goal:** combat grid 7×8 และ 2 AP

**Requirements**

- player/enemy phase
- move, attack, item, end turn
- line of sight for bow
- combat result returns to run

**Acceptance**

- no grid cell smaller than practical touch target after scaling
- AP cannot go negative
- deterministic tests

---

## COMBAT-002 — Enemies and Telegraph

**Goal:** Wolf, Spider, Spider Matriarch

**Requirements**

- wolf closes distance
- spider applies poison
- boss summons and telegraphs venom cone one turn early

**Acceptance**

- lethal boss action is readable before resolution
- cause of defeat is recorded

### Gate D

เมื่อแพ้ ผู้เล่นอธิบายได้ว่าควรทำอะไรต่างไป

---

## WORLD-001 — Seeded Forest

**Goal:** repeatable forest region with 4 POI slots

**Requirements**

- injected seeded RNG
- resources, Mira event, cave, echo site
- same seed produces same structure

**Acceptance**

- repeatability and different-seed tests
- no `Math.random()`

---

## NPC-001 — Mira Recruitment

**Goal:** encounter → choice → recruit → alchemy unlock

**Requirements**

- short rescue event
- Trust 0–3
- recruited state saved
- capability tag `alchemy`

**Acceptance**

- Mira changes available recipes
- reloading preserves event outcome

---

## DUNGEON-001 — Mini Cave

**Goal:** 3–5 meaningful rooms and push/return decision

**Requirements**

- entrance, spider room, optional reward room, boss
- supply/risk summary before boss
- player can leave with current loot

**Acceptance**

- playtest shows genuine hesitation before boss

### Gate E

Mira + cave loot can pivot the run into Poison Bow.

---

## SAVE-001 — IndexedDB Repository

**Goal:** reliable `current`, `backup`, `death-lock`

**Requirements**

- schema version 1
- plain data validation
- save triggers from Technical Spec
- backup recovery

**Acceptance**

- round-trip and corrupt-current recovery tests
- Phaser object cannot enter persisted state

---

## DEATH-001 — Permadeath and Chronicle

**Goal:** close run safely and summarize it

**Requirements**

- death-lock before UI
- lost/remembered separation
- cause, build tags, Mira, key events
- skip summary and restart within 30 seconds

**Acceptance**

- normal flow cannot resume dead run
- crash during death flow recovers to death summary

---

## LEGACY-001 — Starting Memory

**Goal:** unlock one choice that changes next-run intent

**Requirements**

- Ember reward
- unlock Hunter’s Instinct or Survivor’s Pack
- choose exactly one before run

**Acceptance**

- memory changes options but does not complete a build

---

## ECHO-001 — Record and Spawn

**Goal:** previous run visibly affects a future run

**Requirements**

- record lost item or old corpse
- spawn within next two loops in slice testing
- inspect text references source loop/build
- consume or mark seen

**Acceptance**

- tester understands this came from their earlier run
- echo is more than generic bonus loot

### Gate F — Vertical Slice complete

ผู้เล่นสมัครใจเริ่มลูปใหม่และอยากตามหา Echo หลังตาย

