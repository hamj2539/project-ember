# Project Ember — Game Data Specification v1

## 1. ID convention

Lowercase namespace + dot:

```text
item.wood
recipe.poison_coating
enemy.spider
skill.sword_guard
relic.venomous_heart
npc.mira
poi.mini_cave
memory.hunters_instinct
```

IDs ไม่เปลี่ยนหลังเผยแพร่ Save; display name เปลี่ยนได้

## 2. Shared primitives

```ts
type ContentId = string;
type Tag = string;

interface Cost {
  itemId: ContentId;
  amount: number;
}

interface WeightedId {
  id: ContentId;
  weight: number;
}
```

Data files must be validated at boot. Unknown ID, duplicate ID, negative amount หรือ missing localization key เป็น fatal development error.

## 3. Item schema

```ts
interface ItemDefinition {
  id: ContentId;
  name: string;
  type: "resource" | "food" | "tool" | "weapon" | "consumable" | "quest";
  stackSize: number;
  slots: 1 | 2;
  tags: Tag[];
  description: string;
}
```

## 4. Recipe schema

```ts
interface RecipeDefinition {
  id: ContentId;
  name: string;
  station: "field" | "workbench" | "alchemy";
  ingredients: Cost[];
  outputs: Cost[];
  gameMinutes: number;
  requiredNpcTags?: Tag[];
  requiredBlueprintId?: ContentId;
  tags: Tag[];
}
```

## 5. Enemy schema

```ts
interface EnemyDefinition {
  id: ContentId;
  name: string;
  maxHealth: number;
  actionsPerTurn: number;
  moveRange: number;
  attackRange: [number, number];
  tags: Tag[];
  behaviorId: ContentId;
  skillIds: ContentId[];
  loot: WeightedId[];
}
```

## 6. Skill schema

```ts
interface SkillDefinition {
  id: ContentId;
  name: string;
  apCost: 1 | 2;
  range: [number, number];
  targeting: "self" | "unit" | "tile" | "cone";
  tags: Tag[];
  effectId: ContentId;
  description: string;
}
```

Complex effect logic lives in TypeScript effect handlers; JSON selects and configures known effects.

## 7. Relic schema

```ts
interface RelicDefinition {
  id: ContentId;
  name: string;
  tags: Tag[];
  ruleModifierId: ContentId;
  description: string;
}
```

## 8. Vertical Slice content lock

### Items

| ID | Role |
|---|---|
| `item.wood` | basic resource |
| `item.stone` | basic resource |
| `item.fiber` | basic resource |
| `item.berry` | raw food |
| `item.raw_meat` | raw food |
| `item.herb` | alchemy resource |
| `item.venom_gland` | poison build resource |
| `item.wolf_fang` | bleed build resource |
| `item.bandage` | healing consumable |
| `item.arrow` | bow ammo |
| `item.sword` | melee weapon |
| `item.bow` | ranged weapon |
| `item.poison_coating` | temporary weapon coating |
| `item.sharpening_oil` | temporary sword coating |
| `item.blackwater_moss` | wetlands antidote resource |
| `item.mire_antidote` | combat poison cleanse |

### Recipes

| ID | Station |
|---|---|
| `recipe.campfire` | field |
| `recipe.bandage` | field |
| `recipe.sword` | workbench |
| `recipe.bow` | workbench |
| `recipe.arrow` | field |
| `recipe.workbench` | field |
| `recipe.alchemy_station` | workbench |
| `recipe.poison_coating` | alchemy + Mira |
| `recipe.sharpening_oil` | workbench |
| `recipe.mire_antidote` | alchemy + Mira |

### Enemies

| ID | Combat question |
|---|---|
| `enemy.wolf` | รักษาระยะก่อนถูกประชิด |
| `enemy.spider` | จัดการ Poison และพื้นที่ |
| `enemy.spider_matriarch` | หลบ cone telegraph หรือกำจัด summon ก่อน |

### Expanded content

| ID | Content |
|---|---|
| `biome.temperate_forest` | Wolf, Spider, green forest palette |
| `biome.ashen_grove` | Boar, Ember Wraith, scorched palette |
| `biome.ruined_wetlands` | Mire Stalker, Bog Leech, flooded palette |
| `enemy.boar` | heavy adjacent charge |
| `enemy.ember_wraith` | ash-poison pressure |
| `enemy.mire_stalker` | heavy wetland melee pressure |
| `enemy.bog_leech` | wetland poison pressure |
| `cave.spider_nest` | venom loot and Spider Matriarch |
| `cave.ashen_hollow` | survival loot and Ash Wyrm |
| `enemy.ash_wyrm` | stronger flame telegraph without summons |
| `poi.ash_shrine` | Ashen Grove melee-build reward event |
| `poi.sunken_archive` | Wetlands antidote preparation event |

The story campaign contains three chapters and discovery, companion,
consequence, omen, and finale events. Viewed events are stored in `keyEvents`
so they do not replay after saving.

Biome hazard IDs: `rain`, `cold-night`, `ash-heat`, and `mire-fog`.
Unsheltered hazards modify travel risk and may apply interval-based HP damage.

### Skills

- `skill.sword_slash`
- `skill.sword_guard`
- `skill.bow_shot`
- `skill.bow_aim`
- `skill.use_bandage`
- `skill.apply_poison_coating`

### Relics

- `relic.venomous_heart`: เพิ่ม poison stack limit แต่ healing received ลด
- `relic.ancient_compass`: เผย clue/POI เมื่อเข้าสู่ frontier ใหม่
- `relic.ember_keeper`: campfire resource cost ลดลง

### Starting memories

- `memory.survivors_pack`: เริ่มพร้อม supply เล็กน้อย
- `memory.hunters_instinct`: มองเห็น animal/venom clue ง่ายขึ้น

### NPC

`npc.mira`

- tags: `alchemy`, `medicine`
- recruit: ช่วยจากเหตุการณ์ในป่า
- unlock: Alchemy Station + Poison Coating
- trust: 0–3

### World

- `region.temperate_forest`
- `poi.abandoned_camp`
- `poi.mira_event`
- `poi.mini_cave`
- `poi.echo_site`

## 9. Echo record

```ts
interface EchoRecord {
  id: string;
  sourceRunId: string;
  sourceLoopNumber: number;
  type: "lost_item" | "old_corpse";
  signatureItemId?: ContentId;
  deathRegionId: ContentId;
  causeOfDeathId: ContentId;
  buildTags: Tag[];
  earliestLoop: number;
  consumed: boolean;
}
```

Vertical Slice guarantees an Echo appears within the next two loops for testing; production probability is a later balance decision.

## 10. Example item

```json
{
  "id": "item.venom_gland",
  "name": "Venom Gland",
  "type": "resource",
  "stackSize": 10,
  "slots": 1,
  "tags": ["poison", "organic", "build_resource"],
  "description": "ต่อมพิษที่ยังอุ่นอยู่ ใช้ทำสารเคลือบอาวุธ"
}
```

## 11. Example recipe

```json
{
  "id": "recipe.poison_coating",
  "name": "Poison Coating",
  "station": "alchemy",
  "ingredients": [
    { "itemId": "item.venom_gland", "amount": 1 },
    { "itemId": "item.herb", "amount": 2 }
  ],
  "outputs": [
    { "itemId": "item.poison_coating", "amount": 1 }
  ],
  "gameMinutes": 20,
  "requiredNpcTags": ["alchemy"],
  "tags": ["poison", "weapon_coating"]
}
```
