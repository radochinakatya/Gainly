import type { Equipment, Exercise, Muscle, Track } from '../types';

// [id, название, мышцы, оборудование, базовое?]
type Row = [string, string, Muscle, Equipment, boolean?];

const TIME_IDS = new Set(['plank']);

const ROWS: Row[] = [
  ['squat', 'Присед со штангой', 'legs', 'barbell', true],
  ['legpress', 'Жим ногами', 'legs', 'machine', true],
  ['bulgar', 'Болгарские выпады', 'legs', 'dumbbell', true],
  ['lunge', 'Выпады назад с гантелями', 'legs', 'dumbbell'],
  ['lunge-short', 'Выпады назад, неглубокие', 'legs', 'dumbbell'],
  ['goblet', 'Присед с гантелью (гоблет)', 'legs', 'dumbbell', true],
  ['legext', 'Разгибание ног в тренажёре', 'legs', 'machine'],
  ['legcurl', 'Сгибание ног в тренажёре', 'legs', 'machine'],
  ['calf', 'Подъём на носки стоя', 'legs', 'bodyweight'],
  ['rdl', 'Румынская тяга', 'glutes', 'barbell', true],
  ['dl-db', 'Становая тяга с гантелями', 'glutes', 'dumbbell', true],
  ['bridge', 'Ягодичный мост', 'glutes', 'barbell', true],
  ['kick', 'Отведение ноги в кроссовере', 'glutes', 'cable'],
  ['hyper', 'Гиперэкстензия', 'glutes', 'bodyweight'],
  ['abduct', 'Разведение ног в тренажёре', 'glutes', 'machine'],
  ['pulldown', 'Тяга верхнего блока', 'back', 'cable', true],
  ['row-db', 'Тяга гантели в наклоне', 'back', 'dumbbell', true],
  ['row-cable', 'Тяга горизонтального блока', 'back', 'cable', true],
  ['row-bar', 'Тяга штанги в наклоне', 'back', 'barbell', true],
  ['pullup', 'Подтягивания', 'back', 'bodyweight', true],
  ['facepull', 'Тяга каната к лицу', 'back', 'cable'],
  ['press-db', 'Жим гантелей лёжа', 'chest', 'dumbbell', true],
  ['bench', 'Жим штанги лёжа', 'chest', 'barbell', true],
  ['pushup', 'Отжимания', 'chest', 'bodyweight', true],
  ['dips-bench', 'Отжимания от скамьи', 'chest', 'bodyweight'],
  ['fly', 'Сведение гантелей лёжа', 'chest', 'dumbbell'],
  ['ohp', 'Жим гантелей сидя', 'shoulders', 'dumbbell', true],
  ['raise', 'Махи в стороны', 'shoulders', 'dumbbell'],
  ['rear-delt', 'Махи в наклоне на заднюю дельту', 'shoulders', 'dumbbell'],
  ['curl', 'Сгибания с гантелями', 'arms', 'dumbbell'],
  ['hammer', 'Молотковые сгибания', 'arms', 'dumbbell'],
  ['triceps-cable', 'Разгибания на трицепс в блоке', 'arms', 'cable'],
  ['french', 'Французский жим с гантелью', 'arms', 'dumbbell'],
  ['crunch', 'Скручивания', 'core', 'bodyweight'],
  ['plank', 'Планка', 'core', 'bodyweight'],
  ['leg-raise', 'Подъём ног в висе', 'core', 'bodyweight'],
  ['russian', 'Русские скручивания', 'core', 'bodyweight'],
];

const stepFor = (e: Equipment) => (e === 'dumbbell' ? 1 : e === 'bodyweight' ? 0 : 2.5);
const trackFor = (id: string, equipment: Equipment): Track => (TIME_IDS.has(id) ? 'time' : equipment === 'bodyweight' ? 'reps' : 'load');

export const BASE_EXERCISES: Exercise[] = ROWS.map(([id, name, muscle, equipment, compound]) => ({
  id: `ex-${id}`,
  name,
  muscle,
  equipment,
  compound: !!compound,
  restSec: compound ? 150 : 90,
  weightStep: stepFor(equipment),
  track: trackFor(id, equipment),
}));

export const MUSCLE_LABEL: Record<Muscle, string> = {
  legs: 'Ноги',
  glutes: 'Ягодицы',
  back: 'Спина',
  chest: 'Грудь',
  shoulders: 'Плечи',
  arms: 'Руки',
  core: 'Пресс',
};

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'штанга',
  dumbbell: 'гантели',
  machine: 'тренажёр',
  cable: 'блок',
  bodyweight: 'свой вес',
};

/** Цвет плитки группы мышц (токены дизайна). */
export const MUSCLE_TINT: Record<Muscle, string> = {
  legs: '#FFE3C7',
  glutes: '#FFD9EA',
  back: '#D7E8FF',
  chest: '#E9E2FF',
  shoulders: '#DDEFD2',
  arms: '#FFF1C2',
  core: '#FFE3EF',
};
