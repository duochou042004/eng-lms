import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '../../../test/axe'
import { renderRoute } from '../../../test/render'
import { problem, server, sessionAs } from '../../../test/server'
import { SID, student } from '../../../test/students'
import type { NoteView } from '../api/notes'

// T-M3.5 AC3, AC4, AC5, AC7 (unit): the Notes tab: pinned first, the link filter, add, edit inline, pin, delete with
// confirm, the focus rules, the rendered Markdown, the states.

const NOTES_URL = `/tutor/students/${SID}/notes`

function note(index: number, overrides: Partial<NoteView> = {}): NoteView {
  return {
    id: `cccccccc-0000-4000-8000-${String(index).padStart(12, '0')}`,
    studentId: SID,
    lessonId: null,
    body: `Ghi chú ${index}`,
    pinned: false,
    createdAt: `2026-12-0${index}T07:00:00Z`,
    updatedAt: `2026-12-0${index}T07:00:00Z`,
    version: 0,
    ...overrides,
  }
}

/** The notes API as a small server over `initial` (pinned first, then newest); every request is recorded. */
function notesApi(initial: NoteView[], { pageSize = 20 } = {}) {
  let notes = [...initial]
  const requests: Array<{ method: string; url: URL; body?: unknown }> = []
  const sorted = () =>
    [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
  server.use(
    sessionAs('TUTOR'),
    http.get('*/api/v1/tutor/students/:sid', () => HttpResponse.json(student())),
    http.get('*/api/v1/tutor/students/:sid/notes', ({ request }) => {
      const url = new URL(request.url)
      requests.push({ method: 'GET', url })
      const link = url.searchParams.get('link')
      const all = sorted().filter((n) => (link === 'lesson' ? n.lessonId : link === 'none' ? !n.lessonId : true))
      const pageIndex = Number(url.searchParams.get('page'))
      const items = all.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)
      return HttpResponse.json({
        items,
        page: pageIndex,
        size: pageSize,
        totalItems: all.length,
        totalPages: Math.ceil(all.length / pageSize),
      })
    }),
    http.post('*/api/v1/tutor/students/:sid/notes', async ({ request }) => {
      const body = (await request.json()) as { body: string }
      requests.push({ method: 'POST', url: new URL(request.url), body })
      await delay(20)
      const created = note(9, { body: body.body, createdAt: '2026-12-09T07:00:00Z' })
      notes.push(created)
      return HttpResponse.json(created, { status: 201 })
    }),
    http.patch('*/api/v1/tutor/notes/:nid', async ({ params, request }) => {
      const body = (await request.json()) as Partial<NoteView>
      requests.push({ method: 'PATCH', url: new URL(request.url), body })
      const current = notes.find((n) => n.id === params.nid)
      if (!current) return problem(404, 'NOT_FOUND')
      if (body.version !== current.version) return problem(409, 'STALE_VERSION')
      const next = { ...current, ...body, version: current.version + 1 }
      notes = notes.map((n) => (n.id === current.id ? next : n))
      return HttpResponse.json(next)
    }),
    http.delete('*/api/v1/tutor/notes/:nid', ({ params, request }) => {
      requests.push({ method: 'DELETE', url: new URL(request.url) })
      notes = notes.filter((n) => n.id !== params.nid)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return { requests, set: (next: NoteView[]) => (notes = next) }
}

const heading = () => screen.findByRole('heading', { level: 2, name: 'Ghi chú riêng' })
/** The notes (list items with a date line). */
const items = () => screen.getAllByRole('listitem').filter((li) => li.textContent?.includes('Viết lúc'))
const button = (name: string | RegExp) => screen.getByRole('button', { name })
/** A note action's name: the verb, then the hidden "ghi chú viết lúc …: “start”" (jsdom drops the space between; Chromium keeps it). */
const action = (verb: string, when: string) =>
  new RegExp(`^${verb} ?ghi chú viết lúc ${when.replace(/[/.]/g, (c) => `\\${c}`)}: “`)

describe('/tutor/students/:studentId/notes', { timeout: 20_000 }, () => {
  it('lists pinned notes first with a marker, a separator before the rest, each body rendered (axe clean)', async () => {
    notesApi([note(1), note(2, { pinned: true, body: '**Đậm** và [link](https://a.test)\n\n- một\n- hai' }), note(3)])
    const { container } = renderRoute(NOTES_URL)
    await heading()
    await screen.findByText('Đậm')
    const notes = items()
    expect(notes.map((li) => li.textContent?.includes('Đã ghim'))).toEqual([true, false, false])
    expect(notes[0]!.querySelector('strong')).toHaveTextContent('Đậm')
    expect(within(notes[0]!).getByRole('link', { name: /^link/ })).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByRole('heading', { level: 3, name: 'Các ghi chú khác' })).toBeInTheDocument()
    // The newest first among the unpinned; the date in the account's zone, in the lesson pages' format.
    expect(notes[1]).toHaveTextContent('Viết lúc 14:00, Thứ Năm, 03/12/2026')
    expect(button(action('Sửa', '14:00, Thứ Năm, 03/12/2026'))).toBeVisible()
    expect(button(action('Bỏ ghim', '14:00, Thứ Tư, 02/12/2026'))).toBeVisible()
    await expectNoAxeViolations(container)
  })

  it('a hostile body renders as text: no script, no javascript: link', async () => {
    notesApi([note(1, { body: '<script>alert(1)</script> [x](javascript:alert(1)) <img src=x onerror=alert(1)>' })])
    const { container } = renderRoute(NOTES_URL)
    await screen.findByText(/<script>alert\(1\)<\/script>/)
    expect(container.querySelector('main script, main img')).toBeNull()
    expect(within(screen.getByRole('main')).queryByRole('link', { name: 'x' })).not.toBeInTheDocument()
  })

  it('the link filter is in the URL and sent to the API; a filter without notes offers Show all', async () => {
    const api = notesApi([note(1, { lessonId: '22222222-3333-4444-8555-666666666666' })])
    const { router } = renderRoute(NOTES_URL)
    await screen.findByText('Ghi chú 1')
    expect(within(items()[0]!).getByRole('link', { name: 'Mở buổi học' })).toHaveAttribute(
      'href',
      '/tutor/lessons/22222222-3333-4444-8555-666666666666',
    )
    await userEvent.click(screen.getByRole('radio', { name: 'Không gắn' }))
    await waitFor(() => expect(router.state.location.search).toBe('?link=none'))
    await screen.findByRole('heading', { level: 3, name: 'Không có ghi chú nào khớp bộ lọc' })
    expect(api.requests.filter((r) => r.method === 'GET').map((r) => r.url.searchParams.get('link'))).toEqual([
      'all',
      'none',
    ])
    await userEvent.click(button('Xem tất cả ghi chú'))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await screen.findByText('Ghi chú 1')
  })

  it('first use: the empty state and Add note', async () => {
    notesApi([])
    renderRoute(NOTES_URL)
    expect(await screen.findByRole('heading', { level: 3, name: 'Chưa có ghi chú' })).toBeInTheDocument()
    expect(button('Thêm ghi chú')).toBeVisible()
  })

  it('Add note: the field takes focus; empty is refused inline; Save sends once, toasts, focus returns to Add note', async () => {
    const api = notesApi([note(1)])
    renderRoute(NOTES_URL)
    await screen.findByText('Ghi chú 1')
    await userEvent.click(button('Thêm ghi chú'))
    const field = await screen.findByRole('textbox', { name: 'Ghi chú mới' })
    await waitFor(() => expect(field).toHaveFocus())
    // Locked while the editor is open (one form at a time).
    expect(button(/^Sửa/)).toBeDisabled()
    await userEvent.click(button('Lưu ghi chú'))
    expect(await screen.findByText('Nhập nội dung ghi chú.')).toBeVisible()
    expect(field).toHaveFocus()
    expect(field).toHaveAccessibleDescription(/0 \/ 10\.000/)
    await userEvent.type(field, '  Ôn thì hiện tại  ')
    await userEvent.dblClick(button('Lưu ghi chú'))
    await waitFor(() => expect(button('Thêm ghi chú')).toHaveFocus())
    expect(api.requests.filter((r) => r.method === 'POST').map((r) => r.body)).toEqual([{ body: 'Ôn thì hiện tại' }])
    expect(await screen.findByText('Ôn thì hiện tại')).toBeVisible()
    expect(await screen.findByText('Đã thêm ghi chú')).toBeInTheDocument()
  })

  it('Edit inline: Save sends the body with the version; focus returns to the note Edit; Cancel too', async () => {
    const api = notesApi([note(1)])
    renderRoute(NOTES_URL)
    await screen.findByText('Ghi chú 1')
    const edit = () => button(/^Sửa ?ghi chú viết lúc/)
    await userEvent.click(edit())
    const field = await screen.findByRole('textbox', { name: 'Sửa ghi chú' })
    await waitFor(() => expect(field).toHaveFocus())
    await userEvent.click(button('Hủy'))
    await waitFor(() => expect(edit()).toHaveFocus())
    await userEvent.click(edit())
    await userEvent.clear(await screen.findByRole('textbox', { name: 'Sửa ghi chú' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Sửa ghi chú' }), 'Đã sửa')
    await userEvent.click(button('Lưu ghi chú'))
    await waitFor(() => expect(edit()).toHaveFocus())
    expect(api.requests.filter((r) => r.method === 'PATCH').map((r) => r.body)).toEqual([
      { version: 0, body: 'Đã sửa' },
    ])
    expect(await screen.findByText('Đã sửa')).toBeVisible()
  })

  it('a dirty editor asks before leaving the page', async () => {
    notesApi([])
    renderRoute(NOTES_URL)
    await heading()
    await userEvent.click(await screen.findByRole('button', { name: 'Thêm ghi chú' }))
    await userEvent.type(await screen.findByRole('textbox', { name: 'Ghi chú mới' }), 'x')
    await userEvent.click(screen.getByRole('link', { name: 'Hồ sơ' }))
    expect(await screen.findByRole('alertdialog', { name: 'Bỏ ghi chú đang viết?' })).toBeInTheDocument()
  })

  it('Pin moves the note first and keeps focus on its Unpin button', async () => {
    const api = notesApi([note(1), note(2)])
    renderRoute(NOTES_URL)
    await screen.findByText('Ghi chú 1')
    await userEvent.click(button(action('Ghim', '14:00, Thứ Ba, 01/12/2026')))
    const unpin = await screen.findByRole('button', { name: action('Bỏ ghim', '14:00, Thứ Ba, 01/12/2026') })
    await waitFor(() => expect(unpin).toHaveFocus())
    expect(items()[0]).toHaveTextContent('Đã ghim')
    expect(items()[0]).toHaveTextContent('Ghi chú 1')
    expect(api.requests.filter((r) => r.method === 'PATCH').map((r) => r.body)).toEqual([{ version: 0, pinned: true }])
  })

  it('Delete asks first; focus then goes to the next note, else the previous one, else Add note', async () => {
    const api = notesApi([note(1), note(2), note(3)])
    renderRoute(NOTES_URL)
    await screen.findByText('Ghi chú 1')
    const del = (day: string) => button(action('Xóa', `14:00, ${day}`))
    // The middle one (02/12): focus to the next (01/12).
    await userEvent.click(del('Thứ Tư, 02/12/2026'))
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Xóa ghi chú viết lúc 14:00, Thứ Tư, 02/12/2026: “Ghi chú 2”?',
    })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Giữ ghi chú' }))
    expect(api.requests.filter((r) => r.method === 'DELETE')).toEqual([])
    await userEvent.click(del('Thứ Tư, 02/12/2026'))
    await userEvent.click(
      within(await screen.findByRole('alertdialog', { name: /^Xóa ghi chú viết lúc/ })).getByRole('button', {
        name: 'Xóa ghi chú',
      }),
    )
    await waitFor(() => expect(button(action('Sửa', '14:00, Thứ Ba, 01/12/2026'))).toHaveFocus())
    expect(api.requests.find((r) => r.method === 'DELETE')!.url.searchParams.get('version')).toBe('0')
    // The last one (01/12): focus to the previous (03/12).
    await userEvent.click(del('Thứ Ba, 01/12/2026'))
    await userEvent.click(
      within(await screen.findByRole('alertdialog', { name: /^Xóa ghi chú viết lúc/ })).getByRole('button', {
        name: 'Xóa ghi chú',
      }),
    )
    await waitFor(() => expect(button(action('Sửa', '14:00, Thứ Năm, 03/12/2026'))).toHaveFocus())
    // The only one: focus to Add note.
    await userEvent.click(del('Thứ Năm, 03/12/2026'))
    await userEvent.click(
      within(await screen.findByRole('alertdialog', { name: /^Xóa ghi chú viết lúc/ })).getByRole('button', {
        name: 'Xóa ghi chú',
      }),
    )
    await waitFor(() => expect(button('Thêm ghi chú')).toHaveFocus())
  })

  it('a stale edit opens the reload-or-keep dialog; Reload shows the latest note', async () => {
    const api = notesApi([note(1)])
    renderRoute(NOTES_URL)
    await screen.findByText('Ghi chú 1')
    api.set([note(1, { body: 'Bản mới', version: 3 })])
    await userEvent.click(button(/^Sửa ?ghi chú/))
    await userEvent.type(await screen.findByRole('textbox', { name: 'Sửa ghi chú' }), ' thêm')
    await userEvent.click(button('Lưu ghi chú'))
    const dialog = await screen.findByRole('alertdialog', { name: 'Đã có thay đổi ở nơi khác' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tải lại' }))
    expect(await screen.findByText('Bản mới')).toBeVisible()
    await waitFor(() => expect(button(/^Sửa ?ghi chú/)).toHaveFocus())
  })

  it('Load more appends the next page and focuses its first note', async () => {
    notesApi(
      Array.from({ length: 3 }, (_, i) => note(i + 1)),
      { pageSize: 2 },
    )
    renderRoute(NOTES_URL)
    await screen.findByText('Ghi chú 3')
    expect(screen.queryByText('Ghi chú 1')).not.toBeInTheDocument()
    await userEvent.click(button('Xem thêm'))
    expect(await screen.findByText('Ghi chú 1')).toBeVisible()
    await waitFor(() => expect(button(/^Sửa ?ghi chú viết lúc 14:00, Thứ Ba/)).toHaveFocus())
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument()
  })

  it('an error shows Try again, which loads the notes', async () => {
    let fail = true
    notesApi([note(1)])
    server.use(
      http.get('*/api/v1/tutor/students/:sid/notes', () => (fail ? problem(500, 'INTERNAL_ERROR') : undefined)),
    )
    renderRoute(NOTES_URL)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Không tải được ghi chú')
    fail = false
    await userEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Ghi chú 1')).toBeVisible()
  })

  it('the header Add note opens the editor on the Notes tab, focused, from another tab (≤ 2 steps, AC4)', async () => {
    notesApi([note(1)])
    const { router } = renderRoute(`/tutor/students/${SID}/profile`)
    await screen.findByRole('heading', { level: 1, name: 'Nguyễn Văn An' })
    await userEvent.click(screen.getByRole('link', { name: 'Thêm ghi chú' }))
    const field = await screen.findByRole('textbox', { name: 'Ghi chú mới' })
    await waitFor(() => expect(field).toHaveFocus())
    expect(router.state.location.pathname).toBe(NOTES_URL)
    expect(screen.getByRole('link', { name: 'Ghi chú' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(button('Hủy'))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await waitFor(() => expect(button('Thêm ghi chú')).toHaveFocus())
  })
})
