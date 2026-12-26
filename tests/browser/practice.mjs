export async function check({ page, goto, text, assert }) {
  // 編集したコードと答えは、再読み込みしても残る。
  await goto('e1')
  await page.getByLabel('返信の本文').fill('終了時刻を教えてください。')
  await goto('e1/1')
  const editor = page.locator('article:visible .code-input textarea')
  await page.locator('article:visible .run-action button').click()
  await text('article:visible .task-run', '2件のうち0件が通りました。')
  await editor.press('Control+End')
  await editor.press('Enter')
  assert((await editor.inputValue()).endsWith('end\n'))
  const answer = await page.locator('article:visible .answer .code-pre').textContent()
  await editor.fill(answer)
  await page.reload()
  await text('article:visible .answer summary', '解答例を見る')
  assert.equal(await editor.inputValue(), answer)
  await page.locator('article:visible .run-action button').click()
  await text('article:visible .task-run', '2件のテストがすべて通りました。')
  await goto('e1/2')
  await page.getByRole('button', { name: '3行目にコメントする', exact: true }).click()
  await page.keyboard.type('events の s が抜けています。')
  await page.getByRole('button', { name: 'レビュアーの指摘と比べる' }).click()
  await text('article:visible .task-run', 'レビュアーは5か所を指摘し、そのうち1か所に')
  assert.equal(await page.locator('.diff .reviewer').count(), 5)
  await page.locator('article:visible .task').getByRole('button', { name: '最初に戻す' }).click()
  assert.equal(await page.locator('.diff textarea').count(), 0)
  await goto('e1')
  assert.equal(await page.getByLabel('返信の本文').inputValue(), '終了時刻を教えてください。')
  console.log('演習のコード、答え、レビューのコメント')

  // すべての演習で、最初のコードとSQLを実行できる。
  const ids = await page
    .locator('aside .contents a')
    .evaluateAll((links) => links.map((a) => a.hash.slice(2)).filter((id) => id.startsWith('e')))
  for (const id of ids) {
    await goto(id)
    const tabs = await page.locator('#reading nav a').count()
    for (let i = 0; i < tabs; i++) {
      await goto(id + '/' + i)
      for (const task of await page.locator('article:visible .task').all()) {
        await task.getByRole('button', { name: '最初に戻す' }).click()
        const run = task.locator('.run-action button')
        if (!(await run.count())) continue
        await run.click()
        await task.locator('.task-run [role=status] > *').first().waitFor({ timeout: 25000 })
        assert.equal(await task.locator('.task-run .good').count(), 0, id + '/' + i + ' は最初から合格している')
      }
    }
  }
  console.log(ids.length + '回分の演習')
}
