import type { ReactNode } from 'react'
import styles from './Markdown.module.css'
import { safeHref } from './safeHref'

/**
 * The notes' Markdown subset (m3-schedule-design §9, security.md §6), the safe-rendering control for tutor-written text:
 * paragraphs (a single line break is kept), `**bold**`, `*italic*`, `- ` and `1. ` lists, and `[text](url)` links whose
 * URL parses as `http:`, `https:` or `mailto:` (any other link stays plain text, as typed). It builds React elements
 * only: every character of the input reaches the DOM as a text node, so an HTML tag shows as text. No dependency and no raw
 * HTML prop (`noRawHtml.test.ts` greps `src` for it). Linear time: every closing delimiter is found through a
 * table built once per line (no backtracking scan), so 10,000 characters of hostile input render at once.
 */
export interface MarkdownProps {
  text: string
  /** Visually hidden after a link's text: links open in a new tab ("(opens in a new tab)"). */
  newTabLabel: string
  /** An extra class for the wrapper (its children are `p`, `ul` and `ol`). */
  className?: string
}

export function Markdown({ text, newTabLabel, className }: MarkdownProps) {
  return <div className={className ? `${styles.body} ${className}` : styles.body}>{blocks(text, newTabLabel)}</div>
}

type Kind = 'p' | 'ul' | 'ol'
const BULLET = /^- (.*)$/
const NUMBERED = /^(\d{1,9})\. (.*)$/

function blocks(text: string, newTabLabel: string): ReactNode[] {
  const out: ReactNode[] = []
  let kind: Kind | null = null
  let lines: string[] = []
  let start = 1
  const flush = () => {
    if (kind === null) return
    const key = out.length
    const inline = (line: string, i: number) => <Inline key={i} line={line} newTabLabel={newTabLabel} />
    if (kind === 'p')
      out.push(
        <p key={key}>
          {lines.flatMap((line, i) => (i === 0 ? [inline(line, i)] : [<br key={`br${i}`} />, inline(line, i)]))}
        </p>,
      )
    else {
      const items = lines.map((line, i) => <li key={i}>{inline(line, i)}</li>)
      out.push(
        kind === 'ul' ? (
          <ul key={key}>{items}</ul>
        ) : (
          <ol key={key} start={start === 1 ? undefined : start}>
            {items}
          </ol>
        ),
      )
    }
    kind = null
    lines = []
  }
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    if (line.trim() === '') {
      flush()
      continue
    }
    const bullet = BULLET.exec(line)
    const numbered = bullet ? null : NUMBERED.exec(line)
    const next: Kind = bullet ? 'ul' : numbered ? 'ol' : 'p'
    if (next !== kind) {
      flush()
      kind = next
      if (numbered) start = Number(numbered[1])
    }
    lines.push(bullet ? bullet[1]! : numbered ? numbered[2]! : line)
  }
  flush()
  return out
}

function Inline({ line, newTabLabel }: { line: string; newTabLabel: string }) {
  return <>{inline(line, newTabLabel)}</>
}

/** For each index, the index of the next `ch` at or after it (`length` when none): built once, O(n). */
function nextOf(s: string, ch: string) {
  const next = new Array<number>(s.length + 1)
  next[s.length] = s.length
  for (let i = s.length - 1; i >= 0; i--) next[i] = s[i] === ch ? i : next[i + 1]!
  return next
}

/** As `nextOf` for the two-character `**`. */
function nextDouble(s: string) {
  const next = new Array<number>(s.length + 2).fill(s.length)
  for (let i = s.length - 2; i >= 0; i--) next[i] = s[i] === '*' && s[i + 1] === '*' ? i : next[i + 1]!
  return next
}

function nextSpace(s: string) {
  const next = new Array<number>(s.length + 1)
  next[s.length] = s.length
  for (let i = s.length - 1; i >= 0; i--) next[i] = /\s/.test(s[i]!) ? i : next[i + 1]!
  return next
}

const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)

/** One line's inline markup. Depth 0 allows bold, italic and links; inside bold, italic and links; inside italic, links. */
function inline(s: string, newTabLabel: string): ReactNode[] {
  const t = {
    star: nextOf(s, '*'),
    double: nextDouble(s),
    close: nextOf(s, ']'),
    open: nextOf(s, '['),
    paren: nextOf(s, ')'),
    space: nextSpace(s),
  }
  let key = 0
  const walk = (from: number, end: number, depth: number): ReactNode[] => {
    const out: ReactNode[] = []
    let textStart = from
    const emit = (at: number, node: ReactNode) => {
      if (at > textStart) out.push(s.slice(textStart, at))
      out.push(node)
    }
    let i = from
    while (i < end) {
      const c = s[i]
      if (c === '[') {
        const close = t.close[i + 1]!
        // [text](url): text without brackets, then `(` at once, a URL without spaces, `)`.
        if (close < end && close > i + 1 && t.open[i + 1]! > close && s[close + 1] === '(') {
          const paren = t.paren[close + 2]!
          if (paren < end && paren > close + 2 && t.space[close + 2]! > paren) {
            const href = safeHref(s.slice(close + 2, paren))
            if (href) {
              emit(
                i,
                <a key={key++} href={href} target="_blank" rel="noopener noreferrer">
                  {s.slice(i + 1, close)} <span className={styles.visuallyHidden}>{newTabLabel}</span>
                </a>,
              )
              i = paren + 1
              textStart = i
              continue
            }
            // Another scheme: the whole link stays plain text, as typed.
            i = paren + 1
            continue
          }
        }
      } else if (c === '*' && depth === 0 && s[i + 1] === '*' && !isSpace(s[i + 2])) {
        const closeAt = t.double[i + 2]!
        if (closeAt > i + 2 && closeAt + 1 < end && !isSpace(s[closeAt - 1])) {
          emit(i, <strong key={key++}>{walk(i + 2, closeAt, 1)}</strong>)
          i = closeAt + 2
          textStart = i
          continue
        }
      } else if (c === '*' && depth < 2 && s[i + 1] !== '*' && !isSpace(s[i + 1])) {
        const closeAt = t.star[i + 1]!
        if (closeAt < end && !isSpace(s[closeAt - 1]) && s[closeAt + 1] !== '*') {
          emit(i, <em key={key++}>{walk(i + 1, closeAt, 2)}</em>)
          i = closeAt + 1
          textStart = i
          continue
        }
      }
      i++
    }
    if (end > textStart) out.push(s.slice(textStart, end))
    return out
  }
  return walk(0, s.length, 0)
}
