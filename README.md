# Project Ember — Portrait Vertical Slice

เกมเว็บ Single-player Survival Roguelike แบบ Vertical Slice ที่ออกแบบ **มือถือแนวตั้งเป็นหลัก** และเล่นบนเดสก์ท็อปได้ด้วยกรอบเกมแนวตั้งกึ่งกลางหน้าจอ

## เป้าหมายของ Vertical Slice

พิสูจน์วงจรนี้ให้ครบก่อนเพิ่ม Content:

`เริ่มลูป → สำรวจ → เอาตัวรอด → พบ Mira → สร้าง Poison Bow → เข้าถ้ำ → เลือกกลับ/ไปต่อ → สู้บอส → ตายหรือชนะ → Chronicle → ลูปใหม่ → พบ Echo`

North Star: **ตายแล้วอยากเล่นต่อ**

## Technology

- Phaser 4.2 + TypeScript
- Vite
- Vitest
- IndexedDB สำหรับ Save ในเบราว์เซอร์
- HTML/CSS เฉพาะ shell และ accessibility; กฎเกมไม่ผูกกับ DOM หรือ Phaser Scene

## Portrait target

- Logical resolution: `540 × 960`
- Aspect ratio: `9:16`
- Primary viewport: `360 × 640` ถึง `540 × 960` CSS pixels
- Orientation: portrait
- Desktop: แสดงเกมแนวตั้งกึ่งกลางหน้าจอ ความกว้างสูงสุด `540px`
- Safe area: รองรับ `env(safe-area-inset-*)`
- Landscape บนมือถือ: แสดงคำแนะนำให้หมุนจอ; ไม่ใช่ layout หลักของ Vertical Slice

## เริ่มใช้งาน

ต้องมี Node.js LTS และ npm:

```bash
npm install
npm run dev
```

ตรวจคุณภาพ:

```bash
npm run check
npm test
npm run build
```

เปิดเกมที่ `http://127.0.0.1:5173/` หลังรัน dev server

## ระบบที่เล่นได้

- Starting Memory, Ember และหลายลูป
- ป่าสุ่มแบบ seed ใหม่ต่อแคมเปญ/ลูป, Map Code, เส้นทางที่รับประกันว่า Content เข้าถึงได้ และทรัพยากรที่ไม่เกิดซ้ำหลังโหลด
- Wolf และ Spider encounters ในป่า พร้อมบันทึกศัตรูที่กำจัดแล้ว
- Nourishment, เวลาเกม, Campfire, Camp storage และการพัก
- สภาพอากาศแบบ deterministic และ Exposure warning
- Inventory, Backpack, Crafting, Workbench และ Alchemy
- Mira recruitment, Poison Bow build และ Bleed Sword build จาก Wolf Fang + Sharpening Oil
- Temperate Forest / Ashen Grove พร้อม enemy pool และสีแผนที่ต่างกัน
- Ruined Wetlands พร้อม Mire Stalker, Bog Leech และเส้นทาง Blackwater
- Wetlands Antidote build จาก Blackwater Moss + Venom Gland
- Story campaign 3 chapters และ event หลายประเภทที่บันทึกข้าม save
- Spider Nest / Ashen Hollow พร้อม Spider Matriarch หรือ Ash Wyrm ตาม seed
- Sword Guard/Counter, Bow range rules และ Tactical combat
- Mini Cave, การตัดสินใจกลับ/ไปต่อ และ Tactical boss combat
- Relic ทั้งสามแบบพร้อม rule modifier
- Ancient Compass เปิดเผย POI ที่ยังซ่อนอยู่
- Permadeath, Victory Chronicle, Legacy และ Echo แบบสุ่มตาม rarity จากลูปก่อน
- IndexedDB save พร้อม current/backup/death-lock recovery
- UI แนวตั้ง, Journal, sprite art, combat effects และ feedback ภาพ/เสียง
- Accessibility settings: ปิดเสียง, Reduced Motion, High Contrast และ Large Text พร้อมบันทึกค่าข้ามลูป
- Keyboard exploration: Arrow keys หรือ WASD, Enter/Space ยืนยัน และ Escape ยกเลิก
- Arcade-only Phaser vendor chunk และ WebP sprite assets สำหรับลด payload

## เอกสารหลัก

- [GDD](docs/GDD.md) — วิสัยทัศน์ วงจรเกม และขอบเขต Vertical Slice
- [Technical Spec](docs/TECHNICAL_SPEC.md) — portrait layout, architecture, constants, save และ combat contract
- [Game Data Spec](docs/GAME_DATA_SPEC.md) — ID conventions, schemas และรายการ Content
- [Tasks](docs/TASKS.md) — ลำดับงานพร้อม acceptance criteria

## โครงสร้าง

```text
src/
  game/
    scenes/          Phaser presentation
    domain/          pure game rules
    application/     commands/use cases
    infrastructure/  save, random, validation
    data/            static content
  styles/
tests/
docs/
public/assets/
```

## กฎสำหรับ Codex

1. ทำทีละ Task จาก `docs/TASKS.md`
2. อ่าน Out of Scope ก่อนแก้
3. Phaser แสดงผล แต่ Domain เป็นเจ้าของกฎเกม
4. ห้ามใช้ `Math.random()`; ใช้ seeded random service
5. Save เฉพาะ plain data และต้องมี `schemaVersion`
6. ห้ามเพิ่ม Feature ใหม่เพื่อแก้ Task ปัจจุบัน
7. ก่อนส่งงานต้องรัน `check`, `test`, `build`

## สถานะ

Vertical Slice ใช้งานได้ครบวงจรตามขอบเขตเอกสารแล้ว ผ่าน automated checks และ full-loop smoke test เบื้องต้น ระบบหลัง Vertical Slice รองรับแผนที่ใหม่ต่อแคมเปญ/ลูป, Echo ตาม rarity, sprite/FX ชุดแรก, keyboard controls และ accessibility settings พื้นฐาน งาน production expansion ที่เหลือประกอบด้วย content เพิ่ม, animation frame เต็มรูปแบบ, accessibility เพิ่มเติม และ telemetry
