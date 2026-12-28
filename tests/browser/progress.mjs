// 選択肢を選ぶ問いの正解と不正解、進捗の画面、GitHub Gistとの同期。GitHubには接続せず、偽の応答を返す。
export async function check({ page, goto, text, click, btn, assert }) {
  const card = page.locator('.decision-card:visible')
  await goto('42/3')
  await card.getByRole('button', { name: '300秒に延ばす' }).click()
  await text('.decision-card:visible [role=status] b', '不正解')
  await text('.decision-card:visible [role=status] b', '正解は「ロックを保持している処理を修正し')
  assert.deepEqual(await card.getByRole('button').evaluateAll((all) => all.map((b) => b.dataset.verdict)), ['right', 'wrong'])
  await card.getByRole('button', { name: 'ロックを保持している処理を修正し' }).click()
  assert.deepEqual(await card.locator('[role=status] b').allTextContents(), ['正解'])
  await goto('74/2')
  await card.getByRole('button').first().click()
  await text('.decision-card:visible [role=status] b', '正解は1つに決まりません')
  assert.equal(await card.locator('[data-verdict]').count(), 0)
  assert.equal(await card.locator('[role=status] p').count(), 3)

  const gist = { id: 'a'.repeat(32), public: false, description: 'Railsの実験室の進捗', files: {} }
  gist.files['rails-lab-progress.json'] = {
    content: JSON.stringify({ version: 1, records: { 'read:3/1': { updatedAt: 5, value: true }, last: { updatedAt: 4102444800000, value: '20/1' } } }),
  }
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  const sent = []
  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    assert.equal(request.headers().authorization, 'Bearer fake')
    if (request.method() === 'PATCH') {
      const { files } = request.postDataJSON()
      sent.push(...Object.values(files).map((f) => f.content))
      Object.assign(gist.files, files)
    }
    await route.fulfill({ headers, json: new URL(request.url()).pathname === '/gists' ? [gist] : gist })
  })
  // 問いの節で付いた記録を消す。演習に書いた回答は送らない。
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('rails-lab:v2:task:e1-0', '送らないメモ')
  })
  await page.reload()
  await goto('9/0')
  await page.evaluate(() => document.querySelector('footer').scrollIntoView())
  await page.locator('#reading nav a[aria-current] .read').waitFor()
  await click('進捗')
  await page.getByLabel('GitHubのトークン').fill('fake')
  await click('接続する')
  await text('.sync [role=status]', '同期済み')
  assert.equal(await page.getByLabel('GitHubのトークン').count(), 0)
  await text('.progress-total', '2節')
  await text('.progress-total .resume', '第20章')
  assert(sent.length && sent.every((s) => s.includes('read:9/0') && !s.includes('送らないメモ') && !s.includes('fake')))

  // 章の記録を消すと、1秒後に消した記録が届く。
  const row = page.locator('.progress li', { has: page.locator('a[href="#/9"]') })
  await page.locator('.progress summary', { hasText: '最初の予約を受け付ける' }).scrollIntoViewIfNeeded()
  if (!(await row.isVisible())) await page.locator('.progress summary', { hasText: '最初の予約を受け付ける' }).click()
  assert.equal(await row.locator('[data-read]').count(), 1)
  page.once('dialog', (d) => d.accept())
  const patched = page.waitForRequest((r) => r.method() === 'PATCH')
  await row.getByRole('button').click()
  const { files } = (await patched).postDataJSON()
  assert.equal(JSON.parse(Object.values(files)[0].content).records['read:9/0'].value, null)
  await text('.progress-total', '1節')

  // 読み込み直しても、接続したままになっている。
  await page.reload()
  await click('進捗')
  await text('.sync [role=status]', '同期済み')
  // 失敗すると、上の帯のボタンにも印が付く。
  await page.unroute('https://api.github.com/**')
  await page.route('https://api.github.com/**', (route) => route.abort())
  await click('今すぐ同期')
  await text('.sync [role=alert]', '同期できませんでした')
  await page.keyboard.press('Escape')
  await btn('進捗（同期に失敗しました）').click()
  await click('接続を解除')
  await page.getByLabel('GitHubのトークン').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('rails-lab:progress-sync')), null)
}
