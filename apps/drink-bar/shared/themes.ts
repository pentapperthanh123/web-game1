export type DrinkBarThemeId = 'default' | 'noel';

export type ThemeHatType = 'none' | 'santa';
export type ThemeAmbientParticleKind = 'none' | 'snow';

export interface DrinkBarThemePalette {
  /** Wall & panoramic arch alcove */
  wallTop: string;
  wallBottom: string;
  wallEdge: string;
  archTop: string;
  archMid: string;
  archBottom: string;
  archBorder: string;
  archInnerRim: string;
  wainscotTop: string;
  wainscotBottom: string;
  /** Countertop & front paneling */
  counterTop: string;
  counterHighlight: string;
  counterFront: string;
  counterPanel: string;
  counterStripeLight: string;
  counterKickplate: string;
  counterScallopFill: string;
  counterScallopAccent: string;
  counterMatTint: string;
  /** Pendant lamps */
  lampShade: string;
  lampStripe: string | null;
  lampTrim: string;
  lampGlowInner: string;
  lampGlowMid: string;
  lampGlowOuter: string;
  /** Wall shelves */
  shelfBg: string;
  shelfBracket: string;
  shelfHighlight: string;
  /** VIP leaderboard & counter bulletin accents */
  vipRibbonTop: string;
  vipRibbonBottom: string;
  vipRibbonTail: string;
  vipRibbonStroke: string;
  vipDashBorder: string;
  bulletinDotBorder: string;
  bulletinBadgeTop: string;
  bulletinBadgeBottom: string;
  bulletinBadgeText: string;
  bulletinBow: string;
  bulletinHeart: string;
  /** Full-bottom lobby waiting mat */
  matTop: string;
  matBottom: string;
  matStripeV: string;
  matStripeH: string;
  matRim: string;
  matLaceStroke: string;
  matCharmBottom: string;
  matPawTint: string;
  /** Barista apron outfit */
  apronFill: string;
  apronTrim: string;
  apronBow: string;
  apronHasFurTrim: boolean;
  /** Café plaque & UI overlay accents */
  plaqueInnerBg: string;
  plaqueText: string;
  headerBg: string;
  headerAccent: string;
  headerBadgeBg: string;
  headerBadgeText: string;
  bannerAccent: string;
  dockBg: string;
  boardBodyFrom: string;
  boardBodyTo: string;
  boardDashedBorder: string;
  menuHeaderFrom: string;
  menuHeaderTo: string;
  menuIconColor: string;
  toppingHeaderFrom: string;
  toppingHeaderTo: string;
  danceHeaderFrom: string;
  danceHeaderTo: string;
}

export interface DrinkBarThemeDecorations {
  hatType: ThemeHatType;
  wallGarland: boolean;
  plaqueWreath: boolean;
  counterFrontDecor: boolean;
  snowCaps: boolean;
  winterWindow: boolean;
  christmasTree: boolean;
  fairyLights: boolean;
  scarves: boolean;
  poinsettiaPlant: boolean;
  preferNoelBgm: boolean;
  ambientParticles: ThemeAmbientParticleKind;
}

export interface DrinkBarThemeConfig {
  id: DrinkBarThemeId;
  label: string;
  labelEn: string;
  badgeEmoji: string;
  palette: DrinkBarThemePalette;
  decorations: DrinkBarThemeDecorations;
}

export const DEFAULT_DRINK_BAR_THEME_ID: DrinkBarThemeId = 'default';
export const DRINK_BAR_THEME_STORAGE_KEY = 'drink_bar_theme_v1';

