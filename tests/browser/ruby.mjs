import { overflows } from './helpers.mjs'

// 本文のボタンと、押した後の実習に表示される内容。実習のコードそのものの結果は、単体テストで調べる。
const buttons = {
  '33/0': [
    ['each と変数で数える', 'その後の count'],
    ['count で数える', '1行目のブロック（10回）'],
    ['借りる人の名前を取り出す', '4行目のブロック（4回）'],
    ['空のハッシュに足していく', "undefined method '+' for nil"],
    ['Hash.new(0) に変える', '三脚を借りたい'],
    ['tally で数える', '1行目のブロック（10回）'],
    ['group_by で名前をまとめる', '3行目のブロック（10回）'],
    ['each_with_object で数える', 'その後の h'],
  ],
  '33/1': [
    ['each_slice(3) で分ける', '4班　1人'],
    ['順番に入れる', '3つの班は、それぞれ別の配列です。'],
    ['Array.new(3, []) に変える', '同じ1つの配列です。'],
    ['partition で2つに分ける', '3班 3人、双眼鏡 1人'],
    ['shift で1班を取り出す', '終わった後の list'],
    ['first に変える', '参加者 10人'],
    ['uniq! で重複を除く', 'headcount の2回目の呼び出し'],
    ['sort_by で並べ替える', '"中村"'],
  ],
  '33/2': [
    ['配列の include? で探す', '180,861回'],
    ['Set に変える', '1,005回'],
    ['繰り返しの中で to_set を呼び出す', '253,000回'],
    ['select の後に first(2) を呼び出す', '500回'],
    ['lazy を付ける', '8回'],
  ],
  '33/3': [
    ['予約を読み込んで tally で数える', 'Reservationのオブジェクトを5,000個作っています。'],
    ['SQLの group と count で数える', '約0.1%です。'],
    ['名簿を表示する画面で、SQLで数える', '集計のためのSQLが1回加わりました。'],
    ['読み込んだ名簿を tally で数える', 'そのまま集計に使っています。'],
  ],
  '34/0': [
    ['順番で渡す', '開催時間 -2時間'],
    ['名前を付けて渡す', '開催時間 2時間'],
    ['ends_at を渡さない', '6行目から呼び出し'],
    ['デフォルト値を付ける', '開催時間 2時間'],
    ['値を逆にして渡す', '開催時間 -2時間'],
    ['Struct でまとめる', '変数 period の中身'],
    ['Data に変える', 'missing keyword: :ends_at'],
    ['作るときに確認する', 'initialize の2回目の呼び出し'],
  ],
  '34/1': [
    ['通常のクラスで比べる', '同じオブジェクトか'],
    ['== を定義する', 'ハッシュ値が同じか'],
    ['eql? と hash も定義する', '"受付1"'],
    ['Data に変える', '"受付1"'],
  ],
  '34/2': [
    ['.. で比べる', '終わりを含む'],
    ['... に変える', '21:00〜22:00'],
    ['Period にまとめる', '20:30〜22:00'],
    ['min を呼び出す', 'comparison of Period with Period failed'],
    ['開始時刻だけで比べる', '19:00〜22:00'],
    ['終了時刻も比べる', '19:00〜22:00'],
  ],
  '34/3': [
    ['定数の配列に追加する', '同じ配列'],
    ['freeze を付ける', "can't modify frozen Array"],
    ['+ で新しい配列を作る', '別の配列'],
    ['dup でコピーする', '双眼鏡（貸出中）'],
    ['frozen_string_literal を付ける', "can't modify frozen String"],
    ['with で終了時刻を変える', '変数 longer の中身'],
  ],
  '34/4': [
    ['開始時刻を .. で探す', '後に始まる「月を撮る会」が入っています。'],
    ['開始時刻を ... で探す', '「天文の写真展」が抜けています。'],
    ['重なりの条件で探す', '時間が重なるイベントがすべて入っています。'],
  ],
  '35/0': [
    ['false を返す', '満席です'],
    ['戻り値を使わない', '["伊藤"]'],
    ['nil を返す', "undefined method '+' for nil"],
    ['fetch で探す', 'key not found: 3'],
    ['例外を発生させる', '9行目から呼び出し'],
  ],
  '35/1': [
    ['rescue => e で受け取る', 'rescue が NoMethodError を受け取る'],
    ['rescue Conflict に変える', '受け取る rescue がないので終了'],
    ['例外クラスの継承を調べる', '[Interrupt, SignalException, Exception]'],
    ['理由を持つ例外を発生させる', 'すでに予約しています'],
    ['別の例外に変える', 'VenueError が発生'],
    ['retry で3回まで実行する', 'IOError をもう一度発生させる'],
  ],
  '35/2': [
    ['最後の行で日本語に戻す', 'Star Party'],
    ['ensure で日本語に戻す', '言語を日本語に変える'],
    ['ブロックを受け取る', '夜の天体観測会'],
    ['return と ensure の順番を調べる', '席を確保しました'],
  ],
  '35/3': [
    ['false を返す', '元の予約はキャンセル済みになりました。'],
    ['Rollback を発生させる', '「振り替えできませんでした」と表示されました。元の予約は予約中のままです。'],
    ['Conflict を発生させる', '「写真教室は満席です」と表示されました。'],
    ['先に満席かを確認する', 'Reservation::Conflict が発生'],
  ],
  '35/4': [
    ['成功した結果を分ける', '予約番号は3です'],
    ['満席の結果を分ける', ':full'],
    ['if で締め切り後の結果を分ける', 'すでに予約しています'],
    ['in で締め切り後の結果を分ける', 'NoMatchingPatternError'],
  ],
  '36/0': [
    ['最初のコードで計算する', '4通りの金額が、決めた金額と違います。'],
    ['高校生以下の条件を加える', '2通りの金額が、決めた金額と違います。'],
    ['早めに返す形に変える', '12通りとも、決めた金額と同じです。'],
    ['金額を表にまとめる', '12通りとも、決めた金額と同じです。'],
  ],
  '36/1': [
    ['高校生以下の受付票を作る', 'document の呼び出し'],
    ['種類ごとのオブジェクトに変える', 'missing keyword: :document'],
    ['団体のクラスを加える', 'Group の fee（8行目）'],
  ],
  '36/2': [
    ['継承したクラスから作り直す', 'レンタル　なし'],
    ['種類のオブジェクトだけを入れ替える', 'レンタル　あり'],
    ['表示用のクラスに分ける', '青木 葵 さん（学生、カメラあり）'],
  ],
  '36/3': [
    ['RuboCop で調べる', '指摘は5件です。テストは1件成功しました。'],
    ['-a で自動修正する', '4件を自動で修正し、残りは1件です。'],
    ['-A で自動修正する', "FrozenError: can't modify frozen String"],
    ['指摘を読んで直す', '指摘は0件です。テストは2件とも成功しました。'],
    ['今の指摘を todo に記録する', 'EnforcedStyle: single_quotes'],
  ],
  '36/4': [
    ['型のひな形だけで調べる', '動かすと NoMethodError が発生します。'],
    ['引数と戻り値の型を書く', 'does not have method `fee`'],
    ['nil の場合の処理を書く', '動かすと ArgumentError が発生します。'],
    ['フォームの値をそのまま渡す', '（2,000文字の文字列）'],
    ['整数に変換してから渡す', '動かすと 6,000円になります。'],
  ],
}

