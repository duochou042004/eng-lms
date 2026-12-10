import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Focuses the error summary once per failed submit (interaction-states §2.3), after it rendered: call the returned
 * function on the failure (as the students forms do; features do not import each other).
 */
export function useSummaryFocus(ref: RefObject<HTMLElement | null>, hasSummary: boolean) {
  const [requested, setRequested] = useState(0)
  const focused = useRef(0)
  useEffect(() => {
    if (hasSummary && requested > focused.current) {
      focused.current = requested
      ref.current?.focus()
    }
  }, [ref, requested, hasSummary])
  return () => setRequested((n) => n + 1)
}
