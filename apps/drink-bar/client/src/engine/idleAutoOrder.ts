import { DEMO_BOT_NAMES, IDLE_AUTO_ORDER_RULES } from '@shared/config';
import { isRecipeAvailable } from '@shared/inventory';
import { MENU_RECIPE_LIST, type DrinkRecipe } from '@shared/recipes';
import { TOPPING_LIST, type ToppingSpec } from '@shared/toppings';
import type { DrinkInventoryMap, Language, RecipeId, ViewerProfile } from '@shared/types';

export interface IdleVirtualOrder {
  user: ViewerProfile;
  text: string;
}

export interface IdleAutoOrderContext {
  enabled: boolean;
  ordersPaused: boolean;
  isBarEmpty: boolean;
  isDancing: boolean;
  isDeferredToPeer: boolean;
  language: Language;
  inventory: DrinkInventoryMap;
  unlimitedInventory: boolean;
}

const MODIFIER_PHRASES_VI: readonly string[] = ['ít đá', 'ít đường', 'nhiều đá'];
const MODIFIER_PHRASES_VI_WITH_NO_ICE: readonly string[] = [
  'ít đá',
  'ít đường',
  'nhiều đá',
  'không đá',
];
const MODIFIER_PHRASES_EN: readonly string[] = ['less ice', 'less sugar', 'extra ice'];
const MODIFIER_PHRASES_EN_WITH_NO_ICE: readonly string[] = [
  'less ice',
  'less sugar',
  'extra ice',
  'no ice',
];

const NO_ICE_EXCLUDED_PIPELINES = new Set<DrinkRecipe['recipeType']>(['soda', 'juice_smoothie']);
const TOPPING_FRIENDLY_PIPELINES = new Set<DrinkRecipe['recipeType']>([
  'milktea_boba',
  'matcha',
  'fruit_tea',
  'coffee',
  'cacao',
]);

function rollBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickRandomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function buildVirtualAvatarUrl(seed: string): string {
  return `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(seed)}&backgroundColor=${IDLE_AUTO_ORDER_RULES.AVATAR_BG_LIST}`;
}

function pickModifierPhrase(recipe: DrinkRecipe, language: Language): string {
  const allowNoIce = !NO_ICE_EXCLUDED_PIPELINES.has(recipe.recipeType);
  if (language === 'EN') {
    const pool = allowNoIce ? MODIFIER_PHRASES_EN_WITH_NO_ICE : MODIFIER_PHRASES_EN;
    return pickRandomItem(pool);
  }
  const pool = allowNoIce ? MODIFIER_PHRASES_VI_WITH_NO_ICE : MODIFIER_PHRASES_VI;
  return pickRandomItem(pool);
}

const TOPPING_KEYWORD_EN_MAP: Readonly<Partial<Record<ToppingSpec['id'], string>>> = {
  boba_pearls: 'boba',
  white_pearls: 'white pearl',
  golden_pearls: 'golden pearl',
  pudding_jelly: 'pudding',
  egg_pudding: 'flan',
};

function pickToppingKeyword(recipe: DrinkRecipe, language: Language): string | null {
  if (!TOPPING_FRIENDLY_PIPELINES.has(recipe.recipeType)) {
    return null;
  }
  const candidates: ToppingSpec[] = TOPPING_LIST.filter((topping) => {
    if (topping.id === 'boba_pearls' && recipe.hasBoba) {
      return false;
    }
    if (topping.id === 'coffee_jelly' && (recipe.recipeType === 'fruit_tea' || language === 'EN')) {
      return false;
    }
    return true;
  });
  if (candidates.length === 0) {
    return null;
  }
  const picked = pickRandomItem(candidates);
  if (language === 'EN') {
    return TOPPING_KEYWORD_EN_MAP[picked.id] ?? picked.keywords[0];
  }
  return picked.nameVi.toLowerCase();
}

/**
 * Tracks empty-bar silence and spawns a single realistic virtual guest order
 * after a randomized 10–15s quiet window. Allocates nothing on idle ticks.
 */
