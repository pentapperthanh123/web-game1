import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  TTS_SAFETY_LIMITS,
  TTS_VIOLATION,
  normalizeForCheck,
  sanitizeDisplayName,
  validateTtsText,
} from './ttsSafetyFilter.js';

const FALLBACK = TTS_SAFETY_LIMITS.NAME_FALLBACK;

describe('normalizeForCheck', () => {
  it('folds accents, leetspeak, separators and repeats', () => {
    assert.ok(normalizeForCheck('Đ.M').foldedTokens.includes('dm'));
    assert.ok(normalizeForCheck('c_a_c').foldedTokens.includes('cac'));
    assert.equal(normalizeForCheck('z.a.l.0').foldedCompact, 'zalo');
    assert.equal(normalizeForCheck('loooooon').foldedCompact, 'lon');
    assert.equal(normalizeForCheck('duuuuuu').foldedCompact, 'du');
  });
});

describe('sanitizeDisplayName', () => {
  const cleanNames: [string, string][] = [
    ['Minh Anh 🌸', 'Minh Anh'],
    ['Hoàng Phúc', 'Hoàng Phúc'],
    ['Đức Long', 'Đức Long'],
    ['Linh', 'Linh'],
    ['Ngủ Ngon', 'Ngủ Ngon'],
    ['Nhân Tín', 'Nhân Tín'],
    ['Bánh Cho Em', 'Bánh Cho Em'],
    ['Killua', 'Killua'],
    ['Trần_Thị.Lan', 'Trần Thị Lan'],
  ];
  for (const [raw, expected] of cleanNames) {
    it(`keeps the clean name "${raw}"`, () => assert.equal(sanitizeDisplayName(raw), expected));
  }

  const evasiveNames = [
    'd.m.bạn',
    '0987.654.321',
    'shop_z.a.l.o',
    'user918273645',
    'nguu_vl',
    'shopzalo',
    'Sh0pee Sale',
    'thằng chó',
    'vcl123',
    'không chín tám bảy sáu năm bốn',
    'kubet88',
    'f u c k',
    'ib mình nha',
  ];
  for (const raw of evasiveNames) {
    it(`replaces the evasive name "${raw}"`, () => assert.equal(sanitizeDisplayName(raw), FALLBACK));
  }

  it('replaces unreadable names', () => {
    assert.equal(sanitizeDisplayName('83920194'), FALLBACK);
    assert.equal(sanitizeDisplayName('🌸🌸🌸✨✨ A'), FALLBACK);
    assert.equal(sanitizeDisplayName('abcdefghijklmnopqrstuvwxyzabc'), FALLBACK);
    assert.equal(sanitizeDisplayName('   '), FALLBACK);
  });

  it('shortens long clean names to the first words', () => {
    assert.equal(sanitizeDisplayName('Nguyễn Thị Minh Khai Phương'), 'Nguyễn Thị Minh Khai');
  });

  it('uses the given fallback', () => {
    assert.equal(sanitizeDisplayName('zalo 0912345678', 'friend'), 'friend');
  });
});

describe('validateTtsText', () => {
  const blocked: [string, string][] = [
    ['liên hệ 0912.345.678 nha', TTS_VIOLATION.CONTACT],
    ['ib zalo mình nhé', TTS_VIOLATION.OFF_PLATFORM],
    ['đm con này', TTS_VIOLATION.PROFANITY],
    ['mua ngoài rẻ hơn', TTS_VIOLATION.OFF_PLATFORM_TRADE],
    ['vào shopee mua đi', TTS_VIOLATION.OFF_PLATFORM],
    ['xem tại abc.vn', TTS_VIOLATION.CONTACT],
    ['mày ngu quá', TTS_VIOLATION.HARASSMENT],
  ];
  for (const [text, reason] of blocked) {
    it(`blocks "${text}"`, () => assert.deepEqual(validateTtsText(text), { allowed: false, cleanedText: '', reason }));
  }

  it('allows a normal order and strips emoji', () => {
    assert.deepEqual(validateTtsText('cho em 1 trà sữa ít đường 🧋'), {
      allowed: true,
      cleanedText: 'cho em 1 trà sữa ít đường',
    });
  });

  it('keeps ordinary words that look like blocked ones', () => {
    for (const text of ['ngủ ngon nha', 'một lon nước ngọt', 'ok. me too', 'cho mình ly cà phê']) {
      assert.equal(validateTtsText(text).allowed, true, text);
    }
  });

  it('caps the spoken text at a word boundary', () => {
    const verdict = validateTtsText('quán ơi '.repeat(20));
    assert.equal(verdict.allowed, true);
    assert.ok(Array.from(verdict.cleanedText).length <= TTS_SAFETY_LIMITS.CHAT_MAX_CHARS);
    assert.ok(verdict.cleanedText.endsWith('ơi'));
  });

  it('rejects text with nothing speakable', () => {
    assert.equal(validateTtsText('🌸🌸').reason, TTS_VIOLATION.EMPTY);
  });
});
