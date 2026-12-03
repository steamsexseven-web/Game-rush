// Central game-balance configuration. Every number designers may want to tune lives here.
export type ItemId = string;
export type Cost = Record<ItemId, number>;

export interface ItemDef { id: ItemId; name: string; icon: string; weight: number; stack: number; kind: 'res' | 'tool' | 'weapon' | 'food' | 'ammo' | 'gear' | 'trophy'; desc?: string;
  tool?: { wood: number; stone: number; ore: number; dmg: number; range: number; rate: number; dur: number; repair?: boolean };
  ranged?: { dmg: number; speed: number; rate: number; ammo: ItemId; spread: number; noise: number; dur: number };
  food?: { hunger: number; thirst: number; hp: number };
  gear?: { slots?: number; carry?: number; armor?: number; stamina?: number } }

export const ITEMS: Record<ItemId, ItemDef> = {} as any;
const it = (d: ItemDef) => (ITEMS[d.id] = d);
// raw resources
it({ id: 'wood', name: 'Древесина', icon: '🪵', weight: 1, stack: 100, kind: 'res', desc: 'Основа построек и инструментов.' });
it({ id: 'hardwood', name: 'Твёрдая древесина', icon: '🟫', weight: 1.4, stack: 60, kind: 'res', desc: 'Из старых деревьев джунглей. Усиленные стены, катапульта.' });
it({ id: 'bamboo', name: 'Бамбук', icon: '🎋', weight: 0.6, stack: 80, kind: 'res', desc: 'Лёгкий и прочный. Луки, частокол, мостки.' });
it({ id: 'stone', name: 'Камень', icon: '🪨', weight: 1.5, stack: 80, kind: 'res', desc: 'Каменные стены, печь, снаряды катапульты.' });
it({ id: 'flint', name: 'Кремень', icon: '🔺', weight: 0.5, stack: 50, kind: 'res', desc: 'Острые кромки для инструментов и наконечников.' });
it({ id: 'fiber', name: 'Волокно', icon: '🧵', weight: 0.2, stack: 100, kind: 'res', desc: 'Верёвки, тетивы, ткань.' });
it({ id: 'leaves', name: 'Пальмовые листья', icon: '🌿', weight: 0.2, stack: 100, kind: 'res', desc: 'Кровля и подстилка.' });
it({ id: 'clay', name: 'Глина', icon: '🟠', weight: 1.2, stack: 50, kind: 'res', desc: 'С берегов реки. Печь, кирпич.' });
it({ id: 'iron_ore', name: 'Железная руда', icon: '⛏', weight: 2, stack: 40, kind: 'res', desc: 'В пещерах и северных скалах.' });
it({ id: 'iron', name: 'Железный слиток', icon: '🔩', weight: 1, stack: 40, kind: 'res', desc: 'Выплавляется в печи.' });
it({ id: 'sulfur', name: 'Сера', icon: '🟡', weight: 0.5, stack: 50, kind: 'res', desc: 'У горячих источников и в пещерах. Порох.' });
it({ id: 'charcoal', name: 'Уголь', icon: '⚫', weight: 0.3, stack: 80, kind: 'res', desc: 'Побочный продукт печи. Порох и топливо.' });
it({ id: 'gunpowder', name: 'Порох', icon: '💥', weight: 0.3, stack: 60, kind: 'res' });
it({ id: 'scrap', name: 'Металлолом', icon: '⚙', weight: 1, stack: 50, kind: 'res', desc: 'Из заброшенных построек и с рейдеров.' });
it({ id: 'gears', name: 'Механизм', icon: '🛠', weight: 0.8, stack: 30, kind: 'res', desc: 'Детали для турелей и генераторов.' });
it({ id: 'hide', name: 'Шкура', icon: '🟤', weight: 0.8, stack: 30, kind: 'res', desc: 'Одежда и сумки.' });
it({ id: 'crystal', name: 'Лазурный кристалл', icon: '💎', weight: 0.5, stack: 20, kind: 'res', desc: 'Редкость пещер и руин. Высшие технологии.' });
it({ id: 'orchid', name: 'Кровавая орхидея', icon: '🌺', weight: 0.1, stack: 20, kind: 'res', desc: 'Редкий цветок. Лекарства.' });
it({ id: 'notes', name: 'Записи исследователя', icon: '📜', weight: 0, stack: 999, kind: 'res', desc: 'Очки технологий. Открывают новые чертежи.' });
// food
it({ id: 'berries', name: 'Ягоды', icon: '🫐', weight: 0.1, stack: 40, kind: 'food', food: { hunger: 8, thirst: 3, hp: 0 } });
it({ id: 'coconut', name: 'Кокос', icon: '🥥', weight: 0.6, stack: 20, kind: 'food', food: { hunger: 10, thirst: 22, hp: 0 } });
it({ id: 'meat', name: 'Сырое мясо', icon: '🥩', weight: 0.5, stack: 20, kind: 'food', food: { hunger: 8, thirst: -2, hp: -5 } });
it({ id: 'cooked_meat', name: 'Жареное мясо', icon: '🍖', weight: 0.4, stack: 20, kind: 'food', food: { hunger: 35, thirst: -2, hp: 8 } });
it({ id: 'fish', name: 'Рыба', icon: '🐟', weight: 0.4, stack: 20, kind: 'food', food: { hunger: 6, thirst: 0, hp: -2 } });
it({ id: 'cooked_fish', name: 'Жареная рыба', icon: '🍣', weight: 0.3, stack: 20, kind: 'food', food: { hunger: 25, thirst: 4, hp: 6 } });
it({ id: 'water_flask', name: 'Фляга воды', icon: '💧', weight: 0.5, stack: 10, kind: 'food', food: { hunger: 0, thirst: 45, hp: 0 } });
it({ id: 'bandage', name: 'Повязка', icon: '🩹', weight: 0.1, stack: 20, kind: 'food', food: { hunger: 0, thirst: 0, hp: 30 } });
it({ id: 'salve', name: 'Орхидейная мазь', icon: '🧪', weight: 0.2, stack: 10, kind: 'food', food: { hunger: 0, thirst: 0, hp: 80 } });
// tools  (wood/stone/ore = gather multipliers; dmg melee)
it({ id: 'hands', name: 'Руки', icon: '✋', weight: 0, stack: 1, kind: 'tool', tool: { wood: 0.25, stone: 0.15, ore: 0, dmg: 4, range: 2.2, rate: 0.55, dur: 0 } });
it({ id: 'stone_axe', name: 'Каменный топор', icon: '🪓', weight: 1.5, stack: 1, kind: 'tool', tool: { wood: 1, stone: 0.3, ore: 0, dmg: 12, range: 2.6, rate: 0.75, dur: 140 } });
it({ id: 'iron_axe', name: 'Железный топор', icon: '🪓', weight: 2, stack: 1, kind: 'tool', tool: { wood: 2.2, stone: 0.4, ore: 0, dmg: 22, range: 2.7, rate: 0.65, dur: 420 } });
it({ id: 'stone_pick', name: 'Каменная кирка', icon: '⛏', weight: 1.8, stack: 1, kind: 'tool', tool: { wood: 0.3, stone: 1, ore: 0.5, dmg: 10, range: 2.6, rate: 0.85, dur: 140 } });
it({ id: 'iron_pick', name: 'Железная кирка', icon: '⛏', weight: 2.4, stack: 1, kind: 'tool', tool: { wood: 0.3, stone: 2.2, ore: 1.6, dmg: 18, range: 2.7, rate: 0.75, dur: 420 } });
it({ id: 'hammer', name: 'Строительный молот', icon: '🔨', weight: 1.2, stack: 1, kind: 'tool', tool: { wood: 0.2, stone: 0.2, ore: 0, dmg: 8, range: 3.2, rate: 0.6, dur: 0, repair: true }, desc: 'Ремонт, улучшение и демонтаж построек.' });
// weapons
it({ id: 'spear', name: 'Бамбуковое копьё', icon: '🔱', weight: 1.2, stack: 1, kind: 'weapon', tool: { wood: 0.1, stone: 0.1, ore: 0, dmg: 24, range: 3.3, rate: 0.7, dur: 120 } });
it({ id: 'machete', name: 'Мачете', icon: '🗡', weight: 1, stack: 1, kind: 'weapon', tool: { wood: 0.8, stone: 0, ore: 0, dmg: 34, range: 2.6, rate: 0.45, dur: 300 } });
it({ id: 'bow', name: 'Бамбуковый лук', icon: '🏹', weight: 1, stack: 1, kind: 'weapon', ranged: { dmg: 32, speed: 55, rate: 0.9, ammo: 'arrow', spread: 0.01, noise: 6, dur: 160 } });
it({ id: 'crossbow', name: 'Арбалет', icon: '🎯', weight: 2.5, stack: 1, kind: 'weapon', ranged: { dmg: 70, speed: 80, rate: 1.6, ammo: 'bolt', spread: 0.004, noise: 8, dur: 260 } });
it({ id: 'musket', name: 'Кремнёвое ружьё', icon: '🔫', weight: 3.5, stack: 1, kind: 'weapon', ranged: { dmg: 120, speed: 160, rate: 2.4, ammo: 'shot', spread: 0.008, noise: 90, dur: 220 } });
it({ id: 'arrow', name: 'Стрела', icon: '➶', weight: 0.05, stack: 60, kind: 'ammo' });
it({ id: 'bolt', name: 'Болт', icon: '➹', weight: 0.08, stack: 40, kind: 'ammo' });
it({ id: 'shot', name: 'Пуля с порохом', icon: '•', weight: 0.1, stack: 40, kind: 'ammo' });
it({ id: 'torch', name: 'Факел', icon: '🔥', weight: 0.5, stack: 1, kind: 'tool', tool: { wood: 0.2, stone: 0.1, ore: 0, dmg: 9, range: 2.4, rate: 0.6, dur: 300 }, desc: 'Свет ночью. Пугает хищников.' });
// gear
it({ id: 'pouch', name: 'Плетёная сумка', icon: '👝', weight: 0.5, stack: 1, kind: 'gear', gear: { slots: 6, carry: 20 } });
it({ id: 'backpack', name: 'Кожаный рюкзак', icon: '🎒', weight: 1, stack: 1, kind: 'gear', gear: { slots: 12, carry: 45 } });
it({ id: 'hide_armor', name: 'Кожаный доспех', icon: '🦺', weight: 3, stack: 1, kind: 'gear', gear: { armor: 0.25 } });
it({ id: 'bamboo_armor', name: 'Бамбуковый доспех', icon: '🛡', weight: 5, stack: 1, kind: 'gear', gear: { armor: 0.4, stamina: -0.1 } });
it({ id: 'sandals', name: 'Сандалии следопыта', icon: '👡', weight: 0.4, stack: 1, kind: 'gear', gear: { stamina: 0.25 } });
// trophies
it({ id: 'jaguar_pelt', name: 'Шкура ягуара', icon: '🐆', weight: 1, stack: 5, kind: 'trophy', desc: 'Трофей. Повесьте на базе: +10% к урону.' });
it({ id: 'chief_mask', name: 'Маска вождя', icon: '👺', weight: 0.5, stack: 5, kind: 'trophy', desc: 'Трофей. На базе: рейды начинаются на 30 с позже.' });
it({ id: 'boar_tusk', name: 'Клык кабана', icon: '🦷', weight: 0.2, stack: 20, kind: 'res', desc: 'Наконечники и украшения.' });

