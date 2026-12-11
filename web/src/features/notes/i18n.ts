import { i18n } from '../../lib/i18n'
import enNotes from '../../lib/i18n/locales/en/notes.json'
import viNotes from '../../lib/i18n/locales/vi/notes.json'

/** The `notes` namespace: the private notes' strings (T-M3.5, frontend-architecture §4). */
export const notesResources = { vi: { notes: viNotes }, en: { notes: enNotes } } as const

/** Registers the namespace when a notes module is evaluated, as `lessons` does. */
for (const [lng, bundles] of Object.entries(notesResources)) {
  if (!i18n.hasResourceBundle(lng, 'notes')) i18n.addResourceBundle(lng, 'notes', bundles.notes)
}
