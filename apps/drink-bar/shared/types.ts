export type Language = 'EN' | 'VI';

export type DrinkCategoryId =
  | 'coffee'
  | 'milktea'
  | 'tea_soda'
  | 'smoothie_juice';

export type RecipePipelineType =
  | 'coffee'
  | 'cacao'
  | 'matcha'
  | 'milktea_boba'
  | 'fruit_tea'
  | 'soda'
  | 'juice_smoothie';

export type FruitGarnishType =
  | 'leaf'
  | 'peach'
  | 'bean'
  | 'berry'
  | 'blueberry'
  | 'passion'
  | 'lime'
  | 'orange'
  | 'watermelon'
  | 'avocado'
  | 'mango'
  | 'lychee'
  | 'guava';

export type RecipeId =
  | 'coffee_black'
  | 'coffee_milk'
  | 'bac_xiu'
  | 'coffee_salt'
  | 'cacao'
  | 'coconut_coffee'
  | 'thai_tea'
  | 'matcha'
  | 'thai_green_tea'
  | 'taro_milk_tea'
  | 'brown_sugar_milk'
  | 'strawberry_milk_tea'
  | 'peach_tea'
  | 'lime_tea'
  | 'strawberry_tea'
  | 'lychee_tea'
  | 'berry_soda'
  | 'passion_soda'
  | 'blue_citrus'
  | 'watermelon_juice'
  | 'avocado_smoothie'
  | 'strawberry_smoothie'
  | 'mango_smoothie'
  | 'guava_juice';

export type BrewToolType =
  | 'chasen'
  | 'shaker'
  | 'coffee_machine'
  | 'soda_pour'
  | 'juicer';

export type BrewStageNumber = 1 | 2 | 3 | 4 | 5;

export type ToppingId =
  | 'boba_pearls'
  | 'jelly_cubes'
  | 'egg_pudding'
  | 'aloe_chia'
  | 'choco_drizzle'
  | 'cream_swirl'
  | 'fruit_slice'
  | 'sparkle_aura';

export type SugarLevel = 'LESS' | 'NORMAL' | 'SWEET';

export type IceLevel = 'NONE' | 'LESS' | 'NORMAL' | 'EXTRA';

export type BartenderMood =
  | 'IDLE'
  | 'BREWING'
  | 'HAPPY'
  | 'CHEERING'
  | 'TIKTOK_DANCE'
  | 'TIRED';

export type RushBanterKind = 'RECRUIT' | 'RAISE_PAY' | 'SELF_CHEER';

export type DrinkPhase = 'IDLE' | 'BREWING' | 'SHOWCASE';

export type AutoBotPace = 'SLOW' | 'NORMAL' | 'FAST';

export type GiftTier = 'SMALL' | 'MEDIUM' | 'LARGE' | 'SUPER';

export type DanceStyle = 'heart_sway' | 'groove_wave' | 'party_hype' | 'super_spin';

export type SfxKind =
  | 'cup_place'
  | 'sugar_click'
  | 'ice_clink'
  | 'matcha_scoop'
  | 'chasen'
  | 'whip_froth'
  | 'shaker'
  | 'cafe_drip'
  | 'soda_fizz'
  | 'juicer'
  | 'pour'
  | 'topping'
  | 'lid_snap'
  | 'straw_insert'
  | 'chime'
  | 'signature'
  | 'chat_pop'
  | 'like_pop'
  | 'wake_pop'
  | 'dance_jingle';

export type CoreEventType =
  | 'CHAT'
  | 'GIFT'
  | 'LIKE'
  | 'JOIN'
  | 'FOLLOW'
  | 'SHARE'
  | 'ROOM_STATS'
  | 'SESSION_STATUS';

export interface ViewerProfile {
  id: string;
  nickname: string;
  avatarUrl?: string;
}

export interface NormalizedLiveEvent {
  type: CoreEventType;
  platform?: string;
  source?: 'REAL' | 'SIMULATOR' | 'AUTOBOT';
  timestamp: number;
  user?: ViewerProfile;
  text?: string;
  cleanText?: string;
  giftId?: string | number;
  giftName?: string;
  coinValue?: number;
  repeatCount?: number;
  isStreakEnd?: boolean;
  count?: number;
  viewerCount?: number;
  activeUserIds?: string[];
}