// ---------------- recipes ----------------
export type Station = 'hand' | 'workbench' | 'workshop' | 'smelter' | 'campfire';
export interface Recipe { id: string; out: ItemId; qty: number; cost: Cost; station: Station; stationLevel?: number; time: number; tech?: string; cat: 'tools' | 'weapons' | 'ammo' | 'gear' | 'food' | 'materials' }
export const RECIPES: Recipe[] = [
  { id: 'r_axe', out: 'stone_axe', qty: 1, cost: { wood: 3, flint: 2, fiber: 2 }, station: 'hand', time: 2, cat: 'tools' },
  { id: 'r_pick', out: 'stone_pick', qty: 1, cost: { wood: 3, stone: 3, fiber: 2 }, station: 'hand', time: 2, cat: 'tools' },
  { id: 'r_hammer', out: 'hammer', qty: 1, cost: { wood: 4, stone: 2, fiber: 2 }, station: 'hand', time: 2, cat: 'tools' },
  { id: 'r_torch', out: 'torch', qty: 1, cost: { wood: 2, fiber: 2, leaves: 2 }, station: 'hand', time: 1, cat: 'tools' },
  { id: 'r_spear', out: 'spear', qty: 1, cost: { bamboo: 3, flint: 1, fiber: 2 }, station: 'hand', time: 2, cat: 'weapons' },
  { id: 'r_bandage', out: 'bandage', qty: 2, cost: { fiber: 4, leaves: 2 }, station: 'hand', time: 1.5, cat: 'food' },
  { id: 'r_pouch', out: 'pouch', qty: 1, cost: { fiber: 10, leaves: 6 }, station: 'hand', time: 3, cat: 'gear' },
  { id: 'r_bow', out: 'bow', qty: 1, cost: { bamboo: 4, fiber: 6 }, station: 'workbench', time: 4, cat: 'weapons' },
  { id: 'r_arrow', out: 'arrow', qty: 8, cost: { bamboo: 2, flint: 1, leaves: 1 }, station: 'workbench', time: 2, cat: 'ammo' },
  { id: 'r_flask', out: 'water_flask', qty: 1, cost: { bamboo: 2, fiber: 1 }, station: 'workbench', time: 2, cat: 'food' },
  { id: 'r_hidearmor', out: 'hide_armor', qty: 1, cost: { hide: 6, fiber: 8 }, station: 'workbench', time: 6, cat: 'gear' },
  { id: 'r_backpack', out: 'backpack', qty: 1, cost: { hide: 5, fiber: 10, bamboo: 4 }, station: 'workbench', stationLevel: 2, time: 6, cat: 'gear', tech: 't_logistics' },
  { id: 'r_sandals', out: 'sandals', qty: 1, cost: { hide: 2, fiber: 6 }, station: 'workbench', time: 3, cat: 'gear', tech: 't_scouting' },
  { id: 'r_machete', out: 'machete', qty: 1, cost: { iron: 3, hardwood: 2, fiber: 2 }, station: 'workshop', time: 6, cat: 'weapons', tech: 't_metal' },
  { id: 'r_iaxe', out: 'iron_axe', qty: 1, cost: { iron: 3, hardwood: 2 }, station: 'workshop', time: 6, cat: 'tools', tech: 't_metal' },
  { id: 'r_ipick', out: 'iron_pick', qty: 1, cost: { iron: 4, hardwood: 2 }, station: 'workshop', time: 6, cat: 'tools', tech: 't_metal' },
  { id: 'r_crossbow', out: 'crossbow', qty: 1, cost: { hardwood: 4, iron: 2, fiber: 6, gears: 1 }, station: 'workshop', time: 10, cat: 'weapons', tech: 't_mechanics' },
  { id: 'r_bolt', out: 'bolt', qty: 6, cost: { hardwood: 1, iron: 1 }, station: 'workshop', time: 3, cat: 'ammo', tech: 't_mechanics' },
  { id: 'r_bamboo_armor', out: 'bamboo_armor', qty: 1, cost: { bamboo: 12, hide: 4, fiber: 10 }, station: 'workshop', time: 8, cat: 'gear', tech: 't_fortify' },
  { id: 'r_musket', out: 'musket', qty: 1, cost: { iron: 6, hardwood: 3, gears: 2 }, station: 'workshop', stationLevel: 2, time: 14, cat: 'weapons', tech: 't_powder' },
  { id: 'r_shot', out: 'shot', qty: 5, cost: { iron: 1, gunpowder: 2 }, station: 'workshop', time: 3, cat: 'ammo', tech: 't_powder' },
  { id: 'r_gunpowder', out: 'gunpowder', qty: 3, cost: { sulfur: 1, charcoal: 2 }, station: 'workshop', time: 4, cat: 'materials', tech: 't_powder' },
  { id: 'r_gears', out: 'gears', qty: 1, cost: { iron: 1, scrap: 2 }, station: 'workshop', time: 5, cat: 'materials', tech: 't_mechanics' },
  { id: 'r_salve', out: 'salve', qty: 1, cost: { orchid: 2, fiber: 2, coconut: 1 }, station: 'workbench', time: 4, cat: 'food', tech: 't_herbal' },
  { id: 'r_iron', out: 'iron', qty: 1, cost: { iron_ore: 2, wood: 1 }, station: 'smelter', time: 6, cat: 'materials' },
  { id: 'r_charcoal', out: 'charcoal', qty: 2, cost: { wood: 3 }, station: 'smelter', time: 4, cat: 'materials' },
  { id: 'r_scrapiron', out: 'iron', qty: 1, cost: { scrap: 3 }, station: 'smelter', time: 5, cat: 'materials' },
  { id: 'r_cookmeat', out: 'cooked_meat', qty: 1, cost: { meat: 1 }, station: 'campfire', time: 6, cat: 'food' },
  { id: 'r_cookfish', out: 'cooked_fish', qty: 1, cost: { fish: 1 }, station: 'campfire', time: 5, cat: 'food' },
];

