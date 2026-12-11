/** The note body's limit (design §5: 1–10,000 characters, counted in code points like validation-rules). */
export const NOTE_MAX = 10_000
/** Each note's Edit button: a focus target (after a delete, a save, "Load more"). */
export const editButtonId = (id: string) => `note-edit-${id}`
export const pinButtonId = (id: string) => `note-pin-${id}`
/** The new note's field: the header's Add note focuses it. */
export const NEW_NOTE_ID = 'note-new-body'
