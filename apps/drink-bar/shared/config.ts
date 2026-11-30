import type { AutoBotPace, DrinkBarConfig } from './types';

export const DRINK_BAR_PORTS = {
  CLIENT: 8070,
  ADMIN: 8071,
  SERVER: 4000,
} as const;

export const DRINK_BAR_SYNC_CHANNEL = 'DRINK_BAR_LIVE_SYNC_V1' as const;

export const DRINK_BAR_SOCKET_EVENTS = {
  SYNC: 'drinkbar:sync',
  STATE: 'drinkbar:state',
} as const;

export const DRINK_BAR_STORAGE_KEYS = {
  LAST_TIKTOK_ID: 'drink_bar_last_tiktok_id',
  ADMIN_PREFS: 'drink_bar_admin_prefs_v1',
  SHOW_LIVE_PREVIEW: 'drink_bar_show_live_preview',
  MANUAL_TTS_HISTORY: 'drink_bar_manual_tts_history_v1',
  UNLOCKED_TOPPING_USERS: 'drink_bar_unlocked_topping_users_v1',
} as const;

export const DEFAULT_TIKTOK_USERNAME = 'bap.daily.lifestyle99' as const;
export const TIKTOK_ROOM_ID_REGEX = /^\d{15,22}$/;
export const DEFAULT_TIKTOK_ROOM_ID = '7713147571686476565' as const;
export const SHOP_PLAQUE_TITLE = '♡ BẮP DAILY ♡' as const;

export const TIKTOK_API_ENDPOINTS = {
  CHECK: '/api/tiktok/check',
  CONNECT: '/api/tiktok/connect',
  DISCONNECT: '/api/tiktok/disconnect',
} as const;

export const DRINK_BAR_LOCAL_SYNC_ENDPOINTS = {
  EVENTS: '/api/drinkbar-sync/events',
  EMIT: '/api/drinkbar-sync/emit',
} as const;

export const COPY_FEEDBACK_DURATION_MS = 1600 as const;

export const STAGE_METRICS = {
  WIDTH: 720,
  HEIGHT: 1080,
  TARGET_FPS: 30,
  FRAME_INTERVAL_MS: 1000 / 30,
  DEVICE_PIXEL_RATIO: 1,
  MAX_PARTICLES: 60,
  HEADER_TOP_Y: 16,
  HEADER_END_Y: 74,
  SHELF_START_Y: 84,
  SHELF_END_Y: 235,
  LEFT_COL_X: 24,
  LEFT_COL_WIDTH: 224,
  GIFT_CARD_START_Y: 255,
  GIFT_CARD_END_Y: 455,
  QUEUE_CARD_START_Y: 472,
  QUEUE_CARD_END_Y: 745,
  COUNTER_TOP_Y: 660,
  COUNTER_END_Y: 828,
  CUP_LEFT_X: 362,
  CUP_RIGHT_X: 454,
  CUP2_LEFT_X: 498,
  CUP2_RIGHT_X: 590,
  CUP_TOP_Y: 420,
  CUP_BOTTOM_Y: 685,
  BARTENDER_LEFT_X: 270,
  BARTENDER_RIGHT_X: 690,
  BARTENDER_TOP_Y: 375,
  BARTENDER_BOTTOM_Y: 680,
  GUESTS_START_X: 305,
  GUESTS_END_X: 635,
  GUESTS_TOP_Y: 680,
  GUESTS_BOTTOM_Y: 956,
  SAFE_CHAT_START_Y: 960,
} as const;

export const DRINK_BAR_PALETTE = {
  OUTLINE: '#3B2820',
  WALL_TOP: '#FFF5F7',
  WALL_BOTTOM: '#FCE7EE',
  ARCH_TINT: '#F8D7E3',
  SHELF_WOOD: '#D4929D',
  SHELF_HIGHLIGHT: '#EBB6C0',
  COUNTER_TOP: '#D99B9C',
  COUNTER_HIGHLIGHT: '#ECC4CB',
  COUNTER_BODY: '#C48285',
  COUNTER_PANEL: '#B57378',
  CARD_BG: '#FFF9FA',
  CARD_SOFT: '#FDEBF1',
  TEXT_PRIMARY: '#3B2820',
  TEXT_MUTED: '#855E68',
  VIP_GOLD: '#F7C95B',
  VIP_GOLD_LIGHT: '#FFF1C2',
  SIGNATURE_GOLD: '#F4B83E',
  SIGNATURE_GLOW: '#FFE799',
  MINT_BADGE: '#F4A6BE',
  MINT_TEXT: '#7A2840',
  PEACH_BADGE: '#F7C6D7',
  ROSE_ACCENT: '#F48BA3',
  SAFE_ZONE_LINE: '#8C6E5D',
} as const;