// ---------------- structures ----------------
export type StructCat = 'defense' | 'production' | 'living' | 'infra';
export interface StructDef { id: string; name: string; cat: StructCat; cost: Cost; hp: number; size: [number, number, number]; buildTime: number;
  snap: 'grid' | 'edge' | 'free'; tech?: string; needsTerritory?: boolean; upgradeTo?: string; power?: number; desc: string; walkTop?: number; blocks?: boolean; limit?: number; outpostTier?: number }
export const STRUCTURES: Record<string, StructDef> = {} as any;
const st = (d: StructDef) => (STRUCTURES[d.id] = { needsTerritory: true, blocks: true, ...d });
st({ id: 'banner', name: 'Знамя аванпоста', cat: 'living', cost: { wood: 6, fiber: 4, leaves: 4 }, hp: 600, size: [1.2, 5, 1.2], buildTime: 3, snap: 'free', needsTerritory: false, limit: 1, desc: 'Сердце аванпоста. Задаёт территорию для строительства. Цель рейдов.' });
st({ id: 'campfire', name: 'Костёр', cat: 'living', cost: { wood: 5, stone: 4 }, hp: 120, size: [1.6, 0.6, 1.6], buildTime: 2, snap: 'free', needsTerritory: false, blocks: false, desc: 'Готовка, свет, тепло. Хищники обходят огонь.' });
st({ id: 'leanto', name: 'Навес', cat: 'living', cost: { wood: 8, leaves: 10, fiber: 4 }, hp: 200, size: [3, 2.4, 2.4], buildTime: 4, snap: 'grid', needsTerritory: false, desc: 'Укрытие от дождя. Можно сохраниться и переждать ночь.' });
st({ id: 'bed', name: 'Спальное место', cat: 'living', cost: { wood: 4, leaves: 8, fiber: 6 }, hp: 120, size: [1.2, 0.5, 2.2], buildTime: 3, snap: 'grid', blocks: false, desc: 'Точка возрождения. Сон пропускает ночь, если нет угрозы.' });
st({ id: 'hut', name: 'Тростниковая хижина', cat: 'living', cost: { wood: 20, bamboo: 10, leaves: 24, fiber: 8 }, hp: 500, size: [5, 4.5, 5], buildTime: 10, snap: 'grid', desc: 'Жильё. +4 ячейки хранения и +20% к регенерации рядом.' });
st({ id: 'storage', name: 'Ящик хранения', cat: 'production', cost: { wood: 10, fiber: 2 }, hp: 160, size: [1.4, 0.9, 0.9], buildTime: 3, snap: 'grid', desc: 'Хранение 30 ячеек. Рейдеры могут разграбить.' });
st({ id: 'workbench', name: 'Верстак', cat: 'production', cost: { wood: 12, stone: 4, fiber: 4 }, hp: 260, size: [2.2, 1.1, 1.1], buildTime: 5, snap: 'grid', desc: 'Луки, стрелы, броня. Улучшается до 2 уровня.', upgradeTo: 'workbench2' });
st({ id: 'workbench2', name: 'Верстак II', cat: 'production', cost: { hardwood: 8, flint: 6, fiber: 6, notes: 2 }, hp: 360, size: [2.2, 1.1, 1.1], buildTime: 6, snap: 'grid', desc: 'Улучшенный верстак: сумки, рюкзаки.' });
st({ id: 'workshop', name: 'Мастерская', cat: 'production', cost: { hardwood: 14, stone: 10, iron: 2, leaves: 10 }, hp: 600, size: [4, 3.2, 3], buildTime: 12, snap: 'grid', tech: 't_metal', power: 2, desc: 'Металлические инструменты, оружие, механизмы. С энергией работает на 50% быстрее.', upgradeTo: 'workshop2' });
st({ id: 'workshop2', name: 'Мастерская II', cat: 'production', cost: { iron: 8, gears: 3, hardwood: 10, notes: 4 }, hp: 900, size: [4, 3.2, 3], buildTime: 14, snap: 'grid', power: 3, desc: 'Ружья и продвинутая техника.' });
st({ id: 'smelter', name: 'Плавильная печь', cat: 'production', cost: { stone: 20, clay: 8, wood: 6 }, hp: 500, size: [2, 2.6, 2], buildTime: 8, snap: 'grid', desc: 'Слитки, уголь, переплавка лома.' });
st({ id: 'generator', name: 'Генератор на угле', cat: 'production', cost: { iron: 6, gears: 3, stone: 10 }, hp: 450, size: [2, 1.8, 1.6], buildTime: 10, snap: 'grid', tech: 't_energy', power: -12, desc: '+12 энергии. Сжигает древесину или уголь.' });
st({ id: 'rack', name: 'Сушилка', cat: 'production', cost: { bamboo: 6, fiber: 6 }, hp: 100, size: [2, 1.8, 0.8], buildTime: 3, snap: 'grid', desc: 'Медленно превращает сырое мясо и рыбу в вяленое (жареное) без огня.' });
st({ id: 'collector', name: 'Сборщик воды', cat: 'production', cost: { bamboo: 6, leaves: 8, fiber: 4 }, hp: 120, size: [1.6, 1.8, 1.6], buildTime: 4, snap: 'grid', desc: 'Наполняет фляги. В дождь — втрое быстрее.' });
st({ id: 'planter', name: 'Грядка', cat: 'production', cost: { wood: 6, clay: 2, berries: 2 }, hp: 80, size: [2, 0.4, 2], buildTime: 3, snap: 'grid', blocks: false, desc: 'Выращивает ягоды или волокно.' });
st({ id: 'stakes', name: 'Колья', cat: 'defense', cost: { wood: 4 }, hp: 120, size: [2, 1.2, 0.8], buildTime: 2, snap: 'edge', needsTerritory: false, desc: 'Ранят тех, кто пытается пройти. Ломаются со временем.' });
st({ id: 'wall_wood', name: 'Частокол', cat: 'defense', cost: { wood: 6 }, hp: 300, size: [2, 2.8, 0.45], buildTime: 3, snap: 'edge', upgradeTo: 'wall_rein', desc: 'Заострённые брёвна. Базовая защита.' });
st({ id: 'wall_rein', name: 'Усиленная стена', cat: 'defense', cost: { hardwood: 5, fiber: 3 }, hp: 650, size: [2, 3, 0.55], buildTime: 4, snap: 'edge', upgradeTo: 'wall_stone', tech: 't_fortify', desc: 'Двойной ряд брёвен со стяжками.' });
st({ id: 'wall_stone', name: 'Каменная стена', cat: 'defense', cost: { stone: 12, clay: 2 }, hp: 1400, size: [2, 3.2, 0.7], buildTime: 6, snap: 'edge', tech: 't_masonry', desc: 'Почти не горит. Выдерживает таранщиков.' });
st({ id: 'gate', name: 'Ворота', cat: 'defense', cost: { wood: 10, fiber: 4 }, hp: 450, size: [2, 2.8, 0.45], buildTime: 4, snap: 'edge', desc: 'Открываются для вас (E). Враги должны их ломать.' });
st({ id: 'barricade', name: 'Баррикада', cat: 'defense', cost: { wood: 5, bamboo: 4 }, hp: 260, size: [2, 1.3, 1], buildTime: 2, snap: 'edge', needsTerritory: false, desc: 'Низкое укрытие из перекрещенных кольев.' });
st({ id: 'tower', name: 'Смотровая вышка', cat: 'defense', cost: { wood: 18, bamboo: 8, fiber: 6, leaves: 6 }, hp: 500, size: [2.6, 6.5, 2.6], buildTime: 8, snap: 'grid', walkTop: 4.2, desc: 'Площадка на 4 м (лестница). Ранее предупреждение о рейдах +40 с, открывает карту вокруг.' });
st({ id: 'spike_trap', name: 'Ловушка-яма', cat: 'defense', cost: { wood: 4, bamboo: 3, flint: 2 }, hp: 90, size: [1.8, 0.2, 1.8], buildTime: 2, snap: 'grid', blocks: false, desc: '3 срабатывания. Сильный урон и замедление.' });
st({ id: 'snare', name: 'Силок', cat: 'defense', cost: { fiber: 6, bamboo: 2 }, hp: 60, size: [1.2, 0.2, 1.2], buildTime: 1.5, snap: 'free', needsTerritory: false, blocks: false, desc: 'Обездвиживает цель на 4 с. Ловит мелких животных.' });
st({ id: 'fire_trap', name: 'Огненная яма', cat: 'defense', cost: { wood: 6, charcoal: 4, stone: 4 }, hp: 120, size: [1.8, 0.3, 1.8], buildTime: 3, snap: 'grid', blocks: false, tech: 't_powder', desc: 'Поджигает врагов. 5 срабатываний.' });
st({ id: 'turret', name: 'Баллиста', cat: 'defense', cost: { hardwood: 8, fiber: 8, flint: 4 }, hp: 380, size: [1.6, 1.8, 1.6], buildTime: 6, snap: 'grid', tech: 't_ballista', desc: 'Автоматически стреляет болтами (дальность 32 м). Требует стрел в лотке.', upgradeTo: 'turret2' });
st({ id: 'turret2', name: 'Баллиста II', cat: 'defense', cost: { iron: 4, gears: 2 }, hp: 600, size: [1.6, 1.9, 1.6], buildTime: 6, snap: 'grid', tech: 't_mechanics', desc: 'Быстрее и дальше (40 м).' });
st({ id: 'gun_turret', name: 'Пороховая турель', cat: 'defense', cost: { iron: 8, gears: 4, hardwood: 6 }, hp: 650, size: [1.6, 1.8, 1.6], buildTime: 10, snap: 'grid', tech: 't_powder', power: 3, desc: 'Мощная турель на энергии. Расходует пули.' });
st({ id: 'catapult', name: 'Катапульта', cat: 'defense', cost: { hardwood: 16, fiber: 10, stone: 10, gears: 1 }, hp: 700, size: [3, 3, 4], buildTime: 12, snap: 'grid', tech: 't_siege', desc: 'Бьёт камнями по площади (12–70 м). Медленная перезарядка.' });
st({ id: 'bell', name: 'Сигнальный колокол', cat: 'defense', cost: { wood: 6, iron: 1 }, hp: 140, size: [1.4, 3, 1.4], buildTime: 3, snap: 'grid', desc: 'Звенит, когда враги в 60 м от базы. Турели получают +15% скорострельности.' });
st({ id: 'trophy_rack', name: 'Стойка трофеев', cat: 'living', cost: { hardwood: 4, fiber: 4 }, hp: 160, size: [1.6, 2.2, 0.6], buildTime: 3, snap: 'grid', desc: 'Повесьте трофеи для постоянных бонусов.' });
st({ id: 'floor', name: 'Настил', cat: 'infra', cost: { wood: 4 }, hp: 200, size: [2, 0.3, 2], buildTime: 2, snap: 'grid', walkTop: 0.3, blocks: false, desc: 'Ровная площадка на любом рельефе.' });
st({ id: 'platform', name: 'Платформа на сваях', cat: 'infra', cost: { wood: 8, bamboo: 4 }, hp: 260, size: [2, 2.2, 2], buildTime: 3, snap: 'grid', walkTop: 2.2, blocks: false, desc: 'Поднятый настил 2.2 м. Можно строить над водой.' });
st({ id: 'stairs', name: 'Лестница', cat: 'infra', cost: { wood: 5 }, hp: 140, size: [2, 2.2, 3], buildTime: 2, snap: 'grid', blocks: false, desc: 'Подъём на платформы.' });
st({ id: 'bridge', name: 'Мостки', cat: 'infra', cost: { bamboo: 6, fiber: 4 }, hp: 180, size: [2, 0.3, 4], buildTime: 3, snap: 'grid', walkTop: 0.4, blocks: false, needsTerritory: false, desc: 'Переход через воду и овраги.' });
st({ id: 'path', name: 'Дорожка', cat: 'infra', cost: { stone: 2 }, hp: 999, size: [2, 0.06, 2], buildTime: 0.5, snap: 'grid', blocks: false, needsTerritory: false, desc: '+20% скорости бега.' });
st({ id: 'torch_post', name: 'Факельный столб', cat: 'infra', cost: { wood: 3, fiber: 2 }, hp: 80, size: [0.4, 2.4, 0.4], buildTime: 1, snap: 'free', blocks: false, needsTerritory: false, desc: 'Свет. Рейдеры хуже прячутся в освещённой зоне.' });
st({ id: 'lamp', name: 'Электрофонарь', cat: 'infra', cost: { iron: 2, crystal: 1 }, hp: 120, size: [0.5, 3.2, 0.5], buildTime: 2, snap: 'free', tech: 't_energy', power: 1, blocks: false, desc: 'Яркий свет, нужна энергия.' });
st({ id: 'lift', name: 'Подъёмник', cat: 'infra', cost: { hardwood: 6, fiber: 8, gears: 2 }, hp: 260, size: [2, 4.4, 2], buildTime: 6, snap: 'grid', tech: 't_mechanics', walkTop: 4.2, blocks: false, desc: 'Поднимает на высоту вышки (E).' });