export type TikTokConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

export interface TikTokStatusPayload {
  status: TikTokConnectionState;
  username: string;
  roomId?: string;
  error?: string;
  attempt?: number;
  nextRetryAt?: number | null;
}

export type TikTokCheckStatusCode =
  | 'LIVE'
  | 'OFFLINE'
  | 'USER_NOT_FOUND'
  | 'BLOCKED'
  | 'ERROR';

export interface TikTokCheckResult {
  success: boolean;
  status: TikTokCheckStatusCode;
  username: string;
  roomId?: string;
  title?: string;
  streamerNickname?: string;
  viewerCount?: number;
  isLive: boolean;
  latencyMs: number;
  connectorVersion: string;
  message: string;
  checkedAt: number;
  details?: {
    rawStatus?: number;
    activeSessionStatus: string;
    hasActiveConnection: boolean;
    activeRoomId?: string;
  };
}

export interface DrinkOrder {
  orderId: string;
  user: ViewerProfile;
  recipeId: RecipeId;
  toppings: ToppingId[];
  sugarLevel: SugarLevel;
  iceLevel: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  flavorSwitchCount?: number;
  modifierUpdateCount?: number;
  isVip: boolean;
  isSignature: boolean;
  isGlowUpgraded: boolean;
  secretComboName?: string;
  createdAt: number;
  lastActiveAt?: number;
}

export interface ActiveDrink extends DrinkOrder {
  progress: number; // 0 to 100
  phase: DrinkPhase;
  showcaseRemainingMs: number;
  lastUpdatedAt: number;
}

export interface FinishedDrink {
  orderId: string;
  user: ViewerProfile;
  recipeId: RecipeId;
  toppings: ToppingId[];
  isVip: boolean;
  isSignature: boolean;
  secretComboName?: string;
  completedAt: number;
}

export interface GuestBubble {
  id: string;
  userId: string;
  nickname: string;
  text: string;
  slotIndex: number;
  expiresAt: number;
}

export interface BartenderSpeech {
  text: string;
  expiresAt: number;
}

export interface InventorySlot {
  recipeId: RecipeId;
  currentMl: number;
  maxMl: number;
  restockAt: number | null;
}

export type DrinkInventoryMap = Record<RecipeId, InventorySlot>;

export interface DrinkBarConfig {
  language: Language;
  brewDurationSec: number;
  sfxEnabled: boolean;
  sfxMusicEnabled: boolean;
  bgmEnabled: boolean;
  ttsEnabled: boolean;
  masterVolume: number;
  micMode: boolean;
  showSafeZone: boolean;
  /** Host switch for the "KHÁCH HÀNG VIP" board; even when on, it only appears once someone is on it. */
  showVipLeaderboard: boolean;
  defaultCapacityMl: number;
  autoRestockEnabled: boolean;
  unlimitedInventory: boolean;
  maxOrdersPerUser: number; // 0 = unlimited orders per viewer
  ordersPaused?: boolean;
  ordersPausedUpdatedAt?: number;
}

export interface PendingDanceItem {
  id: string;
  nickname: string;
  tier: GiftTier;
  style: DanceStyle;
  durationMs: number;
  thanksText: string;
  isManual?: boolean;
  createdAt: number;
}

export interface VipLeaderEntry {
  userId: string;
  nickname: string;
  avatarUrl?: string;
  totalCoins: number;
}

export interface DrinkBarLiveState {
  config: DrinkBarConfig;
  resetEpoch: number;
  activeDrink: ActiveDrink | null;
  secondaryDrink: ActiveDrink | null;
  activeSlots: [ActiveDrink | null, ActiveDrink | null];
  vipQueue: DrinkOrder[];
  normalQueue: DrinkOrder[];
  finishedShelf: FinishedDrink[];
  inventory: DrinkInventoryMap;
  todayDoneCount: number;
  sessionVipCount?: number;
  bartenderMood: BartenderMood;
  bartenderSpeech: BartenderSpeech | null;
  speedBoostUntil: number;
  waveUntil: number;
  tiredUntil?: number;
  rushAction?: RushBanterKind;
  heartGoalProgress?: number;
  turboUntil?: number;
  danceUntil: number;
  danceStartedAt: number;
  danceTier: GiftTier;
  danceStyle: DanceStyle;
  pendingDances?: PendingDanceItem[];
  vipLeaderboard?: VipLeaderEntry[];
  guestBubbles: GuestBubble[];
  unlockedToppingUserIds: string[];
  lastEventAt: number;
}