export async function check({ page, btn, click, choose, goto, text, assert }) {
  const only = process.env.ONLY?.split(' ')
  const idle = () =>
    page.waitForFunction(
      () => ![...document.querySelectorAll('.server-panel .run-action button')].some((b) => b.textContent === '停止'),
    )
  for (const [path, steps] of Object.entries(buttons)) {
    if (only && !only.includes(path.split('/')[0])) continue
    await goto(path)
    for (const [name, expected] of steps) {
      await click(name)
      await idle()
      await text('.server-panel', expected)
      assert.equal(await overflows(page), false, `${path}　${name}`)
    }
    // 本文のボタンを、この一覧に書き忘れていないか。
    const shown = await page.locator('article:not([hidden]) > button').count()
    assert.equal(shown, steps.length, `${path}　本文のボタンの数`)
    console.log(path)
  }
  if (only && !only.includes('33')) return
  // コードを書き換えて実行し、元のコードに戻せる。書き間違えた行には色が付く。
  await goto('33/0')
  await choose('each')
  const editor = page.locator('.rb-code textarea')
  await editor.fill('puts roster.size\nputs roster.siz')
  await click('Rubyを実行')
  await text('.rb-out', '10')
  await text('.rb-error', 'NoMethodError')
  await text('.rb-code li.bad', '2')
  await editor.fill('puts roster.size\nputs (')
  await click('Rubyを実行')
  await text('.rb-error', 'SyntaxError')
  assert.equal(await overflows(page), false, '文法の誤り')
  await click('元に戻す')
  assert((await editor.inputValue()).startsWith('count = 0'))
  assert(await btn('元に戻す').isDisabled())
  console.log('コードの編集')
}