export const DRINK_BAR_THEMES: Readonly<Record<DrinkBarThemeId, DrinkBarThemeConfig>> = {
  default: {
    id: 'default',
    label: '🌸 Pastel Mặc Định',
    labelEn: '🌸 Pastel Default',
    badgeEmoji: '🌸',
    palette: {
      wallTop: '#FFF8FA',
      wallBottom: '#FDE8EF',
      wallEdge: '#F7D5E0',
      archTop: '#FFFBF8',
      archMid: '#FDEEF3',
      archBottom: '#F8DCE6',
      archBorder: '#E6BCCB',
      archInnerRim: 'rgba(255, 255, 255, 0.8)',
      wainscotTop: 'rgba(217, 155, 156, 0.04)',
      wainscotBottom: 'rgba(217, 155, 156, 0.16)',
      counterTop: '#F7C6D7',
      counterHighlight: '#FFE4EE',
      counterFront: '#E8A5B8',
      counterPanel: '#D98CA3',
      counterStripeLight: 'rgba(255, 242, 246, 0.38)',
      counterKickplate: '#8C5156',
      counterScallopFill: '#FFF8FA',
      counterScallopAccent: '#F4A6BE',
      counterMatTint: 'rgba(181, 115, 120, 0.34)',
      lampShade: '#F4A6BE',
      lampStripe: null,
      lampTrim: '#FFF9FA',
      lampGlowInner: 'rgba(255, 245, 206, 0.36)',
      lampGlowMid: 'rgba(255, 232, 188, 0.14)',
      lampGlowOuter: 'rgba(255, 232, 188, 0)',
      shelfBg: '#E8B8C2',
      shelfBracket: '#D99BA7',
      shelfHighlight: 'rgba(255, 250, 252, 0.72)',
      vipRibbonTop: '#F9A8BE',
      vipRibbonBottom: '#F48BA3',
      vipRibbonTail: '#E07592',
      vipRibbonStroke: '#B83E63',
      vipDashBorder: '#F7C6D7',
      bulletinDotBorder: 'rgba(244, 139, 163, 0.55)',
      bulletinBadgeTop: '#FFE0EA',
      bulletinBadgeBottom: '#F7AFC4',
      bulletinBadgeText: '#7A2340',
      bulletinBow: '#F7A8BF',
      bulletinHeart: '#F48BA3',
      matTop: '#FFF9FB',
      matBottom: '#FDEAF1',
      matStripeV: 'rgba(247, 168, 191, 0.16)',
      matStripeH: 'rgba(247, 168, 191, 0.16)',
      matRim: '#E7A3B8',
      matLaceStroke: 'rgba(231, 163, 184, 0.85)',
      matCharmBottom: '#F7A8BF',
      matPawTint: 'rgba(231, 140, 166, 0.30)',
      apronFill: '#F29BB5',
      apronTrim: '#E5809E',
      apronBow: '#F0788C',
      apronHasFurTrim: false,
      plaqueInnerBg: '#FDEBF1',
      plaqueText: '#9E3A5A',
      headerBg: 'rgba(255, 249, 250, 0.95)',
      headerAccent: '#F4A6BE',
      headerBadgeBg: '#FDE4EC',
      headerBadgeText: '#9E3A5A',
      bannerAccent: '#F48BA3',
      dockBg: 'rgba(255, 244, 247, 0.94)',
      boardBodyFrom: '#FFFDF8',
      boardBodyTo: '#FFF4F7',
      boardDashedBorder: '#F7C6D7',
      menuHeaderFrom: '#FFDCE7',
      menuHeaderTo: '#F8BCD0',
      menuIconColor: '#9E3A5A',
      toppingHeaderFrom: '#E8F7EE',
      toppingHeaderTo: '#BFE8CF',
      danceHeaderFrom: '#FFF1BF',
      danceHeaderTo: '#FAD878',
    },
    decorations: {
      hatType: 'none',
      wallGarland: false,
      plaqueWreath: false,
      counterFrontDecor: false,
      snowCaps: false,
      winterWindow: false,
      christmasTree: false,
      fairyLights: false,
      scarves: false,
      poinsettiaPlant: false,
      preferNoelBgm: false,
      ambientParticles: 'none',
    },
  },
  noel: {
    id: 'noel',
    label: '🎄 Noel Giáng Sinh',
    labelEn: '🎄 Cozy Christmas',
    badgeEmoji: '🎄',
    palette: {
      wallTop: '#FDF7F2',
      wallBottom: '#F7ECE3',
      wallEdge: '#EEDCD0',
      archTop: '#FFFDF9',
      archMid: '#FBF3EB',
      archBottom: '#F1E4D8',
      archBorder: '#8FB996',
      archInnerRim: 'rgba(255, 250, 240, 0.9)',
      wainscotTop: 'rgba(143, 185, 150, 0.05)',
      wainscotBottom: 'rgba(143, 185, 150, 0.16)',
      counterTop: '#C89F81',
      counterHighlight: '#DFBFA5',
      counterFront: '#D97B84',
      counterPanel: '#C4646F',
      counterStripeLight: 'rgba(255, 245, 238, 0.32)',
      counterKickplate: '#6C3D42',
      counterScallopFill: '#FFFDF9',
      counterScallopAccent: '#8FB996',
      counterMatTint: 'rgba(110, 74, 58, 0.34)',
      lampShade: '#E06B74',
      lampStripe: '#FFFDF9',
      lampTrim: '#F7C95B',
      lampGlowInner: 'rgba(255, 236, 179, 0.42)',
      lampGlowMid: 'rgba(255, 214, 153, 0.18)',
      lampGlowOuter: 'rgba(255, 214, 153, 0)',
      shelfBg: '#C89F81',
      shelfBracket: '#A67C5E',
      shelfHighlight: 'rgba(255, 248, 238, 0.72)',
      vipRibbonTop: '#E8737E',
      vipRibbonBottom: '#CE5663',
      vipRibbonTail: '#A93F4C',
      vipRibbonStroke: '#7A202B',
      vipDashBorder: '#8FB996',
      bulletinDotBorder: 'rgba(143, 185, 150, 0.72)',
      bulletinBadgeTop: '#F9CFD4',
      bulletinBadgeBottom: '#E38A94',
      bulletinBadgeText: '#7A1E2A',
      bulletinBow: '#8FB996',
      bulletinHeart: '#D95A68',
      matTop: '#FFFBF5',
      matBottom: '#F7EDE2',
      matStripeV: 'rgba(217, 102, 114, 0.17)',
      matStripeH: 'rgba(131, 176, 139, 0.19)',
      matRim: '#8FB996',
      matLaceStroke: 'rgba(143, 185, 150, 0.85)',
      matCharmBottom: '#D95A68',
      matPawTint: 'rgba(196, 100, 111, 0.28)',
      apronFill: '#D95A68',
      apronTrim: '#BF4452',
      apronBow: '#8FB996',
      apronHasFurTrim: true,
      plaqueInnerBg: '#F4F9F2',
      plaqueText: '#8E2D38',
      headerBg: 'rgba(253, 247, 242, 0.96)',
      headerAccent: '#D97B84',
      headerBadgeBg: '#FCE6E8',
      headerBadgeText: '#8E2D38',
      bannerAccent: '#8FB996',
      dockBg: 'rgba(251, 242, 236, 0.95)',
      boardBodyFrom: '#FFFDF9',
      boardBodyTo: '#FBF3EC',
      boardDashedBorder: '#8FB996',
      menuHeaderFrom: '#F7C2C7',
      menuHeaderTo: '#DF8992',
      menuIconColor: '#8E2D38',
      toppingHeaderFrom: '#DDF0E1',
      toppingHeaderTo: '#A7D0AE',
      danceHeaderFrom: '#FFEBB0',
      danceHeaderTo: '#F4C967',
    },
    decorations: {
      hatType: 'santa',
      wallGarland: true,
      plaqueWreath: true,
      counterFrontDecor: true,
      snowCaps: true,
      winterWindow: true,
      christmasTree: true,
      fairyLights: true,
      scarves: true,
      poinsettiaPlant: true,
      preferNoelBgm: true,
      ambientParticles: 'snow',
    },
  },
};