// ---------------- tech tree ----------------
export interface TechDef { id: string; name: string; cost: number; req: string[]; desc: string }
export const TECH: TechDef[] = [
  { id: 't_scouting', name: 'Следопыт', cost: 1, req: [], desc: 'Сандалии, метки на карте с вышек.' },
  { id: 't_herbal', name: 'Травничество', cost: 1, req: [], desc: 'Орхидейная мазь.' },
  { id: 't_fortify', name: 'Фортификация', cost: 2, req: [], desc: 'Усиленные стены, бамбуковый доспех.' },
  { id: 't_ballista', name: 'Баллиста', cost: 2, req: ['t_fortify'], desc: 'Автоматическая турель.' },
  { id: 't_logistics', name: 'Логистика', cost: 2, req: ['t_scouting'], desc: 'Рюкзак, +15% к переносимому весу.' },
  { id: 't_metal', name: 'Металлургия', cost: 3, req: [], desc: 'Мастерская, железные инструменты.' },
  { id: 't_masonry', name: 'Каменная кладка', cost: 3, req: ['t_fortify'], desc: 'Каменные стены.' },
  { id: 't_mechanics', name: 'Механика', cost: 3, req: ['t_metal'], desc: 'Механизмы, арбалет, баллиста II, подъёмник.' },
  { id: 't_siege', name: 'Осадные машины', cost: 4, req: ['t_mechanics', 't_ballista'], desc: 'Катапульта.' },
  { id: 't_energy', name: 'Энергетика', cost: 4, req: ['t_mechanics'], desc: 'Генератор, электрофонари.' },
  { id: 't_powder', name: 'Порох', cost: 5, req: ['t_energy'], desc: 'Ружьё, пороховая турель, огненные ямы.' },
];

