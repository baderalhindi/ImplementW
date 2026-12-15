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

/** The language of the text `textIn` shows, for a `lang` attribute: English when it shows the English version, else the text's own. */
export function textLanguage(
  language: Language,
  text: NarrativeText | null | undefined,
  english: string | null | undefined,
): string | undefined {
  if ((language === 'en' && english) || !text) {
    return english ? 'en' : undefined;
  }
  return text.language.toLowerCase();
}

/** A record with a title and its English version: a project, a risk, an issue or challenge, a task. */
export interface TitledRecord {
  title: NarrativeText;
  titleEn?: string | null | undefined;
}

/** A record's title in `language`. */
export function titleIn(record: TitledRecord, language: Language): string {
  return textIn(language, record.title, record.titleEn) ?? '';
}

/** The language of the title `titleIn` shows, for its `lang` attribute. */
export function titleLanguage(record: TitledRecord, language: Language): string {
  return (
    textLanguage(language, record.title, record.titleEn) ?? record.title.language.toLowerCase()
  );
}

/** A project's name in `language`. */
export const projectTitle = titleIn;

/** The language of the name `projectTitle` shows, for its `lang` attribute. */
export const projectTitleLanguage = titleLanguage;
