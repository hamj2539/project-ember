# Project Ember — Initial Task Board

ทำตามลำดับ Gate ห้ามเริ่มงานหลัง Gate จนกว่า Gate ปัจจุบันผ่าน

## v0.5 — Multi-Region Expansion

### REGION-001 — Route and travel

- Route: Temperate Forest → Ashen Grove → Ruined Wetlands → Cave/Boss
- Region exit replaces the cave entrance in non-final regions
- Travel is saved before the next map is entered

### REGION-002 — Isolated procedural state

- Each region derives its own deterministic seed from the run seed
- Gathered resources and defeated threats persist per region
- Reload restores the current region, map, player position and progress

### REGION-003 — Route consequences

- Cave and boss selection can read visited regions and story events
- Chronicle records the completed route
- Implemented: Wraith trail → Ashen Hollow + Bandage
- Implemented: Mira + Poison → Spider Nest + Arrows
- Implemented: Bleed trail → Ashen Hollow + Herb

### Gate G

Travel through all three regions, reload in each, then complete Cave/Boss
without restoring resources or enemies from another region.

### REGION-004 — Ruined Wetlands

- Third biome with isolated seed/state and flooded palette
- Mire Stalker: heavy melee pressure
- Bog Leech: poison pressure
- Wetland encounters alter Cave route rewards and Story events

### REGION-005 — Travel risk and supply

- Region exits preview travel time and Low/High/Extreme risk
- Warnings read HP, Nourishment, Berry and Bandage supply
- Travel advances game time with increased nourishment pressure
- Immediately lethal supply states cannot travel
- Chronicle key events record route leg and risk level

### REGION-006 — Wetlands Antidote build

- Blackwater Moss replaces Herb nodes in Ruined Wetlands
- Mira/Alchemy recipe combines Moss and Venom Gland
- Mire Antidote clears all Poison, heals 5 HP and costs 1 AP
- Combat reconciliation removes only Antidotes actually consumed
- Crafting records the `antidote` build tag

### REGION-007 — Route Journal

- Journal marks completed/current/upcoming regions
- Shows gathered-resource and defeated-threat counts per region
- Shows persisted travel-risk history
- Forecasts Cave path from current build and story consequences
- Objective text follows the current region and accepts all viable builds

### REGION-008 — Regional POIs

- Temperate Forest: Mira event
- Ashen Grove: Ash Shrine with Wolf Fang/Stone reward
- Ruined Wetlands: Sunken Archive with Moss/Bandage reward
- POI rewards are capacity-safe and cannot be claimed twice after reload

### REGION-009 — Biome hazards

- Temperate Forest retains rain/cold Exposure
- Ashen Grove adds severe midday Ash Heat
- Ruined Wetlands adds persistent Mire Fog/Miasma
- Hazards affect travel risk and timed survival damage
- Campfire shelter prevents biome hazard damage
- First survived hazard is recorded in run events

### REGION-010 — Region objectives and exit gates

- Gather at least three resource nodes per region
- Defeat at least one regional threat
- Resolve Mira, Ash Shrine or Sunken Archive for the current region
- Exit/Cave remains locked and explains incomplete objectives
- Journal shows a live objective checklist

### REGION-011 — Travel route choice

- Direct Route uses base time and accepts full hazard/supply risk
- Safe Trail spends Berry ×1 and 30 extra minutes to reduce risk one tier
- Unavailable choices explain missing supply
- Chronicle records selected route and final risk
- Failed travel saves roll back Berry, time, survival and region progress

### REGION-012 — Regional event choices

- Ash Shrine offers Honor the Fallen or Claim the Ember
- Sunken Archive offers Cure Notes or Salvage Supplies
- Each choice previews its reward before confirmation
- The selected outcome is saved in Chronicle events and cannot be claimed twice

### REGION-013 — Choice consequences

- Regional POI choices override the generic seeded Cave forecast
- Cure Notes grant a Spider Nest Antidote preparation
- Salvaged Supplies grant extra cave ammunition
- Ash Shrine choices lead to different Ashen Hollow entry rewards

### REGION-014 — Drowned Vault

