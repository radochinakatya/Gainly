export const colors = {
   // основа
  bg: '#FBF6EC',
  surface: '#FFFFFF',
  line: '#F1EBDF',
  ink: '#1A1A1A',
  muted: '#6B6257',
  disabled: '#B8AFA3',
  // акцент и БЖУ
  accent: '#FF8FC0',
  accentSoft: '#FFE3EF',
  hint: '#FFB8D9',
  protein: '#FF6FAE',
  fat: '#F58A1F',
  carbs: '#1FA68E',
  fiber: '#5FA83A',
  // разделы: основной цвет и фон карточки
  food: '#FFD54F',
  foodSoft: '#FFF1C2',
  water: '#4C9BFF',
  waterSoft: '#D7E8FF',
  activity: '#8BCB6A',
  activitySoft: '#DDEFD2',
  body: '#B39DFF',
  bodySoft: '#E9E2FF',
  training: '#FFAA5C',
  trainingSoft: '#FFE3C7',
  nav: '#1A1A1A',
  navInk: '#CFC8BE',
  // статусы
  success: '#3E7A22',
  successSoft: '#DDEFD2',
  warningSoft: '#FFE3C7',
  danger: '#C62828',
  overlay: 'rgba(26, 26, 26, 0.45)',
} as const;

export const radius = {
  xs: 8, // мини-элементы
  sm: 12, // иконки, вложенные блоки
  md: 16, // поля, плитки
  lg: 20, // списки
  xl: 24, // карточки, кнопки
  sheet: 32, // шторка
  full: 9999, // чипы, круглые кнопки
} as const;

export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const fonts = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
} as const;

export const typography = {
  numXl: { fontFamily: fonts.bold, fontSize: 60, lineHeight: 60, letterSpacing: -1.8 },
  numL: { fontFamily: fonts.bold, fontSize: 48, lineHeight: 48, letterSpacing: -1.44 },
  h1: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  h2: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28 },
  h3: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 28 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  bodyS: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  bodySStrong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  captionStrong: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
} as const;

export type ColorName = keyof typeof colors;
export type TypographyVariant = keyof typeof typography;