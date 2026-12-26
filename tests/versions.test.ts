import { expect, test } from 'vitest'
import search from '../src/search.json'
import { versions } from '../src/versions'

const order = ['7.0', '7.1', '7.2', '8.0', '8.1']

test('バージョンの一覧に載せた書き方と時期を、リンク先の節でも説明している', () => {
  for (const { since, items } of versions) {
    const before = order[order.indexOf(since) - 1]
    for (const [name, , path] of items) {
      const [chapter, section] = path.split('/')
      const text = (search as Record<string, string[]>)[chapter][Number(section)]
      for (const code of name.split('`').filter((_, i) => i % 2)) expect(text, path).toContain(code)
      expect(text.includes(`Rails ${since}`) || text.includes(`Rails ${before}まで`), `${path} ${since}`).toBe(true)
    }
  }
})
