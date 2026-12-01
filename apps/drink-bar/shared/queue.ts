import { DANCE_CATALOG_MAP, getDanceRoutineMs, resolveDanceStyleForGift } from './danceCatalog';
import {
  formatHousePickLine,
  HOUSE_PICK_BUBBLE,
  isQuickRandomOrderMessage,
  QUICK_RANDOM_ORDER_RULES,
} from './quickOrder';
import { canRecipeTakeFlavorShot, formatFlavorMixName } from './flavors';
import {
  DEFAULT_DRINK_BAR_CONFIG,
  GAMEPLAY_LIMITS,
  DEFAULT_MISHAP_RATE,
  FLAN_FETCH,
  IDLE_AUTO_ORDER_RULES,
  LIKE_CYCLE_MAX,
  LIKE_MILESTONES,
  MISHAP_KINDS,
  MISHAP_SFX,
  MISHAP_TEST_ORDERS,
  type LikeMilestoneSpec,
} from './config';
import { pickBonusTopping, rollMishapForOrder } from './mishaps';
import {
  formatDrinkOrderLabel,
  formatToppingFollowAddHint,
  formatBrewingActiveReminderSpeech,
  formatFatigueSpeechBubble,
  formatHeartRechargeSpeechBubble,
  formatOrderModifierUpdatedSpeech,
  formatOrderSpeechBubble,
  formatOrderWaitingReminderSpeech,
  formatOverLimitSpeechBubble,
  formatRecruitmentSpeechBubble,
  formatShortThanks,
  formatTurboActivatedSpeechBubble,
  getMessages,
} from './i18n';
import {
  createInitialInventory,
  deductDrinkStock,
  isRecipeAvailable,
  pickAvailableRecipeId,
  refundDrinkStock,
  restockAllRecipes,
  restockSingleRecipe,
  resupplyLowestOnGift,
  tickInventoryAutoRestock,
  updateInventoryMaxCapacity,
} from './inventory';
import {
  getRecipeLabel,
  isColdOnlyRecipe,
  isHotDrinkOrder,
  normalizeChatText,
  parseDrinkChat,
  pickRandomRecipeId,
  RECIPE_MAP,
} from './recipes';
import {
  TOPPING_LIST,
  resolveFreePearlChoice,
  GLOW_LAYER_TOPPINGS,
  mergeUniqueToppings,
  pickNextMissingTopping,
  resolveGiftTier,
  resolveSecretComboName,
  SIGNATURE_TOPPINGS,
} from './toppings';
import type {
  ActiveDrink,
  BartenderMood,
  DanceStyle,
  DrinkBarConfig,
  DrinkBarLiveState,
  DrinkOrder,
  FinishedDrink,
  GiftTier,
  DrinkMishap,
  FlavorShotId,
  GuestBubble,
  IceLevel,
  Language,
  MishapKind,
  PendingDanceItem,
  RecipeId,
  RushBanterKind,
  SfxKind,
  SugarLevel,
  ToppingId,
  ViewerProfile,
  VipLeaderEntry,
} from './types';

const TIER_RANK: Record<GiftTier, number> = {
  SMALL: 1,
  MEDIUM: 2,
  LARGE: 3,
  SUPER: 4,
};

const TIER_TO_DANCE_STYLE: Record<GiftTier, DanceStyle> = {
  SMALL: 'heart_sway',
  MEDIUM: 'hay_hay',
  LARGE: 'lang_la',
  SUPER: 'super_spin',
};

/** Default dance per tier (Admin tier tests); gifts pick their dance by gift name (danceCatalog.ts). */

export function resolveDanceStyleForTier(tier: GiftTier): DanceStyle {
  return TIER_TO_DANCE_STYLE[tier];
}

export function resolveTierForDanceStyle(style: DanceStyle): GiftTier {
  return DANCE_CATALOG_MAP[style].manualTier;
}

export interface QueueTtsHint {
  kind:
    | 'donate'
    | 'order'
    | 'start_brew'
    | 'ready'
    | 'like'
    | 'switch'
    | 'fatigue'
    | 'turbo'
    | 'over_limit'
    | 'recruitment'
    | 'leaderboard_top1_changed'
    | 'follow_hint'
    | 'brewing_active'
    | 'mishap';
  orderId?: string;
  mishapKind?: MishapKind;
  nickname: string;
  recipeId?: RecipeId;
  recipeIds?: RecipeId[];
  danceStyle?: DanceStyle;
  tier?: GiftTier;
  isManual?: boolean;
  switchCount?: number;
  totalUserCups?: number;
  isFinalBatchCup?: boolean;
  batchCupsCount?: number;
  maxAllowed?: number;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  rushAction?: RushBanterKind;
  secretComboName?: string;
  toppings?: ToppingId[];
  /** Quick random order: the bar picked the drink (special TTS line). */
  isHousePick?: boolean;
  /** Toppings a locked (no Follow/Share) viewer asked for and did not get; the barista names them. */
  lockedToppings?: ToppingId[];
}

export interface PendingDancePlan {
  tier: GiftTier;
  style: DanceStyle;
  durationMs: number;
  thanksText: string;
}

export interface QueueStepSideEffects {
  sfxToPlay?: SfxKind;
  burstKind?: 'topping' | 'complete' | 'signature' | 'like';
  pendingDance?: PendingDancePlan;
  prewarmDonate?: {
    nickname: string;
    danceStyle: DanceStyle;
    isManual?: boolean;
  };
  ttsHint?: QueueTtsHint;
}

export interface QueueTransitionResult {
  state: DrinkBarLiveState;
  effects: QueueStepSideEffects;
}

let orderSequence = 100;

function createOrderId(prefix: string): string {
  orderSequence += 1;
  return `${prefix}_${Date.now()}_${orderSequence}`;
}

export function normalizeUserId(user: ViewerProfile): string {
  const cleanId = user.id.trim().toLowerCase();
  if (cleanId) return cleanId;
  return `guest_${user.nickname.trim().toLowerCase().replace(/\s+/g, '_')}`;
}

// Queue already orders guests cleanly; keep steady configured pacing so animations and TTS stay 1:1 synchronized
export function computeCrowdSpeedMultiplier(_waitingCount: number): number {
  return 1;
}

export function computeCrowdShowcaseMs(_waitingCount: number, isTurboActive = false): number {
  return isTurboActive
    ? GAMEPLAY_LIMITS.TURBO_SHOWCASE_DURATION_MS
    : GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS;
}

/** A dance lasts one full routine of its style, so the barista always finishes the moves before stopping. */
export function getDanceDurationMs(style: DanceStyle): number {
  return getDanceRoutineMs(style);
}

function toActiveDrink(order: DrinkOrder, now: number, mishap: DrinkMishap | null = null): ActiveDrink {
  return {
    ...order,
    progress: 0,
    phase: 'BREWING',
    showcaseRemainingMs: 0,
    lastUpdatedAt: now,
    ...(mishap ? { mishap } : {}),
  };
}

/**
 * Name shown / spoken for a cup: a flavour mix names the drink ("Matcha Dâu"), since it changes the drink itself;
 * otherwise a secret topping combo ("Trà Sữa Full Topping").
 */
function resolveOrderSpecialName(
  recipeId: RecipeId,
  toppings: readonly ToppingId[],
  flavorShot: FlavorShotId | undefined,
  language: Language
): string | undefined {
  if (flavorShot) return formatFlavorMixName(recipeId, flavorShot, language);
  return resolveSecretComboName(recipeId, toppings, language) ?? undefined;
}

function toFinishedDrink(drink: ActiveDrink, now: number): FinishedDrink {
  return {
    ...(drink.mishap?.startedAt !== undefined ? { mishapKind: drink.mishap.kind } : {}),
    isGlowUpgraded: drink.isGlowUpgraded,
    orderId: drink.orderId,
    ...(drink.isHousePick ? { isHousePick: true } : {}),
    user: drink.user,
    recipeId: drink.recipeId,
    toppings: [...drink.toppings],
    secretComboName: drink.secretComboName,
    ...(drink.flavorShot ? { flavorShot: drink.flavorShot } : {}),
    ...(drink.noBuiltInPearls ? { noBuiltInPearls: true } : {}),
    isVip: drink.isVip,
    isSignature: drink.isSignature,
    completedAt: now,
  };
}

export function isUserAlreadyInQueue(state: DrinkBarLiveState, userId: string): boolean {
  const inVip = state.vipQueue.some((item) => normalizeUserId(item.user) === userId);
  if (inVip) return true;
  return state.normalQueue.some((item) => normalizeUserId(item.user) === userId);
}

export function isUserActiveNow(state: DrinkBarLiveState, userId: string): boolean {
  return Boolean(
    state.activeDrink && normalizeUserId(state.activeDrink.user) === userId
  );
}

export function countUserActiveAndQueuedOrders(state: DrinkBarLiveState, userId: string): number {
  let count = isUserActiveNow(state, userId) ? 1 : 0;
  for (const item of state.vipQueue) {
    if (normalizeUserId(item.user) === userId) count += 1;
  }
  for (const item of state.normalQueue) {
    if (normalizeUserId(item.user) === userId) count += 1;
  }
  return count;
}

/**
 * Counts how many orders currently waiting in queue (vip + normal) belong to other viewers.
 */
export function countOtherUsersQueuedOrders(state: DrinkBarLiveState, userId: string): number {
  let count = 0;
  for (const item of state.vipQueue) {
    if (normalizeUserId(item.user) !== userId) count += 1;
  }
  for (const item of state.normalQueue) {
    if (normalizeUserId(item.user) !== userId) count += 1;
  }
  return count;
}

function upsertGuestBubble(
  existing: readonly GuestBubble[],
  user: ViewerProfile,
  rawText: string,
  now: number
): GuestBubble[] {
  const clean = rawText.trim();
  if (!clean) return [...existing];

  const clipped =
    clean.length > GAMEPLAY_LIMITS.GUEST_BUBBLE_MAX_CHARS
      ? `${clean.slice(0, GAMEPLAY_LIMITS.GUEST_BUBBLE_MAX_CHARS - 1).trim()}…`
      : clean;

  const userId = normalizeUserId(user);
  const alive = existing.filter((b) => b.expiresAt > now && b.userId !== userId);
  const usedSlots = new Set(alive.map((b) => b.slotIndex));

  let slotIndex = 0;
  for (let i = 0; i < GAMEPLAY_LIMITS.MAX_GUEST_SLOTS; i += 1) {
    if (!usedSlots.has(i)) {
      slotIndex = i;
      break;
    }
  }

  const nextBubble: GuestBubble = {
    id: createOrderId('bubble'),
    userId,
    nickname: user.nickname,
    text: clipped,
    slotIndex,
    expiresAt: now + GAMEPLAY_LIMITS.GUEST_BUBBLE_TTL_MS,
  };

  return [...alive.slice(-(GAMEPLAY_LIMITS.MAX_GUEST_SLOTS - 1)), nextBubble];
}

function popNextOrderFromQueues(
  vipQueue: readonly DrinkOrder[],
  normalQueue: readonly DrinkOrder[]
): {
  order: DrinkOrder | null;
  vipQueue: DrinkOrder[];
  normalQueue: DrinkOrder[];
} {
  if (vipQueue.length > 0) {
    const [nextVip, ...restVip] = vipQueue;
    return {
      order: nextVip,
      vipQueue: restVip,
      normalQueue: [...normalQueue],
    };
  }
  if (normalQueue.length > 0) {
    const [nextNormal, ...restNormal] = normalQueue;
    return {
      order: nextNormal,
      vipQueue: [...vipQueue],
      normalQueue: restNormal,
    };
  }
  return {
    order: null,
    vipQueue: [...vipQueue],
    normalQueue: [...normalQueue],
  };
}

