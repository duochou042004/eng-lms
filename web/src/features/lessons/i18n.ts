import { i18n } from '../../lib/i18n'
import enLessons from '../../lib/i18n/locales/en/lessons.json'
import viLessons from '../../lib/i18n/locales/vi/lessons.json'

/** The `lessons` namespace: the Schedule and lesson pages' strings (frontend-architecture §4). */
export const lessonsResources = { vi: { lessons: viLessons }, en: { lessons: enLessons } } as const

/** Registers the namespace when a lessons page module is evaluated (each page imports this file), as `students` does. */
for (const [lng, bundles] of Object.entries(lessonsResources)) {
  if (!i18n.hasResourceBundle(lng, 'lessons')) i18n.addResourceBundle(lng, 'lessons', bundles.lessons)
}