export const DRINK_BAR_THEME_LIST: readonly DrinkBarThemeConfig[] = [
  DRINK_BAR_THEMES.default,
  DRINK_BAR_THEMES.noel,
];

export function isDrinkBarThemeId(value: unknown): value is DrinkBarThemeId {
  return typeof value === 'string' && value in DRINK_BAR_THEMES;
}

export function getDrinkBarTheme(themeId: DrinkBarThemeId | undefined): DrinkBarThemeConfig {
  if (themeId && isDrinkBarThemeId(themeId)) {
    return DRINK_BAR_THEMES[themeId];
  }
  return DRINK_BAR_THEMES[DEFAULT_DRINK_BAR_THEME_ID];
}

export function readStoredDrinkBarTheme(): DrinkBarThemeId {
  try {
    if (typeof window === 'undefined') return DEFAULT_DRINK_BAR_THEME_ID;
    const raw = window.localStorage.getItem(DRINK_BAR_THEME_STORAGE_KEY);
    return isDrinkBarThemeId(raw) ? raw : DEFAULT_DRINK_BAR_THEME_ID;
  } catch {
    return DEFAULT_DRINK_BAR_THEME_ID;
  }
}

export function saveStoredDrinkBarTheme(themeId: DrinkBarThemeId): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(DRINK_BAR_THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore blocked storage in private browser frames
  }
}

/** Resolves initial concept theme: URL query `?theme=noel` first, then `localStorage`, then `'default'`. */
export function resolveInitialDrinkBarTheme(): DrinkBarThemeId {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const queryTheme = params.get('theme')?.trim().toLowerCase();
      if (isDrinkBarThemeId(queryTheme)) {
        return queryTheme;
      }
    }
  } catch {
    // Fallback to stored theme
  }
  return readStoredDrinkBarTheme();
}

