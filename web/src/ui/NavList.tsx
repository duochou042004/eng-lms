import { useEffect, useRef, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { cx } from './cx'
import styles from './NavList.module.css'

/** One navigation destination: the shells keep one list of these, so a later task adds an item by adding a row. */
export interface NavItem {
  id: string
  label: string
  /** Decorative icon; the label is always visible (design-system §6 item 4). */
  icon: ReactNode
  to: string
  /** Current only on exactly `to`, not below it (an index tab, T-M3.5). */
  end?: boolean
  /** History state of the navigation (e.g. `{ focusId }`: the element route focus moves to, T-M3.5). */
  state?: unknown
}

export interface NavListProps {
  /** The `nav` landmark's accessible name (distinct per navigation region). */
  label: string
  items: readonly NavItem[]
  /** `tabs` (T-M3.5): a horizontal row that never wraps; its container scrolls sideways when it outgrows the column. */
  orientation?: 'vertical' | 'horizontal' | 'tabs'
  /** Called when an item is activated (e.g. to close the drawer that holds the list before the navigation). */
  onNavigate?: () => void
}

/**
 * A `nav` landmark with a list of links, each an icon and a label (design-system §3). The current item (the route or a
 * route below it) has `aria-current="page"` and a visible marker that is not colour alone: a bar on its inline-start
 * edge (vertical) or block-end edge (horizontal) and a semibold label. States: hover, focus-visible, current. Items are
 * ≥ 44 px targets. `tabs` is the page-level tab bar pattern (a workspace's tabs): one row, labels never wrap, the
 * list scrolls inside its own box below the width it needs, and the current tab is scrolled into that box.
 */
export function NavList({ label, items, orientation = 'vertical', onNavigate }: NavListProps) {
  const list = useRef<HTMLUListElement>(null)
  const { pathname } = useLocation()
  // A tab bar keeps the current tab in view inside its own row (never scrolling the page).
  useEffect(() => {
    const row = list.current
    const current = row?.querySelector('[aria-current="page"]')
    if (orientation !== 'tabs' || !row || !current) return
    const box = current.getBoundingClientRect()
    const bounds = row.getBoundingClientRect()
    if (box.left < bounds.left) row.scrollLeft += box.left - bounds.left
    else if (box.right > bounds.right) row.scrollLeft += box.right - bounds.right
  }, [orientation, pathname])
  return (
    <nav aria-label={label}>
      <ul ref={list} className={cx(styles.list, styles[orientation])}>
        {items.map((item) => (
          <li key={item.id}>
            <NavLink to={item.to} end={item.end} state={item.state} className={styles.item} onClick={onNavigate}>
              <span aria-hidden="true" className={styles.icon}>
                {item.icon}
              </span>
              <span className={styles.label}>{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
