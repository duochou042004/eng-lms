import { render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from './Markdown'
import { safeHref } from './safeHref'

const html = (text: string) => render(<Markdown text={text} newTabLabel="(new tab)" />).container.firstElementChild!

// T-M3.5 AC5 (security.md §6): the notes' Markdown subset and its hostile inputs.
describe('Markdown', () => {
  it('renders paragraphs (a single line break kept), bold, italic and both list kinds', () => {
    const root = html('First **bold** and *it*\nsecond line\n\n- one\n- two\n\n3. three\n4. four')
    expect(root.querySelectorAll('p')).toHaveLength(1)
    expect(root.querySelector('p br')).not.toBeNull()
    expect(root.querySelector('strong')?.textContent).toBe('bold')
    expect(root.querySelector('em')?.textContent).toBe('it')
    expect([...root.querySelectorAll('ul li')].map((li) => li.textContent)).toEqual(['one', 'two'])
    expect(root.querySelector('ol')?.getAttribute('start')).toBe('3')
    expect([...root.querySelectorAll('ol li')].map((li) => li.textContent)).toEqual(['three', 'four'])
  })

  it('nests italic and links inside bold', () => {
    const root = html('**a *b* [c](https://x.test)**')
    expect(root.querySelector('strong em')?.textContent).toBe('b')
    expect(root.querySelector('strong a')?.getAttribute('href')).toBe('https://x.test/')
  })

  it('links http, https and mailto URLs in a new tab with rel="noopener noreferrer"', () => {
    const root = html('[site](http://a.test/p?q=1) [s](https://b.test) [mail](mailto:co@lan.test)')
    const links = [...root.querySelectorAll('a')]
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'http://a.test/p?q=1',
      'https://b.test/',
      'mailto:co@lan.test',
    ])
    for (const a of links) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', 'noopener noreferrer')
    }
    expect(links[0]).toHaveAccessibleName('site (new tab)')
  })

  it.each([
    '[x](javascript:alert(1))',
    '[x](JavaScript:alert(1))',
    '[x](java\tscript:alert(1))',
    '[x](\u0001javascript:alert(1))',
    '[x](javascript&#58;alert(1))',
    '[x](javascript&colon;alert(1))',
    '[x](%6Aavascript:alert(1))',
    '[x](data:text/html;base64,PHNjcmlwdD4=)',
    '[x](vbscript:msgbox)',
    '[x](file:///etc/passwd)',
    '[x](//evil.test)',
    '[x](/relative)',
    '[x](https://a.test b)',
  ])('renders %j as plain text, as typed (no link)', (text) => {
    const root = html(text)
    expect(root.querySelector('a')).toBeNull()
    expect(root.textContent).toBe(text)
  })

  it('shows HTML tags and entities as text, never as elements', () => {
    const text = '<script>alert(1)</script><img src=x onerror=alert(1)> &lt;b&gt; <a href="javascript:x">y</a>'
    const root = html(text)
    expect(root.querySelector('script, img, a, b')).toBeNull()
    expect(root.textContent).toBe(text)
  })

  it('keeps nested and unbalanced brackets and stars as text', () => {
    for (const text of ['[a]', '[a](', '[a] (https://x.test)', '**a', '*a', '** a**', 'a ** b', '****', 'a * b *']) {
      const root = html(text)
      expect(root.querySelector('a, strong, em')).toBeNull()
      expect(root.textContent).toBe(text)
    }
    // The nested opener stays text; the inner link renders.
    const nested = html('[[a](https://x.test)')
    expect(nested.querySelector('a')?.textContent).toBe('a (new tab)')
    expect(nested.textContent).toBe('[a (new tab)')
    // A bracket inside the text: no link at all, the text as typed.
    expect(html('[a [b]](https://x.test)').querySelector('a')).toBeNull()
    expect(html('[a [b]](https://x.test)').textContent).toBe('[a [b]](https://x.test)')
  })

  it('renders 10,000 characters of hostile input in linear time', { timeout: 30_000 }, () => {
    const hostile = [
      '['.repeat(10_000),
      '*'.repeat(10_000),
      '*a'.repeat(5_000),
      '[a]('.repeat(2_500),
      '**['.repeat(3_333),
    ]
    for (const text of hostile) {
      const started = performance.now()
      const root = html(text)
      expect(performance.now() - started).toBeLessThan(1_000)
      expect(root.textContent?.length).toBeGreaterThan(0)
    }
    // Four times the input takes about four times as long (a quadratic scan: sixteen), measured without the DOM on large
    // inputs (the best of three runs) so the overhead and the machine's load do not decide it.
    const time = (n: number) => {
      const text = '['.repeat(n) + '*b'.repeat(n) + '**['.repeat(n)
      let best = Infinity
      for (let run = 0; run < 3; run++) {
        const started = performance.now()
        renderToStaticMarkup(<Markdown text={text} newTabLabel="(new tab)" />)
        best = Math.min(best, performance.now() - started)
      }
      return best
    }
    expect(time(40_000)).toBeLessThan(time(10_000) * 10 + 50)
  })

  it('accepts only absolute http, https and mailto URLs', () => {
    expect(safeHref('https://a.test')).toBe('https://a.test/')
    expect(safeHref(' javascript:alert(1)')).toBeNull()
    expect(safeHref('not a url')).toBeNull()
  })
})
