/**
 * Built-in TTS safety word lists, grouped by TikTok LIVE policy risk.
 *
 * Isomorphic: no Node/DOM imports. The server imports it directly; the drink-bar apps
 * import it through the `@tts-safety` alias. Add new words to the right group only.
 *
 * Each group has three lists:
 * - `folded`: compared after accent stripping + leetspeak folding + repeat squashing, so
 *   "Z.a.l.0", "f u c k" and "shoppeeee" are caught. Use for words whose accent-free form
 *   is never an ordinary Vietnamese word.
 * - `exact`: compared with accents kept, because the accent-free form is a normal word:
 *   "chó" (dog-insult) vs "cho" (for), "lồn" vs "lon" (can), "ngu" (stupid) vs "ngủ" (sleep).
 * - `anywhere`: folded short words so distinctive they also match inside other text
 *   ("shopzalo", "fuckboy"), unlike ordinary short terms.
 *
 * Matching (see ttsSafetyFilter.ts): a term of at most SHORT_TERM_MAX_CHARS characters
 * must equal a whole word ("dm", "vl", "ib"), so names like "Long", "Linh", "Đức" stay safe;
 * longer terms match anywhere in the text with separators removed ("shop_z.a.l.o").
 */

export const TTS_VIOLATION = {
  PROFANITY: 'profanity',
  HARASSMENT: 'harassment',
  OFF_PLATFORM: 'off_platform',
  OFF_PLATFORM_TRADE: 'off_platform_trade',
  CONTACT: 'contact',
  GAMBLING: 'gambling',
  ADULT: 'adult',
  DRUGS: 'drugs',
  IMPERSONATION: 'impersonation',
  UNREADABLE: 'unreadable',
  EMPTY: 'empty',
} as const;

export type TtsViolation = (typeof TTS_VIOLATION)[keyof typeof TTS_VIOLATION];

export interface TtsTermGroup {
  violation: TtsViolation;
  folded: readonly string[];
  exact: readonly string[];
  anywhere?: readonly string[];
}

/** Terms up to this many characters must match a whole word, never a substring. */
export const SHORT_TERM_MAX_CHARS = 4;

export const TTS_TERM_GROUPS: readonly TtsTermGroup[] = [
  {
    violation: TTS_VIOLATION.PROFANITY,
    folded: [
      'dm', 'dmm', 'dcm', 'dkm', 'dcmm', 'clmm', 'vcl', 'vkl', 'vl', 'cc', 'cl', 'dit', 'ditme',
      'duma', 'dume', 'dauma', 'vailon', 'fuck', 'fck', 'fuk', 'wtf', 'shit', 'bitch', 'dick', 'cunt',
      'asshole', 'ass', 'bastard', 'motherfucker', 'slut', 'whore', 'pussy',
    ],
    exact: ['đĩ', 'lồn', 'cặc', 'buồi', 'địt', 'đụ', 'đéo', 'đm', 'đmm', 'đcm', 'đkm', 'đụmẹ', 'vãilồn'],
    anywhere: ['fuck', 'shit', 'vcl', 'clmm'],
  },
  {
    violation: TTS_VIOLATION.HARASSMENT,
    folded: [
      'occho', 'sucvat', 'thangcho', 'concho', 'chochet', 'khonnan', 'memay', 'bomay', 'conmemay',
      'kill', 'die', 'killyou', 'ngudot', 'faggot', 'nigger', 'nigga', 'retard', 'beodu',
      'xaule', 'matlon',
    ],
    exact: ['chó', 'ngu', 'đần', 'óc chó', 'súc vật', 'khốn nạn', 'mẹ mày', 'bố mày', 'thằng chó', 'con chó', 'béo ú'],
  },
  {
    violation: TTS_VIOLATION.OFF_PLATFORM,
    folded: [
      'zalo', 'zl', 'facebook', 'fb', 'phobo', 'shopee', 'shoppe', 'lazada', 'tiki', 'telegram', 'tele',
      'instagram', 'insta', 'ig', 'youtube', 'ytb', 'sendo', 'wechat', 'whatsapp', 'amazon', 'ebay',
      'messenger', 'douyin',
    ],
    exact: ['phở bò'],
    anywhere: ['zalo'],
  },
  {
    violation: TTS_VIOLATION.OFF_PLATFORM_TRADE,
    folded: [
      'inbox', 'ib', 'ck', 'stk', 'chuyen khoan', 'mua ngoai', 'web', 'website', 'link',
      'http', 'https', 'www', 'sdt', 'hotline', 'so tai khoan',
    ],
    exact: ['nhắn tin'], // folded "nhantin" would hit the name "Nhân Tín"
  },
  {
    violation: TTS_VIOLATION.GAMBLING,
    folded: [
      'kubet', 'thabet', 'sunwin', 'go88', 'sin88', 'rikvip', 'nagavip', 'socvip', '789club', 'b52club',
      'bet168', 'fb88', 'w88', '188bet', 'm88', 'jun88', 'new88', 'shbet', 'hi88', 'bk8', 'dafabet',
      'taixiu', 'danhbac', 'soicau', 'nhacai', 'casino', 'gambling', 'betting', 'luadao', 'kiemtienonline',
      'cobac', 'keobong', 'nohu', 'banca', 'cado', 'lode',
    ],
    exact: ['tài xỉu', 'bắn cá', 'đánh bạc', 'cá độ', 'lô đề', 'soi cầu', 'nhà cái', 'lừa đảo'],
  },
  {
    violation: TTS_VIOLATION.ADULT,
    folded: [
      'sex', 'xxx', 'porn', 'gaigoi', 'chatsex', 'showhang', 'phimsex', 'kichduc', 'baocaosu', 'damdang',
      'thudam', 'loclip', 'sugarbaby', 'sugardaddy', 'sextoy',
    ],
    exact: ['gái gọi', 'kích dục'],
    anywhere: ['porn'],
  },
  {
    violation: TTS_VIOLATION.DRUGS,
    folded: ['matuy', 'cansa', 'thuocphien', 'bongcuoi', 'hangtrang', 'suicide', 'tutu'],
    exact: ['ma túy', 'cần sa', 'thuốc phiện', 'bóng cười', 'tự tử'],
  },
  {
    violation: TTS_VIOLATION.IMPERSONATION,
    folded: ['admin', 'tiktok', 'tiktokshop', 'ttshop', 'bytedance', 'quantri', 'moderator'],
    exact: ['quản trị'],
  },
];

/** Spelled-out digits: 7+ in a row ("không chín một hai...") is a phone number read aloud. */
export const SPOKEN_DIGIT_WORDS: readonly string[] = [
  'khong', 'mot', 'hai', 'ba', 'bon', 'tu', 'nam', 'lam', 'sau', 'bay', 'tam', 'chin', 'linh',
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
];