export type DrinkBarAdminActionName =
  | 'SET_LANGUAGE'
  | 'SET_BREW_DURATION'
  | 'SET_SFX_ENABLED'
  | 'SET_MUSIC_ENABLED'
  | 'SET_BGM_ENABLED'
  | 'SET_TTS_ENABLED'
  | 'SET_MASTER_VOLUME'
  | 'SET_MIC_MODE'
  | 'SET_SAFE_ZONE'
  | 'SET_VIP_LEADERBOARD'
  | 'COMPLETE_NOW'
  | 'ADD_TOPPING'
  | 'NEXT_CUSTOMER'
  | 'CLEAR_SHELF'
  | 'RESET_DEFAULT'
  | 'FORCE_IDLE_SLEEP'
  | 'TRIGGER_RUSH_FATIGUE'
  | 'TRIGGER_TURBO_BOOST'
  | 'TRIGGER_TIKTOK_DANCE'
  | 'SET_BREW_PROGRESS'
  | 'RESTOCK_RECIPE'
  | 'RESTOCK_ALL'
  | 'SET_DEFAULT_CAPACITY'
  | 'SET_AUTO_RESTOCK'
  | 'SET_UNLIMITED_INVENTORY'
  | 'SET_MAX_ORDERS_PER_USER'
  | 'SET_MAX_ORDERS_PER_USER'
  | 'SET_ORDERS_PAUSED'
  | 'SPEAK_CUSTOM_TEXT'
  | 'UNLOCK_USER_TOPPINGS';

export interface DrinkBarAdminActionPayload {
  language?: Language;
  brewDurationSec?: number;
  sfxEnabled?: boolean;
  sfxMusicEnabled?: boolean;
  bgmEnabled?: boolean;
  ttsEnabled?: boolean;
  masterVolume?: number;
  micMode?: boolean;
  showSafeZone?: boolean;
  showVipLeaderboard?: boolean;
  toppingId?: ToppingId;
  danceTier?: GiftTier;
  danceStyle?: DanceStyle;
  progress?: number;
  recipeId?: RecipeId;
  addMl?: number;
  defaultCapacityMl?: number;
  autoRestockEnabled?: boolean;
  unlimitedInventory?: boolean;
  maxOrdersPerUser?: number;
  ordersPaused?: boolean;
  ordersPausedUpdatedAt?: number;
  speechText?: string;
  showSpeechBubble?: boolean;
  userId?: string;
  unlocked?: boolean;
}

export type DrinkBarSyncMessage =
  | {
      type: 'LIVE_EVENT';
      eventId: string;
      event: NormalizedLiveEvent;
      timestamp: number;
    }
  | {
      type: 'ADMIN_ACTION';
      eventId: string;
      action: DrinkBarAdminActionName;
      payload?: DrinkBarAdminActionPayload;
      timestamp: number;
    }
  | {
      type: 'STATE_SNAPSHOT';
      senderId?: string;
      snapshot: DrinkBarLiveState;
      timestamp: number;
    }
  | {
      type: 'REQUEST_SNAPSHOT';
      timestamp: number;
    }
  | {
      type: 'RELAY_SFX';
      kind: SfxKind;
      tier?: GiftTier;
      danceStyle?: DanceStyle;
      pitchScale?: number;
      timestamp: number;
    }
  | {
      type: 'RELAY_TTS';
      action: 'SPEAK' | 'CANCEL' | 'DONE';
      utteranceId?: number;
      text?: string;
      fallbackTexts?: readonly string[];
      language?: Language;
      volume?: number;
      rate?: number;
      pitch?: number;
      timestamp: number;
    };