export const GAMEPLAY_LIMITS = {
  DEFAULT_BREW_DURATION_SEC: 18,
  MIN_BREW_DURATION_SEC: 10,
  RUSH_MIN_BREW_DURATION_SEC: 10,
  MAX_BREW_DURATION_SEC: 30,
  SHOWCASE_DURATION_MS: 2200,
  RUSH_MIN_SHOWCASE_DURATION_MS: 2200,
  ORDER_SPAM_COOLDOWN_MS: 5000,
  ORDER_QUOTA_FULL_NOTICE_COOLDOWN_MS: 15000,
  FLAVOR_SWITCH_COOLDOWN_MS: 4000,
  MODIFIER_UPDATE_COOLDOWN_MS: 3000,
  MAX_FLAVOR_SWITCHES_PER_ORDER: 2,
  MAX_MODIFIER_UPDATES_PER_ORDER: 3,
  USER_SPAM_SOFT_MUTE_MS: 25000,
  USER_SPAM_VIOLATION_THRESHOLD: 4,
  FOLLOW_HINT_COOLDOWN_MS: 15000,
  WAITING_REMINDER_COOLDOWN_MS: 5000,
  DUPLICATE_CHAT_COOLDOWN_MS: 10000,
  MAX_CUPS_PER_COMMENT: 3,
  LIKE_BATCH_INTERVAL_MS: 60,
  LIKE_PROGRESS_PER_HEART: 0.75,
  LIKE_MAX_BATCH_PROGRESS: 6.5,
  SPEED_BOOST_DURATION_MS: 3200,
  SPEED_BOOST_MULTIPLIER: 1.65,
  WAVE_DURATION_MS: 2500,
  RUSH_QUEUE_THRESHOLD: 20,
  RUSH_FATIGUE_TRIGGER_MS: 90000,
  RUSH_FATIGUE_DURATION_MS: 5200,
  RUSH_FATIGUE_COOLDOWN_MS: 210000,
  HEART_GOAL_TARGET: 100,
  TURBO_BREW_DURATION_MS: 16000,
  TURBO_BREW_MULTIPLIER: 1.85,
  TURBO_SHOWCASE_DURATION_MS: 1850,
  DANCE_SMALL_DURATION_MS: 4800,
  DANCE_MEDIUM_DURATION_MS: 5600,
  DANCE_LARGE_DURATION_MS: 6500,
  DANCE_SUPER_DURATION_MS: 7800,
  DANCE_MAX_DURATION_MS: 8800,
  DANCE_BURST_EXTEND_MS: 1200,
  DANCE_TRANSITION_MS: 200,
  SPEECH_MAX_CHARS: 24,
  SPEECH_TTL_MS: 3200,
  RECRUITMENT_WINDOW_MS: 35000,
  RECRUITMENT_MAX_REPLIES_PER_WINDOW: 2,
  RECRUITMENT_BANTER_GLOBAL_COOLDOWN_MS: 9000,
  RECRUITMENT_BANTER_USER_COOLDOWN_MS: 16000,
  ORDERS_PAUSED_NOTICE_COOLDOWN_MS: 8000,
  GUEST_BUBBLE_MAX_CHARS: 26,
  GUEST_BUBBLE_TTL_MS: 3800,
  MAX_SHELF_ITEMS: 4,
  MAX_VISIBLE_QUEUE: 3,
  MAX_QUEUE_TOTAL: 80,
  MAX_GUEST_SLOTS: 24,
  INACTIVE_PRUNE_MIN_QUEUE: 20,
  INACTIVE_ORDER_TTL_MS: 5 * 60 * 1000,
  INACTIVE_PRUNE_INTERVAL_MS: 2000,
  MIC_MODE_VOLUME_GAIN: 0.3,
  NORMAL_VOLUME_GAIN: 0.85,
  DEFAULT_CAPACITY_ML: 1500,
  MIN_CAPACITY_ML: 1000,
  MAX_CAPACITY_ML: 3000,
  CAPACITY_STEP_ML: 250,
  COST_PER_DRINK_ML: 250,
  LOW_STOCK_THRESHOLD_ML: 250,
  GIFT_RESUPPLY_ML: 500,
  AUTO_RESTOCK_DELAY_MS: 45000,
  TTS_RATE: 1.15,
  TURBO_TTS_RATE: 1.38,
  TTS_PITCH: 1.08,
  TTS_IDLE_INITIAL_MIN_MS: 350,
  TTS_IDLE_INITIAL_MAX_MS: 650,
  TTS_IDLE_REPEAT_MIN_MS: 5500,
  TTS_IDLE_REPEAT_MAX_MS: 7500,
  TTS_LIKE_COOLDOWN_MS: 12000,
  TTS_DUCK_FACTOR: 0.28,
  TTS_SFX_DUCK_FACTOR: 0.85,
  TTS_MAX_QUEUE_ITEMS: 8,
  TTS_STALE_ITEM_MS: 16000,
  TTS_READY_STALE_MS: 12000,
  TTS_WATCHDOG_MS: 8500,
  TTS_READY_PREWARM_PROGRESS: 55,
  TTS_SAFE_MAX_CHARS: 175,
  MANUAL_TTS_MAX_CHARS: 160,
  MANUAL_TTS_HISTORY_LIMIT: 5,
  MAX_CHAT_TOPPINGS_PER_CUP: 2,
  TTS_FOLLOW_HINT_COOLDOWN_MS: 15000,
  UNLOCKED_USERS_MAX_TRACKED: 500,
  CAFE_BGM_URL: '/audio/cafe-bgm.mp3',
  // All tracks: Kevin MacLeod (incompetech.com), CC BY 4.0 — credits in admin/public/audio/CREDITS.md
  CAFE_BGM_PLAYLIST: [
    '/audio/cafe-bgm.mp3',
    '/audio/cafe-bossa-antigua.mp3',
    '/audio/noel-2.mp3',
    '/audio/cafe-carefree.mp3',
    '/audio/noel-3.mp3',
    '/audio/cafe-easy-lemon.mp3',
    '/audio/noel-angels.mp3',
    '/audio/cafe-lobby-time.mp3',
    '/audio/noel-4.mp3',
  ],
  CAFE_BGM_BASE_GAIN: 0.42,
  CAFE_BGM_DANCE_DUCK_GAIN: 0,
  MANEKI_NEKO_EXCITED_MS: 1500,
  CTA_SLIDE_INTERVAL_MS: 6500,
} as const;

