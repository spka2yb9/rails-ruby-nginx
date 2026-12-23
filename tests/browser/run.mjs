// 起動中のサーバーに対し、一つの部の操作だけを調べる。
// LAB_URL=http://127.0.0.1:5187/ node tests/browser/run.mjs windows
import assert from 'node:assert/strict'
import { launch, tools } from './helpers.mjs'

const browser = await launch()
try {
  for (const name of process.argv.slice(2)) {
    const errors = []
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    const { check } = await import('./' + name + '.mjs')
    await check(tools(page, process.env.LAB_URL, errors))
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