export function promoteNextFromQueue(
  state: DrinkBarLiveState,
  now: number
): DrinkBarLiveState {
  let nextActive = state.activeDrink;
  let nextVip = state.vipQueue;
  let nextNormal = state.normalQueue;
  let nextOrdersSinceMishap = state.ordersSinceMishap;

  // Single primary barista station (NV1): promote only into activeDrink; keep secondaryDrink null
  if (nextActive === null && (nextVip.length > 0 || nextNormal.length > 0)) {
    const popped = popNextOrderFromQueues(nextVip, nextNormal);
    if (popped.order) {
      // Funny mishap roll: rate (doubled in an order storm), cooldown, then only variants this order allows
      const sinceMishap = state.ordersSinceMishap ?? Number.MAX_SAFE_INTEGER;
      const mishap = rollMishapForOrder(
        popped.order,
        state.config.mishapRatePercent ?? DEFAULT_MISHAP_RATE,
        popped.vipQueue.length + popped.normalQueue.length,
        sinceMishap
      );
      nextOrdersSinceMishap = mishap ? 0 : Math.min(sinceMishap + 1, Number.MAX_SAFE_INTEGER);
      nextActive = toActiveDrink(popped.order, now, mishap);
      nextVip = popped.vipQueue;
      nextNormal = popped.normalQueue;
    }
  }

  const isDancing = now < state.danceUntil;
  const isTired = now < (state.tiredUntil ?? 0);
  const hasAnyActive = nextActive !== null;
  let nextMood = state.bartenderMood;
  if (isDancing) {
    nextMood = 'TIKTOK_DANCE';
  } else if (isTired) {
    nextMood = 'TIRED';
  } else if (hasAnyActive) {
    nextMood = 'BREWING';
  } else {
    nextMood = 'IDLE';
  }

  if (
    nextActive === state.activeDrink &&
    nextVip === state.vipQueue &&
    nextNormal === state.normalQueue &&
    nextMood === state.bartenderMood &&
    state.secondaryDrink === null &&
    state.activeSlots[0] === nextActive &&
    state.activeSlots[1] === null
  ) {
    return state;
  }

  return {
    ...state,
    activeDrink: nextActive,
    secondaryDrink: null,
    activeSlots: [nextActive, null],
    vipQueue: nextVip,
    normalQueue: nextNormal,
    bartenderMood: nextMood,
    ordersSinceMishap: nextOrdersSinceMishap,
  };
}

export function createInitialDrinkBarState(now = Date.now()): DrinkBarLiveState {
  return {
    ...createEmptyResetDrinkBarState(DEFAULT_DRINK_BAR_CONFIG, now),
    resetEpoch: 0,
  };
}

function hasPendingOrBrewingOrders(state: DrinkBarLiveState): boolean {
  return Boolean(
    (state.activeDrink && state.activeDrink.phase === 'BREWING') ||
      state.vipQueue.length > 0 ||
      state.normalQueue.length > 0
  );
}

export function shouldAcceptExternalSnapshot(
  curr: DrinkBarLiveState | null,
  incoming: DrinkBarLiveState
): boolean {
  if (!curr) {
    return true;
  }
  const currEpoch = curr.resetEpoch ?? 0;
  const snapEpoch = incoming.resetEpoch ?? 0;
  if (snapEpoch < currEpoch) {
    return false;
  }
  if (snapEpoch > currEpoch) {
    return true;
  }
  if (incoming.todayDoneCount < curr.todayDoneCount) {
    return false;
  }
  if (
    incoming.todayDoneCount === curr.todayDoneCount &&
    hasPendingOrBrewingOrders(curr) &&
    !hasPendingOrBrewingOrders(incoming)
  ) {
    return false;
  }
  if (
    incoming.todayDoneCount === curr.todayDoneCount &&
    curr.activeDrink &&
    incoming.activeDrink &&
    curr.activeDrink.orderId === incoming.activeDrink.orderId &&
    curr.activeDrink.phase === incoming.activeDrink.phase &&
    incoming.activeDrink.progress < curr.activeDrink.progress
  ) {
    return false;
  }
  return true;
}

export function updateVipLeaderboard(
  currentLeaderboard: readonly VipLeaderEntry[] | undefined,
  userId: string,
  nickname: string,
  avatarUrl: string | undefined,
  addCoins: number
): VipLeaderEntry[] {
  const existing = currentLeaderboard ?? [];
  const foundIndex = existing.findIndex((e) => e.userId === userId);
  let updatedList: VipLeaderEntry[];

  if (foundIndex >= 0) {
    const prev = existing[foundIndex];
    const updated: VipLeaderEntry = {
      ...prev,
      nickname: nickname || prev.nickname,
      avatarUrl: avatarUrl ?? prev.avatarUrl,
      totalCoins: prev.totalCoins + addCoins,
    };
    updatedList = [...existing.slice(0, foundIndex), updated, ...existing.slice(foundIndex + 1)];
  } else {
    updatedList = [
      ...existing,
      {
        userId,
        nickname,
        avatarUrl,
        totalCoins: addCoins,
      },
    ];
  }

  // Sort descending by totalCoins; if tied, keep order
  updatedList.sort((a, b) => b.totalCoins - a.totalCoins);
  return updatedList.slice(0, 10);
}

export function createEmptyResetDrinkBarState(
  currentConfig: DrinkBarConfig,
  now = Date.now()
): DrinkBarLiveState {
  clearOrderSpamTracker();
  return {
    config: { ...currentConfig },
    resetEpoch: now,
    activeDrink: null,
    secondaryDrink: null,
    activeSlots: [null, null],
    vipQueue: [],
    normalQueue: [],
    finishedShelf: [],
    inventory: createInitialInventory(currentConfig.defaultCapacityMl),
    todayDoneCount: 0,
    sessionVipCount: 0,
    bartenderMood: 'IDLE',
    bartenderSpeech: null,
    speedBoostUntil: 0,
    waveUntil: 0,
    tiredUntil: 0,
    heartGoalProgress: 0,
    turboUntil: 0,
    danceUntil: 0,
    danceStartedAt: 0,
    danceTier: 'SMALL',
    danceStyle: 'heart_sway',
    pendingDances: [],
    vipLeaderboard: [],
    guestBubbles: [],
    unlockedToppingUserIds: [],
    lastEventAt: now,
  };
}