export const GIFT_TIER_THRESHOLDS = {
  SMALL_MIN: 1,
  SMALL_MAX: 4,
  MEDIUM_MIN: 5,
  MEDIUM_MAX: 9,
  LARGE_MIN: 10,
  LARGE_MAX: 19,
  SUPER_MIN: 20,
} as const;

export const MAX_ORDERS_PER_USER_OPTIONS = [1, 2, 3, 5, 0] as const;

export const DEFAULT_DRINK_BAR_CONFIG: DrinkBarConfig = {
  language: 'VI',
  brewDurationSec: GAMEPLAY_LIMITS.DEFAULT_BREW_DURATION_SEC,
  sfxEnabled: true,
  sfxMusicEnabled: true,
  bgmEnabled: true,
  ttsEnabled: true,
  masterVolume: 0.85,
  micMode: false,
  showSafeZone: false,
  showVipLeaderboard: true,
  defaultCapacityMl: GAMEPLAY_LIMITS.DEFAULT_CAPACITY_ML,
  autoRestockEnabled: true,
  unlimitedInventory: true,
  maxOrdersPerUser: 1,
  ordersPaused: false,
  ordersPausedUpdatedAt: 0,
};

export interface AutoBotPaceConfig {
  intervalMs: number;
  orderChance: number;
  flavorChatChance: number;
  likeChance: number;
  smallGiftChance: number;
  mediumGiftChance: number;
  largeGiftChance: number;
}

export const AUTOBOT_PACE_PRESETS: Record<AutoBotPace, AutoBotPaceConfig> = {
  SLOW: {
    intervalMs: 2800,
    orderChance: 0.44,
    flavorChatChance: 0.30,
    likeChance: 0,
    smallGiftChance: 0.15,
    mediumGiftChance: 0.08,
    largeGiftChance: 0.03,
  },
  NORMAL: {
    intervalMs: 1650,
    orderChance: 0.42,
    flavorChatChance: 0.28,
    likeChance: 0,
    smallGiftChance: 0.16,
    mediumGiftChance: 0.09,
    largeGiftChance: 0.05,
  },
  FAST: {
    intervalMs: 900,
    orderChance: 0.40,
    flavorChatChance: 0.28,
    likeChance: 0,
    smallGiftChance: 0.16,
    mediumGiftChance: 0.10,
    largeGiftChance: 0.06,
  },
};

export const DEMO_BOT_NAMES: readonly string[] = [
  'Minh Anh',
  'Gia Huy',
  'Linh Chi',
  'Hoàng Nam',
  'Bảo Ngọc',
  'Tuấn Kiệt',
  'Khánh Vy',
  'Quốc Bảo',
  'Mai Phương',
  'Đức Anh',
  'Hà My',
  'Nhật Minh',
  'Thảo Nhi',
  'Khả Hân',
  'Phúc Lâm',
  'Yến Nhi',
];

export const MANUAL_TTS_PRESET_PHRASES_VI: readonly string[] = [
  'Chào bạn mới vào live nha, comment tên món để mình pha liền tay nhé!',
  'Quán hoàn toàn miễn phí nha, bạn chỉ cần gõ matcha, trà sữa, trà đào hoặc cà phê!',
  'Cảm ơn bạn yêu đã thả tim và ở lại chơi cùng quán nha!',
  'Bạn muốn ít đá, ít đường hay không đá cứ nhắn kèm tên món giúp mình nha!',
];

export const MANUAL_TTS_PRESET_PHRASES_EN: readonly string[] = [
  'Welcome to the live bar! Drop a drink name in chat and I will make it for you!',
  'Ordering is totally free! Just type matcha, milk tea, peach tea, coffee or soda!',
  'Thank you so much for the likes and hanging out at the cafe!',
  'You can customize with less sugar, less ice or no ice right in chat!',
];
