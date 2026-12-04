import { describe, expect, test } from 'vitest';

import { personNameIn } from './namesApi.ts';

// 4 Dec 2026: a person is named in the interface language — in English their English full name, else the display name.

describe('A person in the interface language', () => {
  const sara = { displayName: 'سارة أحمد', displayNameEn: 'Sara Ahmed' };

  test('English shows the English full name, Arabic the display name', () => {
    expect(personNameIn(sara, 'en')).toBe('Sara Ahmed');
    expect(personNameIn(sara, 'ar')).toBe('سارة أحمد');
  });

  test('without an English full name both show the display name', () => {
    expect(personNameIn({ displayName: 'سارة أحمد', displayNameEn: null }, 'en')).toBe('سارة أحمد');
    expect(personNameIn({ displayName: 'سارة أحمد' }, 'en')).toBe('سارة أحمد');
  });
});
