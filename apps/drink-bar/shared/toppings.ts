import { GAMEPLAY_LIMITS, GIFT_TIER_THRESHOLDS } from './config';
import type { GiftTier, Language, RecipeId, RecipePipelineType, ToppingId } from './types';

export interface ToppingSpec {
  id: ToppingId;
  nameEn: string;
  nameVi: string;
  badgeColor: string;
  layer: 'bottom' | 'mid' | 'wall' | 'top' | 'rim' | 'aura';
  keywords: readonly string[];
}

export const TOPPING_LIST: readonly ToppingSpec[] = [
  {
    id: 'boba_pearls',
    nameEn: 'Boba Pearls',
    nameVi: 'Trân Châu Đen',
    badgeColor: '#EBD6C0',
    layer: 'bottom',
    keywords: ['tran chau den', 'tran chau', 'trân châu đen', 'trân châu', 'boba', 'tc'],
  },
  {
    id: 'jelly_cubes',
    nameEn: 'Fruit Jelly',
    nameVi: 'Thạch Trái Cây',
    badgeColor: '#FFE5C7',
    layer: 'bottom',
    keywords: ['thach trai cay', 'thach dua', 'thach gion', 'thach', 'thạch trái cây', 'thạch dừa', 'thạch giòn', 'thạch', 'jelly'],
  },
  {
    id: 'egg_pudding',
    nameEn: 'Egg Pudding',
    nameVi: 'Pudding Trứng',
    badgeColor: '#FFF1C2',
    layer: 'bottom',
    keywords: ['pudding trung', 'pudding', 'banh flan', 'flan', 'pudding trứng', 'bánh flan'],
  },
  {
    id: 'aloe_chia',
    nameEn: 'Aloe & Chia',
    nameVi: 'Nha Đam & Hạt Chia',
    badgeColor: '#D9F0F6',
    layer: 'mid',
    keywords: ['nha dam hat chia', 'nha dam', 'hat chia', 'nha đam hạt chia', 'nha đam', 'hạt chia', 'aloe', 'chia'],
  },
  {
    id: 'choco_drizzle',
    nameEn: 'Choco Drizzle',
    nameVi: 'Sốt Socola',
    badgeColor: '#E2C7B8',
    layer: 'wall',
    keywords: [
      'sot socola',
      'sot chocolate',
      'sot choco',
      'sot cacao',
      'sốt socola',
      'sốt chocolate',
      'sốt cacao',
      'drizzle',
    ],
  },
  {
    id: 'cream_swirl',
    nameEn: 'Cream Cheese',
    nameVi: 'Kem Cheese',
    badgeColor: '#FFF4D6',
    layer: 'top',
    keywords: ['kem cheese', 'kem muoi', 'kem beo', 'kem bot', 'kem xoay', 'macchiato', 'kem muối', 'kem béo', 'kem bọt', 'kem xoáy', 'kem'],
  },
  {
    id: 'fruit_slice',
    nameEn: 'Fresh Fruit',
    nameVi: 'Lát Trái Cây',
    badgeColor: '#FFE1C6',
    layer: 'rim',
    keywords: ['lat trai cay', 'trai cay', 'lat cam', 'dao mieng', 'mieng dao', 'lát trái cây', 'trái cây', 'lát cam', 'đào miếng', 'miếng đào'],
  },
  {
    id: 'sparkle_aura',
    nameEn: 'Sparkle Aura',
    nameVi: 'Ánh Kim Tuyến VIP',
    badgeColor: '#FFE8A3',
    layer: 'aura',
    keywords: ['kim tuyen', 'kim tuyến', 'lap lanh', 'lấp lánh', 'sparkle'],
  },
] as const;

export const TOPPING_MAP: Record<ToppingId, ToppingSpec> = {
  boba_pearls: TOPPING_LIST[0],
  jelly_cubes: TOPPING_LIST[1],
  egg_pudding: TOPPING_LIST[2],
  aloe_chia: TOPPING_LIST[3],
  choco_drizzle: TOPPING_LIST[4],
  cream_swirl: TOPPING_LIST[5],
  fruit_slice: TOPPING_LIST[6],
  sparkle_aura: TOPPING_LIST[7],
};

export interface SecretComboDefinition {
  id: string;
  recipeId: RecipeId;
  requiredToppings: readonly ToppingId[];
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
}