- Wetlands choices open a third Cave variant
- Drowned Vault has its own five-room route and descriptions
- Leech Channel rewards Blackwater Moss
- Drowned Apothecary rewards Mire Antidote and Bandage

### REGION-015 — Bog Colossus

- Drowned Vault ends with a unique 88 HP boss
- Miasma Slam is telegraphed one full turn before impact
- Guard reduces the incoming slam damage
- Victory and defeat record the correct boss outcome in Chronicle

### REGION-016 — Boss telegraph identity

- Spider Matriarch warns with Venom Cone
- Ash Wyrm warns with Flame Cone
- Bog Colossus warns with Miasma Slam
- Telegraph tiles use distinct poison, flame and miasma colors

### STORY-001 — Branching regional finale

- Regional POI choices unlock four chapter-two story events
- Victory resolves one of five campaign endings
- The ending appears on the Victory summary
- Chronicle records the selected ending for future loops

### STORY-002 — Ending echoes

- A new loop opens with an event based on the previous ending
- All five campaign endings have a distinct follow-up
- Journal shows the most recent campaign ending
- Unknown or old Chronicle events fail safely to no ending

### STORY-003 — Legacy ending boons

- Each previous ending grants one small starting boon
- Boons complement Starting Memory without completing a build
- The Memory screen previews the active ending boon
- A boon can only be claimed while creating its new run

### BALANCE-001 — Boss readiness

- Cave threshold names the current boss countermeasure
- Spider and Bog routes check Mire Antidote supply
- Ash Wyrm checks the stronger Bandage ×2 preparation
- Cave loot is included in the live readiness calculation

### BALANCE-002 — Boss status pressure

- Venom Cone applies two Poison stacks when it hits
- Miasma Slam applies two Poison stacks when it hits
- Flame Cone remains direct damage without Poison
- Mire Antidote clears the boss-applied Poison on the next player turn

### CONTENT-001 — Cave relic identity

- Spider Nest awards Venomous Heart
- Ashen Hollow awards Ember Keeper
- Drowned Vault awards Ancient Compass
- Duplicate relics are not awarded twice

### CONTENT-002 — Cave narrative identity

- Encounter buttons name Spider Brood, Wraith Gallery or Leech Channel
- Entry and loot messages match the selected Cave
- Boss gate names the actual guardian
- Victory and defeat messages name the actual guardian

### CONTENT-003 — Seeded travel encounters

- Direct Route can find supplies, a shortcut or rough ground
- Safe Trail excludes rough-ground delay events
- Encounters are deterministic for run seed, route leg and choice
- Failed travel saves restore the complete pre-travel inventory

### BALANCE-003 — Regional choice costs

- Event choices preview HP and time costs before confirmation
- Claim the Ember trades 8 HP for its rare reward
- Archive choices trade different amounts of time for preparation
- Choices that would spend lethal HP are disabled

### BALANCE-004 — Event lethality preview

- Event choices project Critical nourishment damage
- Event choices project the active biome hazard damage
- Projected damage is shown before confirmation
- Choices that would be lethal after time passes are disabled

### BALANCE-005 — Travel lethality preview

- Direct and Safe choices preview their seeded encounter
- Total travel time includes shortcut or rough-ground modifiers
- Critical and destination-time hazard damage are projected
- Routes projected to reduce HP to zero are disabled

### QA-001 — Gate G automated regression

- Save and reload all three regions in route order
- Assert gathered resources and defeated threats remain region-isolated
- Assert saved data is detached from unsaved runtime mutation
- Verify Wetlands choice through Drowned Vault, Bog Colossus and ending

### TECH-001 — Phaser bundle budget

- Continue using the Arcade-only Phaser distribution
- Keep Phaser isolated in a browser-cacheable vendor chunk
- Set a 1.3 MB warning budget above the measured 1.27 MB baseline
- Preserve the default warning for unexpected vendor growth

### QA-002 — Portrait shell contract

- Preserve the logical 9:16 canvas on tall mobile viewports
- Size from the limiting width or height without stretching
- Respect safe-area padding when calculating available width
- Keep all primary Phaser actions at least 48 logical pixels

---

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
