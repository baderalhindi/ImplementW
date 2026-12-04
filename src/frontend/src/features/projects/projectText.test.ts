import { describe, expect, test } from 'vitest';

import { projectTitle, textIn, textLanguage, titleLanguage } from './projectText.ts';

// 4 Dec 2026: a text is shown in the interface language — in English its English version, else the text as entered.

const arabic = { text: 'طريق الساحل', language: 'AR' };

describe('A text in the interface language', () => {
  test('English shows the English version, Arabic the text as entered', () => {
    expect(textIn('en', arabic, 'Coastal road')).toBe('Coastal road');
    expect(textIn('ar', arabic, 'Coastal road')).toBe('طريق الساحل');
  });

  test('without an English version both show the text; without a text both show the English', () => {
    expect(textIn('en', arabic, null)).toBe('طريق الساحل');
    expect(textIn('ar', null, 'Coastal road')).toBe('Coastal road');
    expect(textIn('en', null, '')).toBeNull();
  });

  test("a project's name follows the same rule", () => {
    expect(projectTitle({ title: arabic, titleEn: 'Coastal road' }, 'en')).toBe('Coastal road');
    expect(projectTitle({ title: arabic }, 'en')).toBe('طريق الساحل');
  });

  test('the lang attribute names the language of the text shown', () => {
    expect(titleLanguage({ title: arabic, titleEn: 'Coastal road' }, 'en')).toBe('en');
    expect(titleLanguage({ title: arabic, titleEn: 'Coastal road' }, 'ar')).toBe('ar');
    expect(titleLanguage({ title: arabic }, 'en')).toBe('ar');
    expect(textLanguage('ar', null, 'Coastal road')).toBe('en');
    expect(textLanguage('en', null, null)).toBeUndefined();
  });
});