// ---------------- creatures ----------------
export interface CreatureDef { id: string; name: string; hp: number; speed: number; run: number; dmg: number; sight: number; hearing: number; drops: Cost; xpNotes?: number; hostile: boolean; radius: number }
export const CREATURES: Record<string, CreatureDef> = {
  boar: { id: 'boar', name: 'Кабан-бородач', hp: 70, speed: 1.6, run: 6.5, dmg: 12, sight: 18, hearing: 22, drops: { meat: 3, hide: 2, boar_tusk: 1 }, hostile: false, radius: 0.7 },
  tapir: { id: 'tapir', name: 'Тапир', hp: 110, speed: 1.2, run: 5.2, dmg: 0, sight: 20, hearing: 26, drops: { meat: 5, hide: 3 }, hostile: false, radius: 0.9 },
  crab: { id: 'crab', name: 'Краб', hp: 10, speed: 0.9, run: 2.6, dmg: 0, sight: 6, hearing: 8, drops: { meat: 1 }, hostile: false, radius: 0.3 },
  jaguar: { id: 'jaguar', name: 'Чёрный ягуар', hp: 160, speed: 2, run: 8.4, dmg: 22, sight: 34, hearing: 36, drops: { meat: 4, hide: 3, jaguar_pelt: 1 }, xpNotes: 1, hostile: true, radius: 0.8 },
  croc: { id: 'croc', name: 'Речной крокодил', hp: 220, speed: 1, run: 5.5, dmg: 30, sight: 14, hearing: 16, drops: { meat: 6, hide: 4 }, xpNotes: 1, hostile: true, radius: 1.2 },
};
export interface RaiderDef { id: string; name: string; hp: number; speed: number; run: number; dmg: number; range: number; rate: number; sight: number; hearing: number; structDmg: number; drops: Cost; ranged?: boolean }
export const RAIDERS: Record<string, RaiderDef> = {
  scout: { id: 'scout', name: 'Разведчик Багровых Масок', hp: 70, speed: 2.4, run: 6.2, dmg: 9, range: 2.4, rate: 1.1, sight: 32, hearing: 40, structDmg: 6, drops: { scrap: 1, fiber: 3 } },
  warrior: { id: 'warrior', name: 'Воин с копьём', hp: 120, speed: 2, run: 5.6, dmg: 15, range: 2.8, rate: 1.3, sight: 28, hearing: 34, structDmg: 12, drops: { scrap: 2, flint: 2, notes: 0 } },
  archer: { id: 'archer', name: 'Лучник', hp: 80, speed: 2, run: 5.4, dmg: 11, range: 26, rate: 2.2, sight: 38, hearing: 34, structDmg: 3, drops: { arrow: 4, bamboo: 2 }, ranged: true },
  brute: { id: 'brute', name: 'Таранщик', hp: 320, speed: 1.6, run: 3.8, dmg: 26, range: 3, rate: 2, sight: 24, hearing: 28, structDmg: 45, drops: { scrap: 4, gears: 1, hide: 2 } },
  torch: { id: 'torch', name: 'Поджигатель', hp: 90, speed: 2.1, run: 5.8, dmg: 8, range: 2.4, rate: 1.4, sight: 28, hearing: 32, structDmg: 8, drops: { charcoal: 3, sulfur: 1 } },
  chief: { id: 'chief', name: 'Вождь Багровых Масок', hp: 700, speed: 1.9, run: 5, dmg: 34, range: 3.2, rate: 1.6, sight: 34, hearing: 40, structDmg: 40, drops: { chief_mask: 1, notes: 3, gears: 2, crystal: 1 } },
};