export function unlockUserToppingsInState(
  state: DrinkBarLiveState,
  userId: string,
  unlocked = true
): DrinkBarLiveState {
  const cleanUserId = userId.trim().toLowerCase();
  if (!cleanUserId) return state;

  const current = state.unlockedToppingUserIds ?? [];
  const isAlreadyUnlocked = current.includes(cleanUserId);

  if (unlocked) {
    if (isAlreadyUnlocked) return state;
    let nextList = [...current, cleanUserId];
    if (nextList.length > GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED) {
      nextList = nextList.slice(nextList.length - GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
    }
    return {
      ...state,
      unlockedToppingUserIds: nextList,
    };
  }

  if (!isAlreadyUnlocked) return state;
  return {
    ...state,
    unlockedToppingUserIds: current.filter((id) => id !== cleanUserId),
  };
}

interface UserChatSpamRecord {
  lastOrderAt: number;
  lastRejectAt: number;
  lastSwitchAt: number;
  lastModifierAt: number;
  lastReminderAt: number;
  lastFollowHintAt: number;
  lastBanterAt: number;
  lastTexts: string[];
  lastTextAt: number;
  switchCount: number;
  totalOrdersPlaced: number;
  violationsInWindow: number;
  lastViolationAt: number;
  mutedUntil: number;
}

const USER_SPAM_TRACKER_LIMIT = 1500;
const userChatSpamMap = new Map<string, UserChatSpamRecord>();
let lastInactivePruneAt = 0;
let rushStartedAt = 0;
let lastFatigueAt = 0;
let lastRecruitmentBanterAt = 0;
let lastOrdersPausedNoticeAt = 0;
let recruitmentOpenUntil = 0;
let recruitmentRepliesInWindow = 0;

function clearOrderSpamTracker(): void {
  userChatSpamMap.clear();
  lastInactivePruneAt = 0;
  rushStartedAt = 0;
  lastFatigueAt = 0;
  lastRecruitmentBanterAt = 0;
  lastOrdersPausedNoticeAt = 0;
  recruitmentOpenUntil = 0;
  recruitmentRepliesInWindow = 0;
}

const RUSH_BANTER_KINDS: readonly RushBanterKind[] = ['RECRUIT', 'RAISE_PAY', 'SELF_CHEER'];
let lastRushBanterIdx = -1;

function pickNextRushBanterKind(): RushBanterKind {
  let idx = Math.floor(Math.random() * RUSH_BANTER_KINDS.length);
  if (idx === lastRushBanterIdx) {
    idx = (idx + 1 + Math.floor(Math.random() * (RUSH_BANTER_KINDS.length - 1))) % RUSH_BANTER_KINDS.length;
  }
  lastRushBanterIdx = idx;
  return RUSH_BANTER_KINDS[idx];
}

function openRecruitmentWindow(now: number): void {
  lastFatigueAt = now;
  recruitmentOpenUntil = now + GAMEPLAY_LIMITS.RECRUITMENT_WINDOW_MS;
  recruitmentRepliesInWindow = 0;
}

export function markUsersActiveInState(
  state: DrinkBarLiveState,
  userIds: readonly string[],
  now: number
): DrinkBarLiveState {
  if (userIds.length === 0 || state.normalQueue.length === 0) {
    return state;
  }
  const activeSet = new Set(
    userIds.map((id) => id.trim().toLowerCase()).filter(Boolean)
  );
  if (activeSet.size === 0) {
    return state;
  }

  let didChange = false;
  const nextNormalQueue = state.normalQueue.map((order) => {
    if (!activeSet.has(normalizeUserId(order.user))) {
      return order;
    }
    didChange = true;
    return {
      ...order,
      lastActiveAt: now,
    };
  });

  if (!didChange) {
    return state;
  }
  return {
    ...state,
    normalQueue: nextNormalQueue,
  };
}

function pruneInactiveQueueOrders(
  state: DrinkBarLiveState,
  now: number
): DrinkBarLiveState {
  const totalWaiting = state.vipQueue.length + state.normalQueue.length;
  if (
    totalWaiting < GAMEPLAY_LIMITS.INACTIVE_PRUNE_MIN_QUEUE ||
    state.normalQueue.length === 0
  ) {
    return state;
  }
  if (now - lastInactivePruneAt < GAMEPLAY_LIMITS.INACTIVE_PRUNE_INTERVAL_MS) {
    return state;
  }
  lastInactivePruneAt = now;

  let workingInventory = state.inventory;
  const keptOrders: DrinkOrder[] = [];
  let removedCount = 0;
  const isUnlimited = state.config.unlimitedInventory;

  for (const order of state.normalQueue) {
    const lastSeen = order.lastActiveAt ?? order.createdAt;
    if (now - lastSeen >= GAMEPLAY_LIMITS.INACTIVE_ORDER_TTL_MS) {
      removedCount += 1;
      if (!isUnlimited) {
        workingInventory = refundDrinkStock(workingInventory, order.recipeId);
      }
      continue;
    }
    keptOrders.push(order);
  }

  if (removedCount === 0) {
    return state;
  }

  return {
    ...state,
    normalQueue: keptOrders,
    inventory: workingInventory,
  };
}

function getOrCreateSpamRecord(userId: string): UserChatSpamRecord {
  const existing = userChatSpamMap.get(userId);
  if (existing) {
    // Refresh LRU order in Map
    userChatSpamMap.delete(userId);
    userChatSpamMap.set(userId, existing);
    return existing;
  }
  if (userChatSpamMap.size >= USER_SPAM_TRACKER_LIMIT) {
    const oldestKey = userChatSpamMap.keys().next().value;
    if (oldestKey !== undefined) {
      userChatSpamMap.delete(oldestKey);
    }
  }
  const created: UserChatSpamRecord = {
    lastOrderAt: 0,
    lastRejectAt: 0,
    lastSwitchAt: 0,
    lastModifierAt: 0,
    lastReminderAt: 0,
    lastFollowHintAt: 0,
    lastBanterAt: 0,
    lastTexts: [],
    lastTextAt: 0,
    switchCount: 0,
    totalOrdersPlaced: 0,
    violationsInWindow: 0,
    lastViolationAt: 0,
    mutedUntil: 0,
  };
  userChatSpamMap.set(userId, created);
  return created;
}

function registerSpamViolation(record: UserChatSpamRecord, now: number): boolean {
  if (now - record.lastViolationAt > 15000) {
    record.violationsInWindow = 0;
  }
  record.lastViolationAt = now;
  record.violationsInWindow = (record.violationsInWindow ?? 0) + 1;
  if (record.violationsInWindow >= GAMEPLAY_LIMITS.USER_SPAM_VIOLATION_THRESHOLD) {
    record.mutedUntil = now + GAMEPLAY_LIMITS.USER_SPAM_SOFT_MUTE_MS;
    record.violationsInWindow = 0;
    return true;
  }
  return false;
}

export function getUserBatchCupsCount(user: ViewerProfile): number {
  const userKey = normalizeUserId(user);
  return Math.max(1, userChatSpamMap.get(userKey)?.totalOrdersPlaced ?? 1);
}

function resolveUpdatedOrderPreferences(
  targetOrder: DrinkOrder,
  parsed: ReturnType<typeof parseDrinkChat>,
  isUserUnlocked: boolean
): {
  recipeId: RecipeId;
  sugarLevel: SugarLevel;
  iceLevel: IceLevel;
  isHot: boolean;
  isSeparateIce: boolean;
  isExtraBold: boolean;
  isExtraCreamy: boolean;
  toppings: ToppingId[];
  flavorShot: FlavorShotId | undefined;
  noBuiltInPearls: boolean;
  requestedLockedTopping: boolean;
  lockedToppings: ToppingId[];
  addedToppings: ToppingId[];
  isRecipeChanged: boolean;
  hasAnyChange: boolean;
} {
  const recipeId = parsed.recipeId ?? targetOrder.recipeId;
  const isRecipeChanged = recipeId !== targetOrder.recipeId;
  const hasExplicitRecipe = Boolean(parsed.recipeId);

  const sugarLevel = parsed.sugarLevel ?? targetOrder.sugarLevel;
  let iceLevel: IceLevel = targetOrder.iceLevel;
  let isHot = Boolean(targetOrder.isHot);
  let isSeparateIce = Boolean(targetOrder.isSeparateIce);

  if (parsed.isHot) {
    if (isColdOnlyRecipe(recipeId)) {
      isHot = false;
      isSeparateIce = false;
      iceLevel = 'NORMAL';
    } else {
      isHot = true;
      isSeparateIce = false;
      iceLevel = 'NONE';
    }
  } else if (parsed.isSeparateIce) {
    isHot = false;
    isSeparateIce = true;
    iceLevel = 'NONE';
  } else if (parsed.iceLevel) {
    isHot = false;
    isSeparateIce = false;
    iceLevel = parsed.iceLevel;
  } else if (hasExplicitRecipe) {
    const wasTempBasedNoIce = Boolean(targetOrder.isHot || targetOrder.isSeparateIce);
    isHot = false;
    isSeparateIce = false;
    if (wasTempBasedNoIce) {
      iceLevel = 'NORMAL';
    }
  }

  const isExtraBold = isRecipeChanged
    ? Boolean(parsed.isExtraBold)
    : Boolean(parsed.isExtraBold || targetOrder.isExtraBold);
  const isExtraCreamy = isRecipeChanged
    ? Boolean(parsed.isExtraCreamy)
    : Boolean(parsed.isExtraCreamy || targetOrder.isExtraCreamy);

  const requestedToppings = parsed.toppings ?? [];
  // Locked viewers still get their pearl choice on a drink that comes with pearls (a swap, not an extra topping)
  const grantedToppings = isUserUnlocked
    ? requestedToppings
    : resolveFreePearlChoice(Boolean(RECIPE_MAP[recipeId]?.hasBoba), requestedToppings);
  const lockedToppings = requestedToppings.filter((id) => !grantedToppings.includes(id));
  const requestedLockedTopping = lockedToppings.length > 0;
  let toppings: ToppingId[] = [...targetOrder.toppings];
  if (grantedToppings.length > 0) {
    toppings = isRecipeChanged
      ? grantedToppings.slice(0, GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP)
      : mergeUniqueToppings(targetOrder.toppings, grantedToppings).slice(
          0,
          GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP
        );
  }

  const toppingsChanged =
    toppings.length !== targetOrder.toppings.length ||
    toppings.some((topping, idx) => topping !== targetOrder.toppings[idx]);

  // A new drink drops the old flavour unless this chat names one; flavours only fit milky bases
  const requestedFlavor = parsed.flavorShot ?? (isRecipeChanged ? undefined : targetOrder.flavorShot);
  const flavorShot = requestedFlavor && canRecipeTakeFlavorShot(recipeId) ? requestedFlavor : undefined;
  const noBuiltInPearls = Boolean(parsed.noBuiltInPearls || (!isRecipeChanged && targetOrder.noBuiltInPearls));

  const hasAnyChange =
    isRecipeChanged ||
    toppingsChanged ||
    sugarLevel !== targetOrder.sugarLevel ||
    iceLevel !== targetOrder.iceLevel ||
    isHot !== Boolean(targetOrder.isHot) ||
    isSeparateIce !== Boolean(targetOrder.isSeparateIce) ||
    isExtraBold !== Boolean(targetOrder.isExtraBold) ||
    isExtraCreamy !== Boolean(targetOrder.isExtraCreamy) ||
    flavorShot !== targetOrder.flavorShot ||
    noBuiltInPearls !== Boolean(targetOrder.noBuiltInPearls);

  return {
    recipeId,
    sugarLevel,
    iceLevel,
    isHot,
    isSeparateIce,
    isExtraBold,
    isExtraCreamy,
    toppings,
    flavorShot,
    noBuiltInPearls,
    requestedLockedTopping,
    lockedToppings,
    addedToppings: toppings.filter((id) => !targetOrder.toppings.includes(id)),
    isRecipeChanged,
    hasAnyChange,
  };
}

function pickRandomEntry<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** The bar's treat on its own pick: one random topping, QUICK_RANDOM_ORDER_RULES.TOPPING_TREAT_CHANCE of the time. */
function pickHousePickTreat(): ToppingId[] {
  if (Math.random() >= QUICK_RANDOM_ORDER_RULES.TOPPING_TREAT_CHANCE) return [];
  return [pickRandomEntry(TOPPING_LIST).id];
}

export function applyChatToState(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  text: string,
  now: number
): QueueTransitionResult {
  const cleanText = text.trim();
  if (!cleanText) {
    return { state, effects: {} };
  }

  const userId = normalizeUserId(user);
  const normalizedChatText = normalizeChatText(cleanText);
  const spamRecord = getOrCreateSpamRecord(userId);
  // "me" / "em" / "tui" / "random" alone: the bar picks a random drink (same anti-spam and quota path as any order)
  const isQuickRandomOrder = isQuickRandomOrderMessage(cleanText);
  const rawParsed = parseDrinkChat(cleanText);
  const parsed = isQuickRandomOrder ? { ...rawParsed, items: [], toppings: [], isOrderIntent: true } : rawParsed;

  // Soft-mute check: If user spam-flooded too many times, silently drop interactions for USER_SPAM_SOFT_MUTE_MS
  if (spamRecord.mutedUntil > now) {
    return { state: markUsersActiveInState(state, [userId], now), effects: {} };
  }

  // Check if there are other viewers currently waiting in queue (ít người / không có hàng chờ)
  const otherQueuedCount = countOtherUsersQueuedOrders(state, userId);
  const isQueueFreeForUser = otherQueuedCount === 0;

  // Multi-window Duplicate Chat check (tracks last 3 normalized chat tokens):
  // When no other viewers are waiting in queue, allow repeated drink orders after a brief 1.2s gap;
  // otherwise enforce full DUPLICATE_CHAT_COOLDOWN_MS (10s)
  const duplicateCooldownMs =
    isQueueFreeForUser && parsed.isOrderIntent
      ? 1200
      : GAMEPLAY_LIMITS.DUPLICATE_CHAT_COOLDOWN_MS;

  const isDuplicateSpam =
    spamRecord.lastTexts.includes(normalizedChatText) &&
    now - spamRecord.lastTextAt < duplicateCooldownMs;

  if (isDuplicateSpam) {
    registerSpamViolation(spamRecord, now);
    return { state: markUsersActiveInState(state, [userId], now), effects: {} };
  }
  spamRecord.lastTexts = [normalizedChatText, ...spamRecord.lastTexts.filter((t) => t !== normalizedChatText)].slice(0, 3);
  spamRecord.lastTextAt = now;

  let nextState: DrinkBarLiveState = markUsersActiveInState(
    {
      ...state,
      guestBubbles: upsertGuestBubble(state.guestBubbles, user, cleanText, now),
      lastEventAt: now,
    },
    [userId],
    now
  );

  if (parsed.isRecruitmentChat) {
    const isWindowOpen =
      now <= recruitmentOpenUntil &&
      recruitmentRepliesInWindow < GAMEPLAY_LIMITS.RECRUITMENT_MAX_REPLIES_PER_WINDOW;
    if (!isWindowOpen) {
      return { state: nextState, effects: {} };
    }
    const canReplyUser =
      spamRecord.lastBanterAt === 0 ||
      now - spamRecord.lastBanterAt >= GAMEPLAY_LIMITS.RECRUITMENT_BANTER_USER_COOLDOWN_MS;
    const canReplyGlobal =
      lastRecruitmentBanterAt === 0 ||
      now - lastRecruitmentBanterAt >= GAMEPLAY_LIMITS.RECRUITMENT_BANTER_GLOBAL_COOLDOWN_MS;
    if (!canReplyUser || !canReplyGlobal) {
      return { state: nextState, effects: {} };
    }
    spamRecord.lastBanterAt = now;
    lastRecruitmentBanterAt = now;
    recruitmentRepliesInWindow += 1;
    return {
      state: {
        ...nextState,
        bartenderSpeech: {
          text: formatRecruitmentSpeechBubble(nextState.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        waveUntil: Math.max(nextState.waveUntil, now + GAMEPLAY_LIMITS.WAVE_DURATION_MS),
      },
      effects: {
        sfxToPlay: 'chime',
        ttsHint: {
          kind: 'recruitment',
          nickname: user.nickname,
        },
      },
    };
  }

  const isAlreadyQueued = isUserAlreadyInQueue(nextState, userId);
  const userOrderCount = countUserActiveAndQueuedOrders(nextState, userId);
  const maxPerUser = nextState.config.maxOrdersPerUser ?? 1;

  // The host's per-viewer cap applies even when nobody else is waiting yet: a viewer spamming the
  // drink name into an empty shop would otherwise stack up cups that everyone arriving later must wait out.
  // They can order again as soon as their current cup(s) are done. 0 = unlimited (host's choice).
  const effectiveLimit: number = maxPerUser > 0 ? maxPerUser : GAMEPLAY_LIMITS.MAX_QUEUE_TOTAL;
  const remainingUserQuota = Math.max(0, effectiveLimit - userOrderCount);
  const totalQueued = nextState.vipQueue.length + nextState.normalQueue.length;
  const remainingStageSpace = Math.max(0, GAMEPLAY_LIMITS.MAX_QUEUE_TOTAL - totalQueued);
  const maxAllowedThisTurn = Math.min(
    GAMEPLAY_LIMITS.MAX_CUPS_PER_COMMENT,
    remainingUserQuota,
    remainingStageSpace
  );

  const isVirtualIdleGuest = userId.startsWith(IDLE_AUTO_ORDER_RULES.USER_ID_PREFIX);
  const isUserUnlocked =
    isVirtualIdleGuest || (nextState.unlockedToppingUserIds ?? []).includes(userId);

  const isPureModifierUpdate =
    isAlreadyQueued &&
    !parsed.recipeId &&
    Boolean(
      parsed.sugarLevel ||
        parsed.iceLevel ||
        parsed.isHot ||
        parsed.isSeparateIce ||
        parsed.isExtraBold ||
        parsed.isExtraCreamy ||
        parsed.toppings.length > 0 ||
        parsed.flavorShot ||
        parsed.noBuiltInPearls
    );

  // Order cooldown: 1.2s when queue is free to allow continuous ordering, 5s when other people are queued
  const orderCooldownMs = isQueueFreeForUser
    ? 1200
    : GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;

  const isOrderOnCooldown =
    spamRecord.lastOrderAt > 0 &&
    now - spamRecord.lastOrderAt < orderCooldownMs;

  const isUnlimited = nextState.config.unlimitedInventory;

  if (nextState.config.ordersPaused && !isPureModifierUpdate && parsed.isOrderIntent) {
    const canShowClosedNotice =
      lastOrdersPausedNoticeAt === 0 ||
      now - lastOrdersPausedNoticeAt >= GAMEPLAY_LIMITS.ORDERS_PAUSED_NOTICE_COOLDOWN_MS;
    if (!canShowClosedNotice) {
      return { state: nextState, effects: {} };
    }
    lastOrdersPausedNoticeAt = now;
    const msg = getMessages(nextState.config.language);
    return {
      state: {
        ...nextState,
        bartenderSpeech: {
          text: msg.ordersPausedSpeech,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
      },
      effects: {
        sfxToPlay: 'chime',
      },
    };
  }

  if (!isPureModifierUpdate && parsed.isOrderIntent) {
    const requestedSpecs =
      parsed.items.length > 0
        ? parsed.items.flatMap((item) =>
            Array.from({ length: item.quantity }, () => ({
              recipeId: item.recipeId,
              sugarLevel: item.sugarLevel ?? 'NORMAL',
              iceLevel: item.iceLevel ?? 'NORMAL',
              isHot: Boolean(item.isHot),
              isSeparateIce: Boolean(item.isSeparateIce),
              isExtraBold: Boolean(item.isExtraBold),
              isExtraCreamy: Boolean(item.isExtraCreamy),
              hasChatSizeRequest: Boolean(item.hasChatSizeRequest),
              hasChatToppingRequest: Boolean(item.hasChatToppingRequest),
              toppings: [...item.toppings],
              flavorShot: item.flavorShot,
              noBuiltInPearls: Boolean(item.noBuiltInPearls),
              isHousePick: false,
            }))
          )
        : [
            {
              recipeId: isUnlimited
                ? pickRandomRecipeId()
                : pickAvailableRecipeId(nextState.inventory),
              sugarLevel: parsed.sugarLevel ?? 'NORMAL',
              iceLevel: isQuickRandomOrder ? pickRandomEntry(QUICK_RANDOM_ORDER_RULES.ICE_LEVELS) : parsed.iceLevel ?? 'NORMAL',
              isHot: parsed.isHot ?? false,
              isSeparateIce: parsed.isSeparateIce ?? false,
              isExtraBold: parsed.isExtraBold ?? false,
              isExtraCreamy: parsed.isExtraCreamy ?? false,
              hasChatSizeRequest: parsed.hasChatSizeRequest ?? false,
              hasChatToppingRequest: parsed.hasChatToppingRequest ?? false,
              toppings: isQuickRandomOrder ? pickHousePickTreat() : [...(parsed.toppings ?? [])],
              flavorShot: undefined as FlavorShotId | undefined,
              noBuiltInPearls: false,
              isHousePick: isQuickRandomOrder,
            },
          ];

    const requestedAnyTopping = requestedSpecs.some((s) => s.toppings.length > 0);
    let hadFollowHint = false;
    let lockedOrderToppings: ToppingId[] = [];

    if (requestedAnyTopping && !isUserUnlocked) {
      for (const spec of requestedSpecs) {
        // A topping the bar adds to its own pick is a treat, not the viewer's request
        if (spec.isHousePick) continue;
        // Pearl choice on a drink with built-in pearls stays free; every other topping needs Follow/Share
        const freeToppings = resolveFreePearlChoice(Boolean(RECIPE_MAP[spec.recipeId]?.hasBoba), spec.toppings);
        const stripped = spec.toppings.filter((id) => !freeToppings.includes(id));
        if (stripped.length > 0) {
          hadFollowHint = true;
          lockedOrderToppings = mergeUniqueToppings(lockedOrderToppings, stripped);
        }
        spec.toppings = freeToppings;
      }
    }

    const isSingleFlavorSwitchAttempt =
      isAlreadyQueued && parsed.hasFlavorModifier && requestedSpecs.length === 1;
    const isOverLimitOrder =
      requestedSpecs.length > maxAllowedThisTurn && !isSingleFlavorSwitchAttempt;

    const isUserCurrentlyActiveAtBar = isUserActiveNow(nextState, userId);

    if (isOverLimitOrder) {
      // If the user's cup is currently active & brewing on the bar station and they comment again
      if (isUserCurrentlyActiveAtBar && nextState.activeDrink) {
        const canNotifyActiveReminder =
          spamRecord.lastRejectAt === 0 || now - spamRecord.lastRejectAt >= GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;
        if (!canNotifyActiveReminder) {
          return { state: nextState, effects: {} };
        }
        spamRecord.lastRejectAt = now;
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: formatBrewingActiveReminderSpeech(
                user.nickname,
                nextState.activeDrink.recipeId,
                nextState.config.language
              ),
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chime',
            ttsHint: {
              kind: 'brewing_active',
              nickname: user.nickname,
              recipeId: nextState.activeDrink.recipeId,
            },
          },
        };
      }

      // A viewer already at their cup cap who keeps spamming hears the "đủ ly rồi" line rarely,
      // so their repeats don't crowd other viewers' announcements out of the TTS queue
      const rejectCooldownMs =
        maxAllowedThisTurn <= 0
          ? GAMEPLAY_LIMITS.ORDER_QUOTA_FULL_NOTICE_COOLDOWN_MS
          : GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;
      const canNotifyReject =
        spamRecord.lastRejectAt === 0 || now - spamRecord.lastRejectAt >= rejectCooldownMs;
      if (!canNotifyReject) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastRejectAt = now;
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: formatOverLimitSpeechBubble(nextState.config.language, maxAllowedThisTurn),
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chime',
          ttsHint: {
            kind: 'over_limit',
            nickname: user.nickname,
            maxAllowed: maxAllowedThisTurn,
          },
        },
      };
    }

    if (!isOrderOnCooldown && remainingUserQuota > 0 && maxAllowedThisTurn > 0) {
      const maxToEnqueue = Math.min(requestedSpecs.length, maxAllowedThisTurn);

    let workingInventory = nextState.inventory;
    const createdOrders: DrinkOrder[] = [];
    let sawSoldOut = false;

    for (let i = 0; i < maxToEnqueue; i += 1) {
      const spec = requestedSpecs[i];
      if (!isUnlimited && !isRecipeAvailable(workingInventory, spec.recipeId)) {
        sawSoldOut = true;
        continue;
      }
      if (!isUnlimited) {
        workingInventory = deductDrinkStock(
          workingInventory,
          spec.recipeId,
          nextState.config.autoRestockEnabled,
          now
        );
      }
      const flavorShot =
        spec.flavorShot && canRecipeTakeFlavorShot(spec.recipeId) ? spec.flavorShot : undefined;
      const secretComboName = resolveOrderSpecialName(
        spec.recipeId,
        spec.toppings,
        flavorShot,
        nextState.config.language
      );
      const isColdOnlyHotRequest = Boolean(spec.isHot && isColdOnlyRecipe(spec.recipeId));
      const orderIceLevel: IceLevel = isColdOnlyHotRequest ? 'NORMAL' : spec.iceLevel;
      const orderIsHot = isColdOnlyHotRequest ? false : spec.isHot;

      createdOrders.push({
        orderId: createOrderId('order'),
        user: { ...user, id: userId },
        recipeId: spec.recipeId,
        toppings: spec.toppings,
        secretComboName,
        ...(flavorShot ? { flavorShot } : {}),
        ...(spec.noBuiltInPearls ? { noBuiltInPearls: true } : {}),
        ...(spec.isHousePick ? { isHousePick: true } : {}),
        sugarLevel: spec.sugarLevel,
        iceLevel: orderIceLevel,
        isHot: orderIsHot,
        isSeparateIce: spec.isSeparateIce,
        isExtraBold: spec.isExtraBold,
        isExtraCreamy: spec.isExtraCreamy,
        hasChatSizeRequest: spec.hasChatSizeRequest,
        hasChatToppingRequest: spec.hasChatToppingRequest,
        isVip: false,
        isSignature: false,
        isGlowUpgraded: false,
        createdAt: now,
        lastActiveAt: now,
      });
    }

    if (createdOrders.length === 0 && sawSoldOut) {
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.soldOutSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {},
      };
    }

    if (createdOrders.length > 0) {
      spamRecord.lastOrderAt = now;
      spamRecord.switchCount = 0;
      spamRecord.totalOrdersPlaced = (spamRecord.totalOrdersPlaced ?? 0) + createdOrders.length;
      const totalUserCups = spamRecord.totalOrdersPlaced;
      const firstOrder = createdOrders[0];
      const firstRequestedHot = Boolean(requestedSpecs[0]?.isHot || firstOrder.isHot);

      const speechText = formatOrderSpeechBubble(
        user.nickname,
        firstOrder.recipeId,
        nextState.config.language,
        totalUserCups,
        createdOrders.length,
        firstOrder.sugarLevel,
        firstOrder.iceLevel,
        firstRequestedHot,
        firstOrder.isSeparateIce,
        firstOrder.isExtraBold,
        firstOrder.isExtraCreamy,
        firstOrder.hasChatSizeRequest,
        firstOrder.hasChatToppingRequest,
        firstOrder.toppings,
        firstOrder.secretComboName
      );
      const housePickSpeech = firstOrder.isHousePick
        ? formatHousePickLine(
            HOUSE_PICK_BUBBLE[nextState.config.language],
            user.nickname,
            formatDrinkOrderLabel(firstOrder.recipeId, firstOrder.toppings, nextState.config.language)
          )
        : null;
      const orderSpeech = {
        // Locked viewer: confirm the cup they get AND name the toppings Follow/Share would add
        text:
          housePickSpeech ??
          (hadFollowHint
            ? `${speechText} ${formatToppingFollowAddHint(lockedOrderToppings, nextState.config.language)}`
            : speechText),
        expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
      };

      const isCurrentlyDancing = now < nextState.danceUntil;
      let nextSpeech = orderSpeech;
      if (!hadFollowHint && isCurrentlyDancing && nextState.bartenderSpeech) {
        nextSpeech = nextState.bartenderSpeech;
      }
      nextState = {
        ...nextState,
        inventory: workingInventory,
        normalQueue: [...nextState.normalQueue, ...createdOrders],
        bartenderSpeech: nextSpeech,
      };
      const wasIdleBeforeOrder = nextState.activeDrink === null;
      nextState = promoteNextFromQueue(nextState, now);
      if (wasIdleBeforeOrder && nextState.activeDrink) {
        // Kickstart progress > 0 immediately on the exact arrival frame so barista & HUD react in 0ms
        nextState = {
          ...nextState,
          activeDrink: {
            ...nextState.activeDrink,
            progress: 1.5,
          },
          activeSlots: [
            {
              ...nextState.activeDrink,
              progress: 1.5,
            },
            null,
          ],
        };
      }
      return {
        state: nextState,
        effects: {
          sfxToPlay: 'chat_pop',
          ttsHint: {
                kind: 'order',
                nickname: firstOrder.user.nickname,
                recipeId: firstOrder.recipeId,
                recipeIds: createdOrders.map((o) => o.recipeId),
                totalUserCups,
                batchCupsCount: createdOrders.length,
                sugarLevel: firstOrder.sugarLevel,
                iceLevel: firstOrder.iceLevel,
                isHot: firstRequestedHot,
                isSeparateIce: firstOrder.isSeparateIce,
                isExtraBold: firstOrder.isExtraBold,
                isExtraCreamy: firstOrder.isExtraCreamy,
                hasChatSizeRequest: firstOrder.hasChatSizeRequest,
                hasChatToppingRequest: firstOrder.hasChatToppingRequest,
                secretComboName: firstOrder.secretComboName,
                toppings: firstOrder.toppings,
                ...(firstOrder.isHousePick ? { isHousePick: true } : {}),
                ...(hadFollowHint ? { lockedToppings: lockedOrderToppings } : {}),
              },
        },
      };
      }
    }
  }

  // If user is queued (not brewing yet) and interacts with flavor/recipe keywords
  if (isAlreadyQueued && parsed.hasFlavorModifier) {
    let targetOrderId: string | null = null;
    let targetOrder: DrinkOrder | null = null;
    for (let i = nextState.vipQueue.length - 1; i >= 0; i -= 1) {
      if (normalizeUserId(nextState.vipQueue[i].user) === userId) {
        targetOrderId = nextState.vipQueue[i].orderId;
        targetOrder = nextState.vipQueue[i];
        break;
      }
    }
    if (!targetOrderId || !targetOrder) {
      for (let i = nextState.normalQueue.length - 1; i >= 0; i -= 1) {
        if (normalizeUserId(nextState.normalQueue[i].user) === userId) {
          targetOrderId = nextState.normalQueue[i].orderId;
          targetOrder = nextState.normalQueue[i];
          break;
        }
      }
    }

    if (!targetOrderId || !targetOrder) {
      return { state: nextState, effects: {} };
    }

    const resolved = resolveUpdatedOrderPreferences(targetOrder, parsed, isUserUnlocked);
    const nextRecipeId = resolved.recipeId;
    const { isRecipeChanged, hasAnyChange } = resolved;

    // CASE 1: The user repeatedly typed the exact same order (e.g. typing "matcha" multiple times).
    // Do NOT treat this as a flavor switch. Reassure them their drink is in queue without spamming.
    if (!hasAnyChange) {
      if (resolved.requestedLockedTopping) {
        const canShowFollowHint =
          spamRecord.lastFollowHintAt === 0 ||
          now - spamRecord.lastFollowHintAt >= GAMEPLAY_LIMITS.FOLLOW_HINT_COOLDOWN_MS;
        if (!canShowFollowHint) {
          return { state: nextState, effects: {} };
        }
        spamRecord.lastFollowHintAt = now;
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: `${user.nickname}: ${formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language)}`,
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chat_pop',
            ttsHint: {
              kind: 'follow_hint',
              nickname: user.nickname,
              recipeId: targetOrder.recipeId,
              lockedToppings: resolved.lockedToppings,
            },
          },
        };
      }

      const canShowReminder =
        spamRecord.lastReminderAt === 0 ||
        now - spamRecord.lastReminderAt >= GAMEPLAY_LIMITS.WAITING_REMINDER_COOLDOWN_MS;

      if (!canShowReminder) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastReminderAt = now;
      const reminderSpeech = formatOrderWaitingReminderSpeech(
        user.nickname,
        targetOrder.recipeId,
        nextState.config.language
      );
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: reminderSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chat_pop',
        },
      };
    }

    // CASE 2: The drink recipe is the same, but the user adjusted preference (sugar, ice, hot, bold, creamy, toppings).
    if (!isRecipeChanged) {
      const currentModifierEdits = targetOrder.modifierUpdateCount ?? 0;
      if (currentModifierEdits >= GAMEPLAY_LIMITS.MAX_MODIFIER_UPDATES_PER_ORDER) {
        const canShowLockNotice =
          spamRecord.lastModifierAt === 0 ||
          now - spamRecord.lastModifierAt >= GAMEPLAY_LIMITS.MODIFIER_UPDATE_COOLDOWN_MS;
        if (!canShowLockNotice) {
          return { state: nextState, effects: {} };
        }
        spamRecord.lastModifierAt = now;
        const msg = getMessages(nextState.config.language);
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: msg.maxModifiersReachedSpeech,
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chime',
          },
        };
      }

      const isModifierOnCooldown =
        spamRecord.lastModifierAt > 0 &&
        now - spamRecord.lastModifierAt < GAMEPLAY_LIMITS.MODIFIER_UPDATE_COOLDOWN_MS;
      if (isModifierOnCooldown) {
        registerSpamViolation(spamRecord, now);
        return { state: nextState, effects: {} };
      }
      spamRecord.lastModifierAt = now;

      const nextSecretComboName = resolveOrderSpecialName(
        targetOrder.recipeId,
        resolved.toppings,
        resolved.flavorShot,
        nextState.config.language
      );

      const updateOrder = (order: DrinkOrder): DrinkOrder => {
        if (order.orderId !== targetOrderId) return order;
        return {
          ...order,
          toppings: resolved.toppings,
          secretComboName: nextSecretComboName,
          flavorShot: resolved.flavorShot,
          noBuiltInPearls: resolved.noBuiltInPearls || undefined,
          sugarLevel: resolved.sugarLevel,
          iceLevel: resolved.iceLevel,
          isHot: resolved.isHot,
          isSeparateIce: resolved.isSeparateIce,
          isExtraBold: resolved.isExtraBold,
          isExtraCreamy: resolved.isExtraCreamy,
          modifierUpdateCount: currentModifierEdits + 1,
        };
      };
      const modifierSpeech = formatOrderModifierUpdatedSpeech(
        user.nickname,
        targetOrder.recipeId,
        nextState.config.language,
        resolved.isHot,
        resolved.addedToppings,
        resolved.toppings,
        nextSecretComboName
      );
      const modifierBubbleText = resolved.requestedLockedTopping
        ? `${modifierSpeech} ${formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language)}`
        : modifierSpeech;
      nextState = {
        ...nextState,
        vipQueue: nextState.vipQueue.map(updateOrder),
        normalQueue: nextState.normalQueue.map(updateOrder),
        bartenderSpeech: {
          text: modifierBubbleText,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
      };
      return {
        state: nextState,
        effects: {
          sfxToPlay: 'shaker',
          ...(resolved.requestedLockedTopping
            ? {
                ttsHint: {
                  kind: 'follow_hint' as const,
                  nickname: user.nickname,
                  recipeId: targetOrder.recipeId,
                  lockedToppings: resolved.lockedToppings,
                },
              }
            : {}),
        },
      };
    }

    // CASE 3: Legitimate flavor switch to a different recipe (e.g. matcha -> tradao).
    const currentOrderSwitches = targetOrder.flavorSwitchCount ?? 0;
    if (currentOrderSwitches >= GAMEPLAY_LIMITS.MAX_FLAVOR_SWITCHES_PER_ORDER) {
      const canShowLockNotice =
        spamRecord.lastSwitchAt === 0 ||
        now - spamRecord.lastSwitchAt >= GAMEPLAY_LIMITS.FLAVOR_SWITCH_COOLDOWN_MS;
      if (!canShowLockNotice) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastSwitchAt = now;
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.maxSwitchesReachedSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chime',
        },
      };
    }

    const isSwitchOnCooldown =
      spamRecord.lastSwitchAt > 0 &&
      now - spamRecord.lastSwitchAt < GAMEPLAY_LIMITS.FLAVOR_SWITCH_COOLDOWN_MS;
    if (isSwitchOnCooldown) {
      registerSpamViolation(spamRecord, now);
      return { state: nextState, effects: {} };
    }

    let workingInventory = nextState.inventory;
    if (!isUnlimited && !isRecipeAvailable(workingInventory, nextRecipeId)) {
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.soldOutSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {},
      };
    }

    spamRecord.lastSwitchAt = now;
    spamRecord.switchCount = (spamRecord.switchCount ?? 0) + 1;
    const currentSwitchCount = spamRecord.switchCount;

    const updateOrder = (order: DrinkOrder): DrinkOrder => {
      if (order.orderId !== targetOrderId) return order;
      if (!isUnlimited) {
        workingInventory = refundDrinkStock(workingInventory, order.recipeId);
        workingInventory = deductDrinkStock(
          workingInventory,
          nextRecipeId,
          nextState.config.autoRestockEnabled,
          now
        );
      }
      const nextToppings = resolved.toppings;
      const nextSecretComboName = resolveOrderSpecialName(
        nextRecipeId,
        nextToppings,
        resolved.flavorShot,
        nextState.config.language
      );

      return {
        ...order,
        recipeId: nextRecipeId,
        toppings: nextToppings,
        secretComboName: nextSecretComboName,
        flavorShot: resolved.flavorShot,
        noBuiltInPearls: resolved.noBuiltInPearls || undefined,
        sugarLevel: resolved.sugarLevel,
        iceLevel: resolved.iceLevel,
        isHot: resolved.isHot,
        isSeparateIce: resolved.isSeparateIce,
        isExtraBold: resolved.isExtraBold,
        isExtraCreamy: resolved.isExtraCreamy,
        flavorSwitchCount: currentOrderSwitches + 1,
      };
    };

    const msg = getMessages(nextState.config.language);
    const recipeName = formatDrinkOrderLabel(nextRecipeId, resolved.toppings, nextState.config.language);

    let switchBubbleText = `${msg.flavorUpdatedPrefix} ${recipeName}`;
    if (currentSwitchCount >= 3) {
      switchBubbleText =
        nextState.config.language === 'EN'
          ? `${user.nickname} changed again! 😂`
          : `${user.nickname} đổi nhiều lần quá nha! 😂`;
    } else if (currentSwitchCount === 2) {
      switchBubbleText =
        nextState.config.language === 'EN'
          ? `Switched 2nd time, ${user.nickname}! 🍹`
          : `Đổi món lần 2 nè ${user.nickname}! 🍹`;
    }
    if (resolved.requestedLockedTopping) {
      // Close the plain "Đổi món: X" line before the hint ("Đổi món: X! Follow hoặc Share...")
      const closedText = /[\p{L}\p{N}]$/u.test(switchBubbleText) ? `${switchBubbleText}!` : switchBubbleText;
      switchBubbleText = `${closedText} ${formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language)}`;
    }

    nextState = {
      ...nextState,
      vipQueue: nextState.vipQueue.map(updateOrder),
      normalQueue: nextState.normalQueue.map(updateOrder),
      inventory: workingInventory,
      bartenderSpeech: {
        text: switchBubbleText,
        expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
      },
    };
    return {
      state: nextState,
      effects: {
        sfxToPlay: 'shaker',
        ttsHint: {
          kind: 'switch',
          nickname: user.nickname,
          recipeId: nextRecipeId,
          switchCount: currentSwitchCount,
          ...(resolved.requestedLockedTopping ? { lockedToppings: resolved.lockedToppings } : {}),
        },
      },
    };
  }

  return { state: nextState, effects: {} };
}

