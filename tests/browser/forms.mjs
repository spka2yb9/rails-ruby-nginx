// 第45章 1つの画面で複数のモデルを保存する
export async function check({ click, choose, goto, text, page, assert }) {
  await goto('45/0')
  const result = (part) => text('.request-lab .race-result', part)
  await result('2つの行が変わっています')
  await click('エラーを行ごとに表示する')
  await result('直す行も分かります')
  await text('.sent-screen', '内容を入力してください')

  await goto('45/1')
  await result('3行を追加しました')
  assert.equal(await page.locator('.sent-values del').count(), 3)
  await click('写真教室の行のIDを送る')
  await result('404になりました')
  await choose('event_id も許可')
  await choose('event_id も送る')
  await result('写真教室の進行表へ移りました')

  await goto('45/2')
  await result('20:00の行が2つ保存されました')
  // SQLを最初から進めると、確認のSELECTの時点では行が変わっていない
  await click('最初から')
  for (let i = 0; i < 3; i++) await click('次へ')
  await text('.sql-steps li[aria-current]', 'id != 3')
  assert.equal(await page.locator('.row-changes tr.changed').count(), 0)
  await click('イベントで確認し、2行とも20:00にする')
  await text('.row-errors', '開始時刻がほかの行と同じです')

  await goto('45/3')
  await result('会員だけが残り')
  await click('フォームオブジェクトで、2つの項目を空にする')
  await text('.signup-stages .refused', 'メールアドレスを入力してください、予約名を入力してください')

  await goto('45/4')
  await result('3件が失敗しました')
  await choose('フォームオブジェクト')
  await result('すべて成功しました')
  console.log('45章  行ごとの保存、許可する項目、行の比較、会員登録と申し込み、書く場所の比較')
}