// ---------------- director / survival ----------------
export const SURVIVAL = { maxHp: 100, maxStamina: 100, hungerRate: 100 / 1500, thirstRate: 100 / 1100, starveDmg: 1.2, staminaRun: 16, staminaRegen: 22, jumpCost: 10, baseCarry: 60, baseSlots: 18 };
export const DIRECTOR = {
  safePeriod: 600, // seconds
  calmFade: 75, // atmosphere change before threats
  dayLength: 1200, // full day-night cycle in seconds (20 min)
  firstRaidAfter: 900,
  raidInterval: [540, 900] as [number, number],
  raidWarning: 75,
  eventInterval: [70, 150] as [number, number],
  maxAnimals: 26, maxPredators: 3, maxRaiders: 14,
  difficulty: { easy: 0.7, normal: 1, hard: 1.35 } as Record<string, number>,
};
export const OUTPOST_LEVELS = [
  { lvl: 1, name: 'PRIMITIVE CAMP', radius: 26, req: 'Знамя, костёр, 4 стены' },
  { lvl: 2, name: 'OUTPOST', radius: 36, req: 'Вышка, верстак, 10 стен' },
  { lvl: 3, name: 'FORTIFIED BASE', radius: 48, req: 'Мастерская, печь, 2 турели, 20 стен' },
  { lvl: 4, name: 'ADVANCED FORTRESS', radius: 62, req: 'Катапульта, генератор, 12 каменных стен, мастерская II' },
];
export const SPECIALIZATIONS = {
  industry: { name: 'Промышленник', desc: 'Производство на 35% быстрее, +20% добычи.' },
  explorer: { name: 'Исследователь', desc: '+25% выносливости и скорости, +1 запись за каждую находку.' },
  warden: { name: 'Страж', desc: 'Постройки +30% прочности, турели +20% урона.' },
} as const;
export type SpecId = keyof typeof SPECIALIZATIONS;