export class IdleAutoOrderDirector {
  private quietElapsedSec = 0;
  private targetIdleSec = rollBetween(
    IDLE_AUTO_ORDER_RULES.MIN_IDLE_SEC,
    IDLE_AUTO_ORDER_RULES.MAX_IDLE_SEC
  );
  private wasEnabled = false;
  private lastGuestName = '';
  private guestSeq = 0;
  private readonly recentRecipeIds: RecipeId[] = [];

  public reset(): void {
    this.quietElapsedSec = 0;
    this.targetIdleSec = rollBetween(
      IDLE_AUTO_ORDER_RULES.MIN_IDLE_SEC,
      IDLE_AUTO_ORDER_RULES.MAX_IDLE_SEC
    );
  }

  public step(dtSec: number, ctx: IdleAutoOrderContext): IdleVirtualOrder | null {
    const justEnabled = ctx.enabled && !this.wasEnabled;
    this.wasEnabled = ctx.enabled;

    const canCountQuiet =
      ctx.enabled &&
      !ctx.ordersPaused &&
      ctx.isBarEmpty &&
      !ctx.isDancing &&
      !ctx.isDeferredToPeer;

    if (!canCountQuiet) {
      if (this.quietElapsedSec > 0) {
        this.reset();
      }
      return null;
    }

    if (justEnabled) {
      this.quietElapsedSec = 0;
      this.targetIdleSec = IDLE_AUTO_ORDER_RULES.INITIAL_TRIGGER_SEC;
    }

    this.quietElapsedSec += dtSec;
    if (this.quietElapsedSec < this.targetIdleSec) {
      return null;
    }

    this.reset();
    return this.buildVirtualOrder(ctx.language, ctx.inventory, ctx.unlimitedInventory);
  }

  private buildVirtualOrder(
    language: Language,
    inventory: DrinkInventoryMap,
    unlimitedInventory: boolean
  ): IdleVirtualOrder | null {
    const recipe = this.pickRecipe(inventory, unlimitedInventory);
    if (!recipe) {
      return null;
    }

    const user = this.buildGuestProfile();
    const parts: string[] = [recipe.botKeyword];

    if (Math.random() < IDLE_AUTO_ORDER_RULES.TOPPING_CHANCE) {
      const toppingPhrase = pickToppingKeyword(recipe, language);
      if (toppingPhrase) {
        parts.push(toppingPhrase);
      }
    }

    if (Math.random() < IDLE_AUTO_ORDER_RULES.MODIFIER_CHANCE) {
      parts.push(pickModifierPhrase(recipe, language));
    }

    return {
      user,
      text: parts.join(' '),
    };
  }

  private pickRecipe(
    inventory: DrinkInventoryMap,
    unlimitedInventory: boolean
  ): DrinkRecipe | null {
    const available = unlimitedInventory
      ? MENU_RECIPE_LIST
      : MENU_RECIPE_LIST.filter((recipe) => isRecipeAvailable(inventory, recipe.id));

    if (available.length === 0) {
      return null;
    }

    const freshPool = available.filter((recipe) => !this.recentRecipeIds.includes(recipe.id));
    const pool = freshPool.length > 0 ? freshPool : available;
    const picked = pickRandomItem(pool);

    this.recentRecipeIds.push(picked.id);
    if (this.recentRecipeIds.length > IDLE_AUTO_ORDER_RULES.RECENT_RECIPE_MEMORY) {
      this.recentRecipeIds.shift();
    }
    return picked;
  }

  private buildGuestProfile(): ViewerProfile {
    const namePool =
      DEMO_BOT_NAMES.length > 1
        ? DEMO_BOT_NAMES.filter((name) => name !== this.lastGuestName)
        : DEMO_BOT_NAMES;
    const name = pickRandomItem(namePool);
    this.lastGuestName = name;

    const suffix = Math.floor(10 + Math.random() * 89);
    const nickname = `${name} ${suffix}`;
    this.guestSeq += 1;
    const slug = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    return {
      id: `${IDLE_AUTO_ORDER_RULES.USER_ID_PREFIX}${slug}_${suffix}_${this.guestSeq}`,
      nickname,
      avatarUrl: buildVirtualAvatarUrl(nickname),
    };
  }
}
