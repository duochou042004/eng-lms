import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useOutletContext } from 'react-router'
import { formatDate } from '../../../lib/time'
import { Button, DescriptionList, toast } from '../../../ui'
import type { Student } from '../api/students'
import { useSessionTimeZone } from '../api/tutorSession'
import { AccountSection } from '../components/AccountSection'
import { ContactValue } from '../components/ContactValue'
import type { CardCredentials } from '../components/CredentialsCard'
import { GuardiansSection, type OpenForm } from '../components/GuardiansSection'
import { LearningProfileSection } from '../components/LearningProfileSection'
import { ProfileForm } from '../components/ProfileForm'
import styles from '../components/Students.module.css'
import '../i18n'

const EDIT_ID = 'workspace-edit-profile'
/** The tab's heading: route focus moves here after a tab switch (T-M3.5 UI rules). */
export const PROFILE_HEADING_ID = 'workspace-personal'

/** What the workspace layout hands its tabs (React Router outlet context). */
export interface WorkspaceContext {
  student: Student
  onRefetch: () => Promise<unknown>
  onNotFound: () => void
}

/**
 * `/tutor/students/:studentId/profile` (FR-STU-03, 05, 06, 07; T-M2.14, T-M2.15, T-M2.17; moved from the index by
 * T-M3.5): Personal information with Edit profile, Contacts, Note, the Guardians section, the Learning profile section
 * and the Account section; one form at a time among the profile form, the guardian forms and the learning-profile form.
 */
export function StudentProfileTab() {
  const { student, onRefetch, onNotFound } = useOutletContext<WorkspaceContext>()
  return <Profile key={student.id} student={student} onRefetch={onRefetch} onNotFound={onNotFound} />
}

function Profile({ student, onRefetch, onNotFound }: WorkspaceContext) {
  const { t, i18n } = useTranslation('students')
  const timeZone = useSessionTimeZone()
  // One form at a time (T-M2.15 scope 6, T-M2.17 scope 6): the profile form, the add-guardian form, one guardian's edit
  // form or the learning-profile form.
  const [openForm, setOpenForm] = useState<OpenForm>(null)
  const editing = openForm === 'profile'
  const [accountBusy, setAccountBusy] = useState(false)
  // The reset's one-time credentials: this component's state only (security.md T12), never the cache, URL or storage.
  const [credentials, setCredentials] = useState<CardCredentials | null>(null)
  // Leaving the document (also into the back/forward cache) drops them first, so a restore never shows them.
  useEffect(() => {
    const drop = () => flushSync(() => setCredentials(null))
    window.addEventListener('pagehide', drop)
    return () => window.removeEventListener('pagehide', drop)
  }, [])
  const [focusEdit, setFocusEdit] = useState(0)
  useEffect(() => {
    if (focusEdit > 0) document.getElementById(EDIT_ID)?.focus()
  }, [focusEdit])
  // Only one form at a time: Edit profile waits for a guardian form, a status or reset request and the reset card.
  const editLocked = openForm !== null || accountBusy || credentials !== null
  return (
    <>
      <section aria-labelledby="workspace-personal">
        <div className={styles.headingRow}>
          <h2 id="workspace-personal" tabIndex={-1} className={styles.sectionTitle}>
            {t('workspace.personal')}
          </h2>
          {editing ? null : (
            <Button id={EDIT_ID} variant="secondary" isDisabled={editLocked} onPress={() => setOpenForm('profile')}>
              {t('profile.edit')}
            </Button>
          )}
        </div>
        {editing ? (
          <ProfileForm
            student={student}
            onReload={onRefetch}
            onNotFound={onNotFound}
            onClose={(saved) => {
              setOpenForm(null)
              setFocusEdit((n) => n + 1)
              if (saved) toast.success(t('profile.saved'))
            }}
          />
        ) : (
          <DescriptionList
            emptyLabel={t('workspace.notAdded')}
            items={[
              { id: 'fullName', term: t('workspace.fullName'), description: student.fullName },
              { id: 'username', term: t('workspace.username'), description: student.username },
              {
                id: 'addedOn',
                term: t('workspace.addedOn'),
                description: formatDate(student.createdAt, i18n.language, timeZone),
              },
            ]}
          />
        )}
      </section>
      {editing ? null : <ProfileDetails student={student} />}
      <GuardiansSection
        studentId={student.id}
        openForm={openForm}
        onOpenFormChange={setOpenForm}
        onNotFound={onNotFound}
      />
      <LearningProfileSection
        studentId={student.id}
        openForm={openForm}
        onOpenFormChange={setOpenForm}
        onNotFound={onNotFound}
      />
      <AccountSection
        student={student}
        isEditing={openForm !== null}
        isBusy={accountBusy}
        onBusyChange={setAccountBusy}
        credentials={credentials}
        onCredentials={setCredentials}
        onRefetch={onRefetch}
        onNotFound={onNotFound}
      />
    </>
  )
}

/** The read-only Contacts and Note sections. */
function ProfileDetails({ student }: { student: Student }) {
  const { t } = useTranslation('students')
  return (
    <>
      <section aria-labelledby="workspace-contacts">
        <h2 id="workspace-contacts" className={styles.sectionTitle}>
          {t('workspace.contacts')}
        </h2>
        <DescriptionList
          emptyLabel={t('workspace.notAdded')}
          items={[
            {
              id: 'email',
              term: t('workspace.email'),
              description: student.email ? (
                <ContactValue kind="email" value={student.email} label={t('workspace.email')} />
              ) : null,
            },
            {
              id: 'phone',
              term: t('workspace.phone'),
              description: student.phone ? (
                <ContactValue kind="phone" value={student.phone} label={t('workspace.phone')} />
              ) : null,
            },
            {
              id: 'handles',
              term: t('workspace.handles'),
              description:
                student.contactHandles.length > 0 ? (
                  <ul className={styles.handlesList}>
                    {student.contactHandles.map((h, index) => (
                      <li key={index} className={styles.handleItem}>
                        <span className={styles.handleLabel}>{h.label}</span>
                        {h.value ? (
                          <ContactValue kind="handle" value={h.value} label={h.label ?? ''} />
                        ) : (
                          <span className={styles.mutedText}>{t('workspace.notAdded')}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null,
            },
          ]}
        />
      </section>
      <section aria-labelledby="workspace-note">
        <h2 id="workspace-note" className={styles.sectionTitle}>
          {t('workspace.note')}
        </h2>
        {student.note ? (
          <p className={styles.note}>{student.note}</p>
        ) : (
          <p className={styles.mutedText}>{t('workspace.notAdded')}</p>
        )}
      </section>
    </>
  )
}