export const SECRET_COMBOS: readonly SecretComboDefinition[] = [
  {
    id: 'coffee_salt_cream',
    recipeId: 'coffee_milk',
    requiredToppings: ['cream_swirl'],
    nameVi: 'Cà Phê Kem Muối',
    nameEn: 'Salted Cream Coffee',
    descVi: 'Cà phê thơm đậm đà hòa quyện lớp kem muối béo ngậy',
    descEn: 'Rich Vietnamese coffee topped with savory salted cream foam',
  },
  {
    id: 'matcha_macchiato',
    recipeId: 'matcha',
    requiredToppings: ['cream_swirl'],
    nameVi: 'Matcha Macchiato',
    nameEn: 'Matcha Macchiato',
    descVi: 'Matcha thơm bùi kết hợp lớp kem cheese mềm mịn',
    descEn: 'Aromatic green tea latte with thick cream cheese foam',
  },
  {
    id: 'thai_tea_full_topping',
    recipeId: 'thai_tea',
    requiredToppings: ['boba_pearls', 'egg_pudding'],
    nameVi: 'Trà Sữa Full Topping',
    nameEn: 'Deluxe Milk Tea',
    descVi: 'Trà sữa truyền thống kèm trân châu đen và pudding trứng',
    descEn: 'Classic milk tea with chewy boba pearls & silky egg pudding',
  },
  {
    id: 'peach_tea_crispy_jelly',
    recipeId: 'peach_tea',
    requiredToppings: ['jelly_cubes', 'fruit_slice'],
    nameVi: 'Trà Đào Thạch Giòn',
    nameEn: 'Crispy Jelly Peach Tea',
    descVi: 'Trà đào thơm ngát với thạch giòn sần sật và lát đào tươi',
    descEn: 'Refreshing peach tea with chewy fruit jelly & fresh peach slice',
  },
  {
    id: 'cacao_choco_cream',
    recipeId: 'cacao',
    requiredToppings: ['choco_drizzle', 'cream_swirl'],
    nameVi: 'Cacao Kem Socola',
    nameEn: 'Choco Cream Cacao',
    descVi: 'Cacao nguyên chất béo ngậy sốt socola và kem bọt',
    descEn: 'Pure iced cocoa with rich chocolate drizzle & cream swirl',
  },
];

export function resolveSecretCombo(
  recipeId: RecipeId,
  toppings: readonly ToppingId[]
): SecretComboDefinition | null {
  for (const combo of SECRET_COMBOS) {
    if (combo.recipeId !== recipeId) continue;
    const hasAll = combo.requiredToppings.every((req) => toppings.includes(req));
    if (hasAll) {
      return combo;
    }
  }
  return null;
}

export function resolveSecretComboName(
  recipeId: RecipeId,
  toppings: readonly ToppingId[],
  language: Language
): string | null {
  const combo = resolveSecretCombo(recipeId, toppings);
  if (!combo) return null;
  return language === 'EN' ? combo.nameEn : combo.nameVi;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd');
}

interface CompiledToppingKeyword {
  normKw: string;
  toppingId: ToppingId;
}

const TOPPING_NEGATION_PREFIX =
  '(?:khong|ko|k|kg|no|without)(?:\\s+(?:lay|them|bo|cho|can))?';

const COMPILED_TOPPING_KEYWORDS: readonly CompiledToppingKeyword[] = (() => {
  const list: CompiledToppingKeyword[] = [];
  const seen = new Set<string>();
  for (const spec of TOPPING_LIST) {
    if (spec.id === 'sparkle_aura') continue; // Sparkle aura is reserved for VIP/Gift
    for (const kw of spec.keywords) {
      const normKw = stripAccents(kw.toLowerCase().trim()).replace(/\s+/g, ' ');
      if (!normKw || seen.has(normKw)) continue;
      seen.add(normKw);
      list.push({ normKw, toppingId: spec.id });
    }
  }
  // Sort longest keyword first to match compound phrases before substrings
  list.sort((a, b) => b.normKw.length - a.normKw.length);
  return list;
})();

export function parseToppingsFromSegment(normalizedText: string): {
  toppings: ToppingId[];
  strippedText: string;
} {
  const found: ToppingId[] = [];
  let workingText = normalizedText;

  for (const item of COMPILED_TOPPING_KEYWORDS) {
    const escapedKw = escapeRegex(item.normKw);
    const negatedPattern = new RegExp(
      `(^|[^a-z])${TOPPING_NEGATION_PREFIX}\\s+${escapedKw}(?=[^a-z]|$)`,
      'gi'
    );
    if (negatedPattern.test(workingText)) {
      workingText = workingText.replace(negatedPattern, '$1 ').replace(/\s+/g, ' ');
    }

    const positivePattern = new RegExp(`(^|[^a-z])${escapedKw}(?=[^a-z]|$)`, 'gi');
    if (positivePattern.test(workingText)) {
      if (
        found.length < GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP &&
        !found.includes(item.toppingId)
      ) {
        found.push(item.toppingId);
      }
      // Always strip matched topping keywords (even beyond max cap) so leftover tokens never trigger false drinks
      workingText = workingText.replace(positivePattern, '$1 ').replace(/\s+/g, ' ');
    }
  }

  return {
    toppings: found,
    strippedText: workingText.trim(),
  };
}

