import { type Language } from '@/shared/i18n/i18n.ts';

import { type NarrativeText } from './api/types.ts';

/**
 * A text as a screen in `language` shows it (4 Dec 2026): in English its English version when there is one, else the text as entered; in Arabic
 * the text as entered, else its English version.
 */
export function textIn(
  language: Language,
  text: NarrativeText | null | undefined,
  english: string | null | undefined,
): string | null {
  if (language === 'en' && english) {
    return english;
  }
  if (text) {
    return text.text;
  }
  return english === '' || english === undefined ? null : english;
}

/** A project's name in `language`. */
export function projectTitle(
  project: { title: NarrativeText; titleEn?: string | null | undefined },
  language: Language,
): string {
  return textIn(language, project.title, project.titleEn) ?? '';
}

/** The language of the name `projectTitle` shows, for its `lang` attribute. */
export function projectTitleLanguage(
  project: { title: NarrativeText; titleEn?: string | null | undefined },
  language: Language,
): string {
  return language === 'en' && project.titleEn ? 'en' : project.title.language.toLowerCase();
}