/** A gift dance (playing or queued) always wins over a like-milestone dance. */
function isGiftDanceRunning(state: DrinkBarLiveState, now: number): boolean {
  return now < state.danceUntil && state.danceStartedAt > 0 && state.danceSource !== 'like';
}

function isGiftDanceBusy(state: DrinkBarLiveState, now: number): boolean {
  return isGiftDanceRunning(state, now) || (state.pendingDances?.length ?? 0) > 0;
}

/** Turbo Brew Mode: the 100-heart milestone (and the admin turbo test button). */
function activateTurboOnState(state: DrinkBarLiveState, now: number): DrinkBarLiveState {
  const isDancing = now < state.danceUntil;
  let nextMood: BartenderMood = state.activeDrink ? 'BREWING' : 'CHEERING';
  if (isDancing) {
    nextMood = 'TIKTOK_DANCE';
  }
  return {
    ...state,
    turboUntil: now + GAMEPLAY_LIMITS.TURBO_BREW_DURATION_MS,
    speedBoostUntil: now + GAMEPLAY_LIMITS.TURBO_BREW_DURATION_MS,
    tiredUntil: 0,
    bartenderMood: nextMood,
    // A running dance keeps its own banner text
    bartenderSpeech: isDancing
      ? state.bartenderSpeech
      : {
          text: formatTurboActivatedSpeechBubble(state.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
    lastEventAt: now,
  };
}

/** Short thank-you dance for a like milestone: no donor name, no spotlight, brewing resumes when it ends. */
function startLikeDanceOnState(
  state: DrinkBarLiveState,
  milestone: LikeMilestoneSpec,
  now: number
): DrinkBarLiveState {
  const style = milestone.danceStyle ?? 'heart_sway';
  const danceUntil = now + getDanceDurationMs(style);
  const msg = getMessages(state.config.language);
  const text = milestone.kind === 'LIKE_DANCE_2' ? msg.likeMilestoneDance2Speech : msg.likeMilestoneDance1Speech;
  return {
    ...state,
    bartenderMood: 'TIKTOK_DANCE',
    bartenderSpeech: { text, expiresAt: danceUntil },
    waveUntil: danceUntil,
    danceUntil,
    danceStartedAt: now,
    danceTier: resolveTierForDanceStyle(style),
    danceStyle: style,
    danceSource: 'like',
    lastEventAt: now,
  };
}

/**
 * Like cycle 0 → LIKE_CYCLE_MAX: each milestone in LIKE_MILESTONES fires once when the counter crosses it
 * (100 = Turbo Brew, 500 = Nhảy 1 mini, 1000 = Nhảy 2 party). Reaching the cycle max wraps the counter
 * and keeps the remainder (1020 → 20).
 */
export function applyLikesToState(
  state: DrinkBarLiveState,
  likeCount: number,
  now: number
): QueueTransitionResult {
  if (likeCount <= 0) {
    return { state, effects: {} };
  }

  const prevProgress = state.heartGoalProgress ?? 0;
  const rawProgress = prevProgress + likeCount;
  const nextProgress = rawProgress >= LIKE_CYCLE_MAX ? rawProgress % LIKE_CYCLE_MAX : rawProgress;

  let reachedTurbo = false;
  let reachedDance: LikeMilestoneSpec | null = null;
  for (const milestone of LIKE_MILESTONES) {
    if (prevProgress < milestone.threshold && rawProgress >= milestone.threshold) {
      if (milestone.kind === 'SPEED_BOOST') {
        reachedTurbo = true;
      } else {
        // Several milestones in one batch: the biggest dance wins
        reachedDance = milestone;
      }
    }
  }

  if (reachedTurbo || reachedDance) {
    let nextState: DrinkBarLiveState = { ...state, heartGoalProgress: nextProgress };
    if (reachedTurbo) {
      nextState = activateTurboOnState(nextState, now);
    }
    // Gift dances keep absolute priority: a like dance is skipped while one plays or waits in line
    const startsDance = reachedDance !== null && !isGiftDanceBusy(nextState, now);
    if (startsDance && reachedDance) {
      nextState = startLikeDanceOnState(nextState, reachedDance, now);
    }
    return {
      state: nextState,
      effects: {
        burstKind: 'like',
        sfxToPlay: startsDance ? 'dance_jingle' : 'signature',
        ...(reachedTurbo ? { ttsHint: { kind: 'turbo' as const, nickname: '' } } : {}),
      },
    };
  }

  const isTired = now < (state.tiredUntil ?? 0);
  if (isTired) {
    const isDancing = now < state.danceUntil;
    let nextMood: BartenderMood = state.activeDrink ? 'BREWING' : 'HAPPY';
    if (isDancing) {
      nextMood = 'TIKTOK_DANCE';
    }
    return {
      state: {
        ...state,
        heartGoalProgress: nextProgress,
        tiredUntil: 0,
        bartenderMood: nextMood,
        bartenderSpeech: {
          text: formatHeartRechargeSpeechBubble(state.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        lastEventAt: now,
      },
      effects: {
        burstKind: 'like',
        sfxToPlay: 'chime',
        ttsHint: {
          kind: 'like',
          nickname: '',
        },
      },
    };
  }

  return {
    state: {
      ...state,
      heartGoalProgress: nextProgress,
      lastEventAt: now,
    },
    effects: {},
  };
}

function upgradeActiveDrinkOnGift(
  drink: ActiveDrink | null,
  donorUserId: string,
  tier: GiftTier,
  now: number
): ActiveDrink | null {
  if (!drink) {
    return null;
  }
  const isDonorActive = normalizeUserId(drink.user) === donorUserId;
  if (drink.phase !== 'BREWING' && !isDonorActive) {
    return drink;
  }
  if (drink.phase !== 'BREWING') {
    return {
      ...drink,
      isVip: true,
      isGlowUpgraded: tier === 'MEDIUM' || tier === 'LARGE' || tier === 'SUPER' ? true : drink.isGlowUpgraded,
      isSignature: tier === 'LARGE' || tier === 'SUPER' ? true : drink.isSignature,
      lastUpdatedAt: now,
    };
  }
  const addedTopping = pickNextMissingTopping(drink.toppings, undefined, drink.recipeId);
  const nextToppings = mergeUniqueToppings(drink.toppings, [addedTopping]);
  const upgradedToppings = resolveActiveDrinkToppings(nextToppings, isDonorActive, tier, drink.recipeId);

  return {
    ...drink,
    toppings: upgradedToppings,
    isVip: isDonorActive ? true : drink.isVip,
    isGlowUpgraded:
      isDonorActive && (tier === 'MEDIUM' || tier === 'LARGE' || tier === 'SUPER')
        ? true
        : drink.isGlowUpgraded,
    isSignature: isDonorActive && (tier === 'LARGE' || tier === 'SUPER') ? true : drink.isSignature,
    lastUpdatedAt: now,
  };
}

function resolveOrderTierRank(order: DrinkOrder): number {
  if (order.isSignature) return TIER_RANK.LARGE;
  if (order.isGlowUpgraded) return TIER_RANK.MEDIUM;
  return TIER_RANK.SMALL;
}

function insertVipOrdersByTier(
  vipQueue: readonly DrinkOrder[],
  incoming: readonly DrinkOrder[],
  tier: GiftTier
): DrinkOrder[] {
  const next = [...vipQueue];
  const existingMaxRank = incoming.reduce(
    (max, item) => Math.max(max, resolveOrderTierRank(item)),
    0
  );
  const incomingRank = Math.max(TIER_RANK[tier], existingMaxRank);
  const insertIdx = next.findIndex((item) => resolveOrderTierRank(item) < incomingRank);
  if (insertIdx === -1) {
    next.push(...incoming);
  } else {
    next.splice(insertIdx, 0, ...incoming);
  }
  return next;
}

export function applyGiftToState(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  coins: number,
  now: number,
  eventId?: string,
  giftName?: string
): QueueTransitionResult {
  // Every stage instance (OBS + admin preview) receives the same gift and they sync snapshots;
  // skip a gift whose id is already in this state so a peer's snapshot plus our own copy count it once
  if (eventId && state.recentGiftEventIds?.includes(eventId)) {
    return { state, effects: {} };
  }

  const tier = resolveGiftTier(coins);
  const userId = normalizeUserId(user);
  const normalizedUser: ViewerProfile = { ...user, id: userId };

  // Step 0: Unlock toppings for donor; remember the gift id; the frog mascot cheers for it
  state = unlockUserToppingsInState(state, userId, true);
  state = { ...state, giftCheerAt: now, giftCheerTier: tier };
  if (eventId) {
    state = {
      ...state,
      recentGiftEventIds: [...(state.recentGiftEventIds ?? []), eventId].slice(
        -GAMEPLAY_LIMITS.RECENT_GIFT_EVENT_IDS_MAX
      ),
    };
  }

  // Step 1: Upgrade active drink without resetting progress
  const nextActive = upgradeActiveDrinkOnGift(state.activeDrink, userId, tier, now);

  // Step 2: Resupply +500ml to lowest/sold-out recipe on gift!
  let nextInventory = resupplyLowestOnGift(
    state.inventory,
    GAMEPLAY_LIMITS.GIFT_RESUPPLY_ML
  );

  // Step 3: VIP Queue placement — donate upgrades existing waiting orders (or creates a Signature VIP order if donor has none)
  const donorVipOrders = state.vipQueue.filter((o) => normalizeUserId(o.user) === userId);
  const donorNormalOrders = state.normalQueue.filter((o) => normalizeUserId(o.user) === userId);
  let nextVipQueue = state.vipQueue.filter((o) => normalizeUserId(o.user) !== userId);
  const nextNormalQueue = state.normalQueue.filter((o) => normalizeUserId(o.user) !== userId);

  const donorExistingOrders = [...donorVipOrders, ...donorNormalOrders];
  const isDonorActiveAtCounter = state.activeDrink && normalizeUserId(state.activeDrink.user) === userId;

  if (donorExistingOrders.length > 0) {
    const upgradedOrders: DrinkOrder[] = donorExistingOrders.map((baseOrder) => ({
      ...baseOrder,
      user: normalizedUser,
      isVip: true,
      isGlowUpgraded: baseOrder.isGlowUpgraded || tier === 'MEDIUM' || tier === 'LARGE' || tier === 'SUPER',
      isSignature: baseOrder.isSignature || tier === 'LARGE' || tier === 'SUPER',
      toppings: resolveOrderToppingsForTier(baseOrder.toppings, tier, baseOrder.recipeId),
    }));

    nextVipQueue = insertVipOrdersByTier(nextVipQueue, upgradedOrders, tier);
  } else if (!isDonorActiveAtCounter) {
    // Auto-create a Signature VIP order if donor hasn't ordered yet
    const autoRecipeId = pickAvailableRecipeId(nextInventory) ?? pickRandomRecipeId();
    const autoOrder: DrinkOrder = {
      orderId: createOrderId('vip_gift'),
      user: normalizedUser,
      recipeId: autoRecipeId,
      toppings: resolveOrderToppingsForTier([], tier, autoRecipeId),
      sugarLevel: 'NORMAL',
      iceLevel: 'NORMAL',
      isVip: true,
      isSignature: true,
      isGlowUpgraded: true,
      createdAt: now,
      lastActiveAt: now,
    };
    nextVipQueue = insertVipOrdersByTier(nextVipQueue, [autoOrder], tier);
  }

  // Step 3.5: Update VIP Leaderboard and detect #1 Throne Capture ("Soán Ngôi")
  const prevTop1UserId = state.vipLeaderboard?.[0]?.userId;
  const nextLeaderboard = updateVipLeaderboard(
    state.vipLeaderboard,
    userId,
    normalizedUser.nickname,
    normalizedUser.avatarUrl,
    coins
  );
  const newTop1UserId = nextLeaderboard[0]?.userId;
  const isTop1ThroneChanged = Boolean(
    newTop1UserId &&
    newTop1UserId === userId &&
    prevTop1UserId &&
    prevTop1UserId !== userId
  );

  // Step 4: Queue or trigger TikTok Dance — if already dancing, queue as pending so current song & thank-you finish completely first
  // Each board gift has its own dance; other gifts pick one from the same price group (same pick on every stage)
  const nextStyle = resolveDanceStyleForGift(giftName, coins, eventId ?? `${userId}_${now}`);
  const danceDurationMs = getDanceDurationMs(nextStyle);
  const thanksText = formatShortThanks(
    normalizedUser.nickname,
    state.config.language,
    GAMEPLAY_LIMITS.SPEECH_MAX_CHARS
  );
  const burstKind = tier === 'LARGE' || tier === 'SUPER' ? 'signature' : 'topping';
  const wasAlreadyDancing = isGiftDanceRunning(state, now);

  if (wasAlreadyDancing) {
    const pendingItem: PendingDanceItem = {
      id: createOrderId('dance'),
      nickname: normalizedUser.nickname,
      tier,
      style: nextStyle,
      durationMs: danceDurationMs,
      thanksText,
      isManual: false,
      createdAt: now,
    };
    const nextPendingDances = [...(state.pendingDances ?? []), pendingItem];

    let nextState: DrinkBarLiveState = {
      ...state,
      activeDrink: nextActive,
      secondaryDrink: null,
      activeSlots: [nextActive, null],
      vipQueue: nextVipQueue,
      normalQueue: nextNormalQueue,
      inventory: nextInventory,
      sessionVipCount: (state.sessionVipCount ?? 0) + 1,
      pendingDances: nextPendingDances,
      vipLeaderboard: nextLeaderboard,
      lastEventAt: now,
    };

    nextState = promoteNextFromQueue(nextState, now);

    return {
      state: nextState,
      effects: {
        burstKind,
        prewarmDonate: {
          nickname: normalizedUser.nickname,
          danceStyle: nextStyle,
          isManual: false,
        },
        ...(isTop1ThroneChanged
          ? {
              ttsHint: {
                kind: 'leaderboard_top1_changed',
                nickname: normalizedUser.nickname,
              },
            }
          : {}),
      },
    };
  }

  const nextDanceUntil = now + danceDurationMs;

  let nextState: DrinkBarLiveState = {
    ...state,
    activeDrink: nextActive,
    secondaryDrink: null,
    activeSlots: [nextActive, null],
    vipQueue: nextVipQueue,
    normalQueue: nextNormalQueue,
    inventory: nextInventory,
    sessionVipCount: (state.sessionVipCount ?? 0) + 1,
    bartenderMood: 'TIKTOK_DANCE',
    bartenderSpeech: {
      text: thanksText,
      expiresAt: nextDanceUntil,
    },
    waveUntil: nextDanceUntil,
    danceUntil: nextDanceUntil,
    danceStartedAt: now,
    danceTier: tier,
    danceStyle: nextStyle,
    danceSource: 'gift',
    vipLeaderboard: nextLeaderboard,
    lastEventAt: now,
  };

  nextState = promoteNextFromQueue(nextState, now);

  return {
    state: nextState,
    effects: {
      sfxToPlay: 'dance_jingle',
      burstKind,
      ttsHint: isTop1ThroneChanged
        ? {
            kind: 'leaderboard_top1_changed',
            nickname: normalizedUser.nickname,
          }
        : {
            kind: 'donate',
            nickname: normalizedUser.nickname,
            danceStyle: nextStyle,
            tier,
            isManual: false,
          },
    },
  };
}

export function triggerManualTurboBoost(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  return {
    state: activateTurboOnState(state, now),
    effects: {
      burstKind: 'like',
      sfxToPlay: 'signature',
      ttsHint: { kind: 'turbo', nickname: '' },
    },
  };
}

export function triggerManualRushFatigue(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  const tiredUntil = now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS;
  const rushAction = pickNextRushBanterKind();
  openRecruitmentWindow(now);
  return {
    state: {
      ...state,
      tiredUntil,
      rushAction,
      waveUntil: 0,
      danceUntil: 0,
      pendingDances: [],
      bartenderMood: 'TIRED',
      bartenderSpeech: {
        text: formatFatigueSpeechBubble(state.config.language, rushAction),
        expiresAt: tiredUntil,
      },
      lastEventAt: now,
    },
    effects: {
      ttsHint: {
        kind: 'fatigue',
        nickname: '',
        rushAction,
      },
    },
  };
}

export function triggerManualTikTokDance(
  state: DrinkBarLiveState,
  tier: GiftTier = 'MEDIUM',
  now: number,
  requestedStyle?: DanceStyle
): QueueTransitionResult {
  const effectiveTier = requestedStyle ? resolveTierForDanceStyle(requestedStyle) : tier;
  const effectiveStyle = requestedStyle ?? resolveDanceStyleForTier(effectiveTier);
  const danceDurationMs = getDanceDurationMs(effectiveStyle);
  const thanksText = formatShortThanks(
    'TikTok Dance',
    state.config.language,
    GAMEPLAY_LIMITS.SPEECH_MAX_CHARS
  );
  const burstKind = effectiveTier === 'LARGE' || effectiveTier === 'SUPER' ? 'signature' : 'topping';
  const wasAlreadyDancing = isGiftDanceRunning(state, now);

  if (wasAlreadyDancing) {
    const pendingItem: PendingDanceItem = {
      id: createOrderId('dance'),
      nickname: '',
      tier: effectiveTier,
      style: effectiveStyle,
      durationMs: danceDurationMs,
      thanksText,
      isManual: true,
      createdAt: now,
    };
    return {
      state: {
        ...state,
        pendingDances: [...(state.pendingDances ?? []), pendingItem],
        lastEventAt: now,
      },
      effects: {
        burstKind,
        prewarmDonate: {
          nickname: '',
          danceStyle: effectiveStyle,
          isManual: true,
        },
      },
    };
  }

  const nextDanceUntil = now + danceDurationMs;

  return {
    state: {
      ...state,
      bartenderMood: 'TIKTOK_DANCE',
      bartenderSpeech: {
        text: thanksText,
        expiresAt: nextDanceUntil,
      },
      waveUntil: nextDanceUntil,
      danceUntil: nextDanceUntil,
      danceStartedAt: now,
      danceTier: effectiveTier,
      danceStyle: effectiveStyle,
      danceSource: 'gift',
      lastEventAt: now,
    },
    effects: {
      sfxToPlay: 'dance_jingle',
      burstKind,
      ttsHint: {
        kind: 'donate',
        nickname: '',
        danceStyle: effectiveStyle,
        tier: effectiveTier,
        isManual: true,
      },
    },
  };
}

export function activatePendingDanceOnState(
  state: DrinkBarLiveState,
  plan: PendingDancePlan,
  now: number
): QueueTransitionResult {
  const cappedDurationMs = Math.min(GAMEPLAY_LIMITS.DANCE_MAX_DURATION_MS, plan.durationMs);
  const danceUntil = now + cappedDurationMs;
  return {
    state: {
      ...state,
      bartenderMood: 'TIKTOK_DANCE',
      bartenderSpeech: {
        text: plan.thanksText,
        expiresAt: danceUntil,
      },
      waveUntil: danceUntil,
      danceUntil,
      danceStartedAt: now,
      danceTier: plan.tier,
      danceStyle: plan.style,
      danceSource: 'gift',
      lastEventAt: now,
    },
    effects: {
      sfxToPlay: 'dance_jingle',
      burstKind: plan.tier === 'LARGE' ? 'signature' : 'topping',
    },
  };
}

function isBobaExcludedRecipe(recipeId?: RecipeId): boolean {
  if (!recipeId) return true;
  return !RECIPE_MAP[recipeId]?.hasBoba;
}

function resolveActiveDrinkToppings(
  current: readonly ToppingId[],
  isDonorActive: boolean,
  tier: GiftTier,
  recipeId?: RecipeId
): ToppingId[] {
  let resolved: ToppingId[];
  if (!isDonorActive) {
    resolved = [...current];
  } else if (tier === 'SUPER' || tier === 'LARGE') {
    resolved = mergeUniqueToppings(current, SIGNATURE_TOPPINGS);
  } else if (tier === 'MEDIUM') {
    resolved = mergeUniqueToppings(current, GLOW_LAYER_TOPPINGS);
  } else {
    resolved = [...current];
  }
  return isBobaExcludedRecipe(recipeId) ? resolved.filter((t) => t !== 'boba_pearls') : resolved;
}

function resolveOrderToppingsForTier(
  existing: readonly ToppingId[],
  tier: GiftTier,
  recipeId?: RecipeId
): ToppingId[] {
  let resolved: ToppingId[];
  if (tier === 'SUPER' || tier === 'LARGE') {
    resolved = mergeUniqueToppings(existing, SIGNATURE_TOPPINGS);
  } else if (tier === 'MEDIUM') {
    resolved = mergeUniqueToppings(existing, GLOW_LAYER_TOPPINGS);
  } else {
    const extra = pickNextMissingTopping(existing, undefined, recipeId);
    resolved = mergeUniqueToppings(existing, [extra]);
  }
  return isBobaExcludedRecipe(recipeId) ? resolved.filter((t) => t !== 'boba_pearls') : resolved;
}

function completeDrinkInSlot(
  state: DrinkBarLiveState,
  _slotIndex: 1 | 2,
  now: number
): QueueTransitionResult {
  const target = state.activeDrink;
  if (!target || target.phase === 'SHOWCASE') {
    return { state, effects: {} };
  }

  const waitingCount = state.vipQueue.length + state.normalQueue.length;
  const isTurboActive = now < (state.turboUntil ?? 0);
  const completed: ActiveDrink = {
    ...target,
    progress: 100,
    phase: 'SHOWCASE',
    showcaseRemainingMs: computeCrowdShowcaseMs(waitingCount, isTurboActive),
    lastUpdatedAt: now,
  };

  const finishedItem = toFinishedDrink(completed, now);
  const nextShelf = [
    finishedItem,
    ...state.finishedShelf.filter((item) => item.orderId !== finishedItem.orderId),
  ].slice(0, GAMEPLAY_LIMITS.MAX_SHELF_ITEMS);

  const isDancing = now < state.danceUntil;
  const finishMood = completed.isSignature ? 'CHEERING' : 'HAPPY';

  const userKey = normalizeUserId(completed.user);
  const remainingForUser =
    state.vipQueue.filter((o) => normalizeUserId(o.user) === userKey && o.orderId !== completed.orderId).length +
    state.normalQueue.filter((o) => normalizeUserId(o.user) === userKey && o.orderId !== completed.orderId).length;
  const isFinalBatchCup = remainingForUser === 0;
  const userSpam = userChatSpamMap.get(userKey);
  const batchCupsCount = Math.max(1, userSpam?.totalOrdersPlaced ?? 1);
  if (isFinalBatchCup && userSpam) {
    userSpam.totalOrdersPlaced = 0;
  }

  const nextState: DrinkBarLiveState = {
    ...state,
    activeDrink: completed,
    secondaryDrink: null,
    activeSlots: [completed, null],
    finishedShelf: nextShelf,
    todayDoneCount: state.todayDoneCount + 1,
    bartenderMood: isDancing ? 'TIKTOK_DANCE' : finishMood,
    waveUntil: Math.max(state.waveUntil, now + GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS),
    lastEventAt: now,
  };

  return {
    state: nextState,
    effects: {
      sfxToPlay: completed.isSignature ? 'signature' : 'chime',
      burstKind: completed.isSignature ? 'signature' : 'complete',
      ttsHint: {
        kind: 'ready',
        orderId: completed.orderId,
        nickname: completed.user.nickname,
        recipeId: completed.recipeId,
        isFinalBatchCup,
        batchCupsCount,
        isHot: isHotDrinkOrder(completed),
        secretComboName: completed.secretComboName,
        toppings: completed.toppings,
      },
    },
  };
}

export function completeActiveDrink(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  if (state.activeDrink && state.activeDrink.phase === 'BREWING') {
    return completeDrinkInSlot(state, 1, now);
  }
  return { state, effects: {} };
}

export function addToppingToActiveDrink(
  state: DrinkBarLiveState,
  preferredTopping: ToppingId | undefined,
  now: number
): QueueTransitionResult {
  let nextActive = state.activeDrink;
  let didAdd = false;

  if (nextActive && nextActive.phase === 'BREWING') {
    const nextTopping =
      preferredTopping ?? pickNextMissingTopping(nextActive.toppings, undefined, nextActive.recipeId);
    if (isBobaExcludedRecipe(nextActive.recipeId) && nextTopping === 'boba_pearls') {
      return { state, effects: {} };
    }
    const mergedToppings = mergeUniqueToppings(nextActive.toppings, [nextTopping]);
    const nextSecretComboName =
      resolveOrderSpecialName(nextActive.recipeId, mergedToppings, nextActive.flavorShot, state.config.language) ??
      nextActive.secretComboName;
    nextActive = {
      ...nextActive,
      toppings: mergedToppings,
      secretComboName: nextSecretComboName,
      lastUpdatedAt: now,
    };
    didAdd = true;
  }

  if (!didAdd) {
    return { state, effects: {} };
  }

  const isDancing = now < state.danceUntil;
  return {
    state: {
      ...state,
      activeDrink: nextActive,
      secondaryDrink: null,
      activeSlots: [nextActive, null],
      bartenderMood: isDancing ? 'TIKTOK_DANCE' : 'HAPPY',
      lastEventAt: now,
    },
    effects: { sfxToPlay: 'topping', burstKind: 'topping' },
  };
}

/** Admin "Test Pha Lỗi": queue a sample order (served next) that always gets the chosen mishap. */
export function enqueueMishapTestOrder(
  state: DrinkBarLiveState,
  requested: MishapKind | 'random',
  now: number
): QueueTransitionResult {
  const kind = requested === 'random' ? MISHAP_KINDS[Math.floor(Math.random() * MISHAP_KINDS.length)] : requested;
  const sample = MISHAP_TEST_ORDERS[kind];
  const order: DrinkOrder = {
    orderId: createOrderId('order_mishap_test'),
    user: { id: 'guest_mishap_test', nickname: getMessages(state.config.language).mishapTestGuestName },
    recipeId: sample.recipeId,
    toppings: [...sample.toppings],
    sugarLevel: sample.sugarLevel,
    iceLevel: sample.iceLevel,
    isVip: true,
    isSignature: false,
    isGlowUpgraded: false,
    createdAt: now,
    forcedMishap: kind,
  };
  const nextState = promoteNextFromQueue({ ...state, vipQueue: [order, ...state.vipQueue], lastEventAt: now }, now);
  return { state: nextState, effects: { sfxToPlay: 'chat_pop' } };
}

export function setBrewProgressOnState(
  state: DrinkBarLiveState,
  progress: number,
  now: number
): QueueTransitionResult {
  let workingState = promoteNextFromQueue(state, now);

  if (!workingState.activeDrink) {
    const demoOrder: DrinkOrder = {
      orderId: createOrderId('order_test'),
      user: { id: 'guest_test', nickname: 'Khách Test' },
      recipeId: pickAvailableRecipeId(workingState.inventory),
      toppings: [],
      sugarLevel: 'NORMAL',
      iceLevel: 'NORMAL',
      isVip: false,
      isSignature: false,
      isGlowUpgraded: false,
      createdAt: now,
    };
    workingState = {
      ...workingState,
      activeDrink: toActiveDrink(demoOrder, now),
    };
  }

  const clamped = Math.max(0, Math.min(100, progress));
  if (clamped >= 100) {
    return completeActiveDrink(workingState, now);
  }

  const nextActive: ActiveDrink | null = workingState.activeDrink
    ? {
        ...workingState.activeDrink,
        progress: clamped,
        phase: 'BREWING',
        lastUpdatedAt: now,
      }
    : null;

  return {
    state: {
      ...workingState,
      activeDrink: nextActive,
      secondaryDrink: null,
      activeSlots: [nextActive, null],
      lastEventAt: now,
    },
    effects: { sfxToPlay: clamped >= 90 ? 'lid_snap' : clamped >= 75 ? 'topping' : clamped >= 45 ? 'pour' : 'ice_clink' },
  };
}

export function restockRecipeInState(
  state: DrinkBarLiveState,
  recipeId: RecipeId,
  addMl?: number,
  now: number = Date.now()
): DrinkBarLiveState {
  return {
    ...state,
    inventory: restockSingleRecipe(state.inventory, recipeId, addMl),
    lastEventAt: now,
  };
}

export function restockAllInState(
  state: DrinkBarLiveState,
  now: number = Date.now()
): DrinkBarLiveState {
  return {
    ...state,
    inventory: restockAllRecipes(state.inventory),
    lastEventAt: now,
  };
}

export function setDefaultCapacityInState(
  state: DrinkBarLiveState,
  capacityMl: number,
  now: number = Date.now()
): DrinkBarLiveState {
  const nextInventory = updateInventoryMaxCapacity(state.inventory, capacityMl);
  return {
    ...state,
    config: {
      ...state.config,
      defaultCapacityMl: nextInventory.matcha.maxMl,
    },
    inventory: nextInventory,
    lastEventAt: now,
  };
}

function tickSingleStation(
  drink: ActiveDrink | null,
  dtSec: number,
  speedMultiplier: number,
  durationSec: number,
  now: number
): {
  drink: ActiveDrink | null;
  justHit100: boolean;
  finishedShowcase: boolean;
  mishapStarted?: boolean;
} {
  if (!drink) {
    return { drink: null, justHit100: false, finishedShowcase: false };
  }

  if (drink.phase === 'SHOWCASE') {
    const remainingMs = drink.showcaseRemainingMs - dtSec * 1000;
    if (remainingMs > 0) {
      return {
        drink: { ...drink, showcaseRemainingMs: remainingMs },
        justHit100: false,
        finishedShowcase: false,
      };
    }
    return { drink: null, justHit100: false, finishedShowcase: true };
  }

  const progressDelta = (dtSec / durationSec) * 100 * speedMultiplier;
  const nextProgress = Math.min(100, drink.progress + progressDelta);

  const mishap = drink.mishap;
  if (mishap) {
    if (mishap.startedAt !== undefined && now < mishap.startedAt + mishap.durationMs) {
      // Mishap playing out: progress holds so the fix-up fits in its 1.2–1.8 s
      return { drink: { ...drink, lastUpdatedAt: now }, justHit100: false, finishedShowcase: false };
    }
    if (mishap.startedAt === undefined && nextProgress >= mishap.atProgress) {
      const bonusTopping = mishap.kind === 'bonus_topping' ? pickBonusTopping(drink) : null;
      return {
        drink: {
          ...drink,
          progress: mishap.atProgress,
          mishap: { ...mishap, startedAt: now },
          toppings: bonusTopping ? [...drink.toppings, bonusTopping] : drink.toppings,
          lastUpdatedAt: now,
        },
        justHit100: false,
        finishedShowcase: false,
        mishapStarted: true,
      };
    }
  }

  // Flan lives in the fridge: hold the brew while the barista fetches a flan cup
  const flanFetch = drink.flanFetch;
  if (flanFetch && now < flanFetch.startedAt + flanFetch.durationMs) {
    return { drink: { ...drink, lastUpdatedAt: now }, justHit100: false, finishedShowcase: false };
  }
  if (
    !flanFetch &&
    drink.toppings.includes('egg_pudding') &&
    drink.progress <= FLAN_FETCH.AT_PROGRESS &&
    nextProgress >= FLAN_FETCH.AT_PROGRESS
  ) {
    return {
      drink: {
        ...drink,
        progress: FLAN_FETCH.AT_PROGRESS,
        flanFetch: { startedAt: now, durationMs: FLAN_FETCH.DURATION_MS },
        lastUpdatedAt: now,
      },
      justHit100: false,
      finishedShowcase: false,
    };
  }

  return {
    drink: {
      ...drink,
      progress: nextProgress,
      lastUpdatedAt: now,
    },
    justHit100: nextProgress >= 100,
    finishedShowcase: false,
  };
}

export function advanceDrinkBarTick(
  state: DrinkBarLiveState,
  dtSec: number,
  now: number,
  isDonateTtsSpeaking = false
): QueueTransitionResult {
  let nextSpeech = state.bartenderSpeech;
  if (nextSpeech && now >= nextSpeech.expiresAt) {
    nextSpeech = null;
  }

  const hasExpiredBubble =
    state.guestBubbles.length > 0 && state.guestBubbles.some((b) => b.expiresAt <= now);
  const nextBubbles = hasExpiredBubble
    ? state.guestBubbles.filter((b) => b.expiresAt > now)
    : state.guestBubbles;

  const nextInventory = tickInventoryAutoRestock(
    state.inventory,
    state.config.autoRestockEnabled,
    now
  );

  let workingState: DrinkBarLiveState =
    nextSpeech === state.bartenderSpeech &&
    nextBubbles === state.guestBubbles &&
    nextInventory === state.inventory
      ? state
      : {
          ...state,
          bartenderSpeech: nextSpeech,
          guestBubbles: nextBubbles,
          inventory: nextInventory,
        };

  workingState = pruneInactiveQueueOrders(workingState, now);
  workingState = promoteNextFromQueue(workingState, now);

  // PAUSE brewing progress cleanly while barista is performing TikTok Dance
  if (now < workingState.danceUntil) {
    return {
      state:
        workingState.bartenderMood === 'TIKTOK_DANCE'
          ? workingState
          : {
              ...workingState,
              bartenderMood: 'TIKTOK_DANCE',
            },
      effects: {},
    };
  }

  // Current dance song finished: if pending donate dances are queued, wait for any active
  // donate thank-you speech to finish completely, then transition into the next pending dance!
  const pendingList = workingState.pendingDances ?? [];
  if (pendingList.length > 0) {
    if (isDonateTtsSpeaking) {
      const holdUntil = now + 120;
      return {
        state: {
          ...workingState,
          bartenderMood: 'TIKTOK_DANCE',
          danceUntil: holdUntil,
          waveUntil: Math.max(workingState.waveUntil, holdUntil),
          bartenderSpeech: state.bartenderSpeech
            ? {
                ...state.bartenderSpeech,
                expiresAt: Math.max(state.bartenderSpeech.expiresAt, holdUntil),
              }
            : null,
        },
        effects: {},
      };
    }

    const [nextDance, ...remainingDances] = pendingList;
    const nextDanceUntil = now + nextDance.durationMs;
    const nextState: DrinkBarLiveState = {
      ...workingState,
      pendingDances: remainingDances,
      bartenderMood: 'TIKTOK_DANCE',
      bartenderSpeech: {
        text: nextDance.thanksText,
        expiresAt: nextDanceUntil,
      },
      waveUntil: nextDanceUntil,
      danceUntil: nextDanceUntil,
      danceStartedAt: now,
      danceTier: nextDance.tier,
      danceStyle: nextDance.style,
      danceSource: 'gift',
      lastEventAt: now,
    };

    return {
      state: nextState,
      effects: {
        sfxToPlay: 'dance_jingle',
        burstKind:
          nextDance.tier === 'LARGE' || nextDance.tier === 'SUPER' ? 'signature' : 'topping',
        ttsHint: {
          kind: 'donate',
          nickname: nextDance.nickname,
          danceStyle: nextDance.style,
          tier: nextDance.tier,
          isManual: Boolean(nextDance.isManual),
        },
      },
    };
  }

  if (!workingState.activeDrink) {
    return { state: workingState, effects: {} };
  }

  const waitingCount = workingState.vipQueue.length + workingState.normalQueue.length;
  const isRushActive = waitingCount >= GAMEPLAY_LIMITS.RUSH_QUEUE_THRESHOLD;
  if (!isRushActive) {
    rushStartedAt = 0;
  } else if (rushStartedAt === 0) {
    rushStartedAt = now;
  }

  const isTurboActive = now < (workingState.turboUntil ?? 0);
  const crowdSpeedMultiplier = computeCrowdSpeedMultiplier(waitingCount);
  const effectiveSpeedMultiplier = isTurboActive
    ? crowdSpeedMultiplier * GAMEPLAY_LIMITS.TURBO_BREW_MULTIPLIER
    : crowdSpeedMultiplier;
  const durationSec = Math.max(
    GAMEPLAY_LIMITS.MIN_BREW_DURATION_SEC,
    workingState.config.brewDurationSec
  );

  const s1 = tickSingleStation(
    workingState.activeDrink,
    dtSec,
    effectiveSpeedMultiplier,
    durationSec,
    now
  );

  workingState = {
    ...workingState,
    activeDrink: s1.drink,
    secondaryDrink: null,
    activeSlots: [s1.drink, null],
  };

  let effects: QueueStepSideEffects = {};

  if (s1.mishapStarted && s1.drink?.mishap) {
    effects = {
      sfxToPlay: MISHAP_SFX[s1.drink.mishap.kind],
      ttsHint: {
        kind: 'mishap',
        nickname: s1.drink.user.nickname,
        mishapKind: s1.drink.mishap.kind,
      },
    };
  }

  if (s1.justHit100) {
    const res1 = completeDrinkInSlot(workingState, 1, now);
    workingState = res1.state;
    effects = res1.effects;
  }

  if (s1.finishedShowcase) {
    const before1 = workingState.activeDrink;
    workingState = promoteNextFromQueue(workingState, now);
    if (!before1 && workingState.activeDrink) {
      effects = {
        ...effects,
        sfxToPlay: effects.sfxToPlay ?? 'pour',
        ttsHint: effects.ttsHint ?? {
          kind: 'start_brew',
          nickname: workingState.activeDrink.user.nickname,
          recipeId: workingState.activeDrink.recipeId,
          isHot: isHotDrinkOrder(workingState.activeDrink),
          secretComboName: workingState.activeDrink.secretComboName,
          toppings: workingState.activeDrink.toppings,
        },
      };
    }
  }

  const isDancing = now < workingState.danceUntil;
  const isWaving = now < workingState.waveUntil;
  const isCurrentlyTired = now < (workingState.tiredUntil ?? 0);

  // Trigger occasional rush fatigue when queue stays busy for too long
  if (
    isRushActive &&
    !workingState.config.ordersPaused &&
    !isDancing &&
    !isWaving &&
    !isCurrentlyTired &&
    !effects.ttsHint &&
    rushStartedAt > 0 &&
    now - rushStartedAt >= GAMEPLAY_LIMITS.RUSH_FATIGUE_TRIGGER_MS &&
    now - lastFatigueAt >= GAMEPLAY_LIMITS.RUSH_FATIGUE_COOLDOWN_MS
  ) {
    const rushAction = pickNextRushBanterKind();
    openRecruitmentWindow(now);
    workingState = {
      ...workingState,
      tiredUntil: now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS,
      rushAction,
      bartenderSpeech: {
        text: formatFatigueSpeechBubble(workingState.config.language, rushAction),
        expiresAt: now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS,
      },
    };
    effects = {
      ...effects,
      ttsHint: {
        kind: 'fatigue',
        nickname: '',
        rushAction,
      },
    };
  }

  const isTired = now < (workingState.tiredUntil ?? 0);
  const hasAnyActive = workingState.activeDrink !== null;

  let nextMood = workingState.bartenderMood;
  if (isDancing) {
    nextMood = 'TIKTOK_DANCE';
  } else if (isTired && !isWaving) {
    nextMood = 'TIRED';
  } else if (!isWaving) {
    nextMood = hasAnyActive ? 'BREWING' : 'IDLE';
  }

  return {
    state: {
      ...workingState,
      bartenderMood: nextMood,
    },
    effects,
  };
}