export const BASIC_TOPPING_ROTATION: readonly ToppingId[] = [
  'boba_pearls',
  'egg_pudding',
  'jelly_cubes',
  'cream_swirl',
];

export const MATCHA_TOPPING_ROTATION: readonly ToppingId[] = [
  'cream_swirl',
  'egg_pudding',
  'choco_drizzle',
  'sparkle_aura',
];

export const GLOW_LAYER_TOPPINGS: readonly ToppingId[] = [
  'cream_swirl',
  'egg_pudding',
  'fruit_slice',
  'sparkle_aura',
];

export const SIGNATURE_TOPPINGS: readonly ToppingId[] = [
  'boba_pearls',
  'egg_pudding',
  'cream_swirl',
  'sparkle_aura',
];

export const CITRUS_TOPPING_ROTATION: readonly ToppingId[] = [
  'fruit_slice',
  'jelly_cubes',
  'aloe_chia',
  'sparkle_aura',
];

export function resolveGiftTier(coins: number): GiftTier {
  if (coins >= GIFT_TIER_THRESHOLDS.SUPER_MIN) {
    return 'SUPER';
  }
  if (coins >= GIFT_TIER_THRESHOLDS.LARGE_MIN) {
    return 'LARGE';
  }
  if (coins >= GIFT_TIER_THRESHOLDS.MEDIUM_MIN) {
    return 'MEDIUM';
  }
  return 'SMALL';
}

export function getToppingLabel(toppingId: ToppingId, language: Language): string {
  const spec = TOPPING_MAP[toppingId];
  return language === 'EN' ? spec.nameEn : spec.nameVi;
}

export function mergeUniqueToppings(
  current: readonly ToppingId[],
  additions: readonly ToppingId[]
): ToppingId[] {
  const seen = new Set<ToppingId>(current);
  for (const item of additions) {
    seen.add(item);
  }
  return Array.from(seen);
}

const RECIPE_PIPELINE_MAP: Record<RecipeId, RecipePipelineType> = {
  coffee_black: 'coffee',
  coffee_milk: 'coffee',
  bac_xiu: 'coffee',
  coffee_salt: 'coffee',
  cacao: 'cacao',
  coconut_coffee: 'coffee',
  thai_tea: 'milktea_boba',
  matcha: 'matcha',
  thai_green_tea: 'milktea_boba',
  taro_milk_tea: 'milktea_boba',
  brown_sugar_milk: 'milktea_boba',
  strawberry_milk_tea: 'milktea_boba',
  peach_tea: 'fruit_tea',
  lime_tea: 'fruit_tea',
  strawberry_tea: 'fruit_tea',
  lychee_tea: 'fruit_tea',
  berry_soda: 'soda',
  passion_soda: 'soda',
  blue_citrus: 'juice_smoothie',
  watermelon_juice: 'juice_smoothie',
  avocado_smoothie: 'juice_smoothie',
  strawberry_smoothie: 'juice_smoothie',
  mango_smoothie: 'juice_smoothie',
  guava_juice: 'juice_smoothie',
};

const PIPELINE_TOPPING_POOL_MAP: Record<RecipePipelineType, readonly ToppingId[]> = {
  matcha: MATCHA_TOPPING_ROTATION,
  milktea_boba: BASIC_TOPPING_ROTATION,
  fruit_tea: CITRUS_TOPPING_ROTATION,
  coffee: MATCHA_TOPPING_ROTATION,
  cacao: MATCHA_TOPPING_ROTATION,
  soda: CITRUS_TOPPING_ROTATION,
  juice_smoothie: CITRUS_TOPPING_ROTATION,
};

export function pickNextMissingTopping(
  current: readonly ToppingId[],
  pool: readonly ToppingId[] = BASIC_TOPPING_ROTATION,
  recipeId?: RecipeId
): ToppingId {
  const pipeline = recipeId ? RECIPE_PIPELINE_MAP[recipeId] : undefined;
  const activePool = (pipeline && PIPELINE_TOPPING_POOL_MAP[pipeline]) || pool;
  for (const candidate of activePool) {
    if (!current.includes(candidate)) {
      return candidate;
    }
  }
  if (!current.includes('sparkle_aura')) {
    return 'sparkle_aura';
  }
  return activePool[current.length % activePool.length];
}
