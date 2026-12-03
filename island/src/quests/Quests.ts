// Main quest chain + optional side objectives + explorer journal entries.
export interface QuestCtx { count(id: string): number; built(id: string | string[]): number; level: number; visited(id: string): boolean; towers: number; kills(k: string): number; raids: number; tech: number; crafted(id: string): boolean; safeOver: boolean; journal: number; spec: boolean }
export interface Quest { id: string; title: string; text: string; done: (c: QuestCtx) => boolean; reward: Record<string, number>; marker?: [number, number]; optional?: boolean }
export const MAIN: Quest[] = [
  { id: 'q_look', title: 'Осмотреть остров', text: 'Осмотритесь и подберите аварийный набор у обломков (E).', done: (c) => c.visited('start_kit'), reward: { fiber: 2 }, marker: [34, 468] },
  { id: 'q_wood', title: 'Сбор древесины', text: 'Соберите 10 древесины (бейте деревья, ЛКМ). Волокно и кремень — с кустов и камней.', done: (c) => c.count('wood') >= 10, reward: { flint: 2 } },
  { id: 'q_tool', title: 'Первый инструмент', text: 'Создайте каменный топор (C — крафт).', done: (c) => c.crafted('stone_axe'), reward: { fiber: 4 } },
  { id: 'q_stone', title: 'Добыча камня', text: 'Создайте каменную кирку и добудьте 12 камня.', done: (c) => c.count('stone') >= 12, reward: { wood: 6 } },
  { id: 'q_banner', title: 'ПОСТРОЙ СВОЙ ПЕРВЫЙ АВАНПОСТ', text: 'Выберите место и установите Знамя аванпоста (B — строительство). Знамя задаёт территорию базы.', done: (c) => c.built('banner') > 0, reward: { wood: 10, fiber: 4 } },
  { id: 'q_camp', title: 'Лагерь', text: 'Постройте костёр и 4 секции частокола.', done: (c) => c.built('campfire') > 0 && c.built(['wall_wood', 'wall_rein', 'wall_stone', 'gate']) >= 4, reward: { notes: 1 } },
  { id: 'q_bench', title: 'Верстак', text: 'Постройте верстак: откроются лук, стрелы и броня.', done: (c) => c.built(['workbench', 'workbench2']) > 0, reward: { bamboo: 6 } },
  { id: 'q_def', title: 'Первая защита', text: 'Постройте защитное сооружение: колья, баррикаду, ловушку или вышку.', done: (c) => c.built(['stakes', 'barricade', 'spike_trap', 'tower', 'turret', 'snare']) > 0, reward: { notes: 1 } },
  { id: 'q_prep', title: 'Подготовка к угрозе', text: 'Создайте лук и 10 стрел. Ворота помогут закрыть периметр.', done: (c) => c.count('arrow') >= 10 && (c.count('bow') > 0 || c.crafted('bow')), reward: { arrow: 6 } },
  { id: 'q_tower', title: 'Глаза острова', text: 'Поднимитесь на любую вышку связи — она откроет часть карты.', done: (c) => c.towers > 0, reward: { notes: 1 } },
  { id: 'q_tech', title: 'Знания древних', text: 'Изучите первую технологию (T — дерево технологий). Записи находят в руинах и тайниках.', done: (c) => c.tech > 0, reward: { notes: 1 } },
  { id: 'q_outpost2', title: 'Уровень: OUTPOST', text: 'Вышка, верстак, 10 стен — превратите лагерь в аванпост.', done: (c) => c.level >= 2, reward: { hardwood: 6, notes: 1 } },
  { id: 'q_spec', title: 'Специализация', text: 'Выберите специализацию аванпоста у Знамени (E).', done: (c) => c.spec, reward: { notes: 1 } },
  { id: 'q_raid', title: 'Выстоять', text: 'Отразите первый рейд Багровых Масок.', done: (c) => c.raids > 0, reward: { notes: 2, gears: 1 } },
  { id: 'q_ruins', title: 'Храм Солнечного Змея', text: 'Исследуйте западные руины.', done: (c) => c.visited('lm_ruins'), reward: { notes: 1 }, marker: [-380, 10] },
  { id: 'q_cave', title: 'Пещеры Эха', text: 'Найдите пещеры на севере: руда, сера, кристаллы.', done: (c) => c.visited('lm_cave'), reward: { notes: 1 }, marker: [-170, -330] },
  { id: 'q_workshop', title: 'Мастерская', text: 'Изучите Металлургию и постройте мастерскую и печь.', done: (c) => c.built(['workshop', 'workshop2']) > 0 && c.built('smelter') > 0, reward: { iron: 3 } },
  { id: 'q_outpost3', title: 'Уровень: FORTIFIED BASE', text: 'Мастерская, печь, 2 турели, 20 стен.', done: (c) => c.level >= 3, reward: { gears: 2, notes: 2 } },
  { id: 'q_chief', title: 'Сердце тьмы', text: 'Найдите лагерь Багровых Масок на северо-западе и победите вождя (приходит с крупными рейдами).', done: (c) => c.kills('chief') > 0, reward: { notes: 3 }, marker: [-360, -300] },
  { id: 'q_outpost4', title: 'Уровень: ADVANCED FORTRESS', text: 'Катапульта, генератор, 12 каменных стен, мастерская II.', done: (c) => c.level >= 4, reward: { crystal: 2, notes: 3 } },
];
export const SIDE: Quest[] = [
  { id: 's_village', title: 'Тихая Пристань', text: 'Обыщите заброшенный посёлок.', done: (c) => c.visited('lm_village'), reward: { scrap: 3 }, optional: true, marker: [320, 380] },
  { id: 's_falls', title: 'Водопад Двух Радуг', text: 'Доберитесь до водопада на восточной реке.', done: (c) => c.visited('lm_falls'), reward: { orchid: 2 }, optional: true, marker: [304, -150] },
  { id: 's_wreck', title: 'Скрытая бухта', text: 'Говорят, на западе разбился галеон.', done: (c) => c.visited('lm_wreck'), reward: { notes: 1 }, optional: true },
  { id: 's_hunter', title: 'Охотник', text: 'Добудьте шкуру ягуара.', done: (c) => c.kills('jaguar') > 0, reward: { hide: 3 }, optional: true },
  { id: 's_towers', title: 'Картограф', text: 'Активируйте все 3 вышки связи.', done: (c) => c.towers >= 3, reward: { notes: 2 }, optional: true },
  { id: 's_journal', title: 'Натуралист', text: 'Заполните 12 записей в дневнике (J).', done: (c) => c.journal >= 12, reward: { notes: 2 }, optional: true },
  { id: 's_peak', title: 'Пик Ветров', text: 'Поднимитесь на высшую точку острова.', done: (c) => c.visited('lm_peak'), reward: { notes: 1 }, optional: true },
];
export const JOURNAL: Record<string, { title: string; text: string }> = {
  boar: { title: 'Кабан-бородач', text: 'Пугливый, но в ярости бросается на обидчика. Даёт мясо, шкуры и клыки.' },
  tapir: { title: 'Тапир', text: 'Мирный великан равнин. Убегает от шума.' },
  crab: { title: 'Береговой краб', text: 'Прячется у кромки воды. Лёгкая добыча.' },
  jaguar: { title: 'Чёрный ягуар', text: 'Ночной охотник джунглей. Подкрадывается и прыгает. Боится огня.' },
  croc: { title: 'Речной крокодил', text: 'Подстерегает у реки. Не входите в воду без нужды.' },
  scout: { title: 'Разведчик Масок', text: 'Быстрый, слышит шум издалека. Первым находит аванпост.' },
  warrior: { title: 'Воин с копьём', text: 'Основная сила рейдов.' }, archer: { title: 'Лучник', text: 'Держит дистанцию. Укрывайтесь за стенами.' },
  brute: { title: 'Таранщик', text: 'Ломает стены. Каменные стены держат его дольше.' }, torch: { title: 'Поджигатель', text: 'Поджигает деревянные постройки. Дождь гасит огонь.' },
  chief: { title: 'Вождь Масок', text: 'Ведёт крупные рейды. Его маска — ценный трофей.' },
  palm: { title: 'Кокосовая пальма', text: 'Древесина, листья для кровли, иногда кокосы.' }, jungle: { title: 'Дерево джунглей', text: 'Много древесины, немного твёрдой.' },
  giant: { title: 'Древний гигант', text: 'Лучший источник твёрдой древесины.' }, bamboo: { title: 'Бамбук', text: 'Луки, стрелы, мостки.' },
  ore: { title: 'Железная жила', text: 'Нужна кирка. Северные скалы и пещеры.' }, sulfur: { title: 'Сера', text: 'Для пороха. Встречается в пещерах.' },
  crystal: { title: 'Лазурный кристалл', text: 'Светится в темноте. Используется в электрофонарях.' }, orchid: { title: 'Кровавая орхидея', text: 'Растёт у водопадов. Основа мази.' },
  clay: { title: 'Речная глина', text: 'На берегах реки. Печь и каменная кладка.' }, bush: { title: 'Ягодник', text: 'Быстрая еда. Отрастает.' },
};
export const LM_JOURNAL = (id: string, name: string, hint: string) => ({ title: name, text: hint });
