import { describe, expect, it } from 'vitest'
import closed from '../examples/closed_staging/records.json'
import broken from '../examples/connection_errors/records.json'
import emoji from '../examples/emoji_name/records.json'
import crowded from '../examples/connection_limit/records.json'
import devise from '../examples/devise_email/records.json'
import twoPasswords from '../examples/dual_password/records.json'
import reports from '../examples/error_report/records.json'
import bots from '../examples/signup_bots/records.json'
import scan from '../examples/secret_scan/records.json'
import first from '../examples/first_commands/records.json'
import large from '../examples/large_csv/records.json'
import rotated from '../examples/log_rotation/records.json'
import passwords from '../examples/old_passwords/records.json'
import redis from '../examples/redis_memory/records.json'
import repo from '../examples/repo_access/records.json'
import retained from '../examples/retained_objects/records.json'
import sheet from '../examples/security_sheet/records.json'
import { moments, placesOf, secretsData } from '../src/labs/delivery/secrets'
import { noteError } from '../src/labs/growth/charset'
import { idData, mismatch, orphan, outOfRange } from '../src/labs/idLimit'
import { crawlerLog, crawlerRows, crawlerWays } from '../src/labs/measure/crawlers'
import { migrationData } from '../src/labs/lead/migration'
import { planRecord, planRun } from '../src/labs/measure/planChange'
import { moveData, moveRows } from '../src/labs/measure/redis'
import { columnRows } from '../src/labs/members/policy'
import { searchData } from '../src/labs/models/search'
import { backlogData, backlogRows, drain, firstPile, length, pickCase, planned } from '../src/labs/notices/backlog'
import { duesData, duesResult, duesRows, duesSpans, limits, scenes } from '../src/labs/notices/dues'
import { pageOf, pdfData as pdf } from '../src/labs/notices/pdf'
import { denied } from '../src/labs/repoAccess'
import { stopped } from '../src/labs/rollout/aftermath'
import { stuck } from '../src/labs/rollout/columns'
import { guarded, missing } from '../src/labs/start'
import { forwardData, stoppedLog } from '../src/labs/waiting/forward'
import search from '../src/search.json'

const body = (path: string) => {
  const [id, tab] = path.split('/')
  return (search as Record<string, string[]>)[id][Number(tab)]
}
/** 本文に、記録から作った文がすべて入っているか */
const says = (path: string, ...texts: string[]) => {
  for (const text of texts) expect(body(path)).toContain(text)
}

describe('本文に書いた数値と、実行記録の数値', () => {
  it('第6章　開発環境のDBは作り直せて、本番環境では止まり、ステージング環境では消える', () => {
    says('6/1', missing)
    const { development, production, staging } = first.rebuild
    for (const run of [development, staging]) {
      expect(run.reset.ok).toBe(true)
      expect(run.after).toEqual([run.before[1]]) // db/seeds.rb に書いたイベントだけになる
    }
    expect(development.reset.output).toContain('night_sky_test') // テスト用のDBも作り直す
    expect(production.reset.ok).toBe(false)
    expect(production.after).toEqual(production.before)
    expect(guarded).toContain('DISABLE_DATABASE_ENVIRONMENT_CHECK=1')
  })

  it('第25章　止まったタスクの名前から、2つのSSH接続のどちらが失敗したかが分かる', () => {
    const { login, none, empty, agent, deploy_key: key, linked } = repo.cases
    expect(denied).toMatch(/ls-remote[^]*Permission denied \(publickey\)[^]*Tasks: TOP => deploy:check => git:check$/)
    expect(login.tasks).toMatch(/git:wrapper$/)
    says('25/1', login.aborted[1].match(/Authentication failed for user \S+/)![0], repo.agent.agent_empty)
    expect(linked.output.at(-1)).toMatch(/linked file .*master\.key does not exist on web01/)
    // forward_agent を付けても、ssh-add を忘れると同じエラーになる
    expect([none.exit, empty.exit, agent.exit, key.exit]).toEqual([1, 1, 0, 0])
    expect(empty.output.join('\n')).toContain('Permission denied (publickey)')
  })

  it('第43章と第83章　int の id を参照するカラム、上限、型を変えた後の再起動', () => {
    expect([idData.old['events.id'], idData.matched['guide_assignments.event_id']]).toEqual(['int', 'int'])
    expect(mismatch).toContain('which has type `int`')
    expect(orphan).toContain('a foreign key constraint fails')
    expect(idData.orphan_removed).toBeNull() // 残っていた写真を削除すると、外部キー制約を追加できた
    expect(idData.add_left).toEqual({ column: true, index: true }) // add_reference は、失敗してもカラムを残す
    expect(idData.schema).toContain('id: :integer')
    expect([idData.last, idData.used[0].percent]).toEqual([2 ** 31 - 1, '100.0'])
    expect(idData.change_with_key.class).toBe('ActiveRecord::MismatchedForeignKey')
    expect([idData.changed['events.id'], idData.extra]).toEqual(['bigint', 'auto_increment'])
    expect(outOfRange).toContain('with limit 4 bytes')
    expect([idData.stale_rows, idData.reloaded]).toEqual([0, idData.last + 2])
  })

  it('第46章　ONLY_FULL_GROUP_BY を外すと、別の人の日時と名前が一緒に返る', () => {
    const { latest, loose, numbered } = searchData.reports
    expect(loose[0][0]).toBe(latest[0][0])
    expect(loose[0][1]).not.toBe(latest[0][1])
    expect(numbered.filter((row) => row[0] === latest[0][0]).map((row) => row[1])).toContain(loose[0][1])
    says('46/4', `${latest[0][1]}さんの申し込みの日時と、${loose[0][1]}さんの名前`)
  })

  it('第62章　2台とも停止すると、2件目からは接続を試さずに502を返す', () => {
    const [head, ...rest] = forwardData.turns.none
    expect(head.to.split(', ')).toHaveLength(2)
    expect(rest.map((turn) => turn.to)).toEqual(Array(5).fill('puma'))
    expect(forwardData.turns.none.every((turn) => turn.status === '502')).toBe(true)
    expect(forwardData.stopped.filter((line) => line.includes('no live upstreams'))).toHaveLength(rest.length)
    expect(stoppedLog.match(/connect\(\) failed/g)).toHaveLength(2)
  })

  it('第66章　接続のエラーは、MySQLの文で原因を見分けられる', () => {
    const cause = ({ log }: { log: string[] }) => log.at(-1)!.replace(/^Caused by: \S+ \((.+)\)$/, '$1')
    for (const item of [broken.refused, broken.no_answer, broken.unknown_host, broken.password, broken.cut_inside, broken.cut_running, broken.idle_inside])
      says('66/4', cause(item).split(/ on '| host '| for user '|\. See/)[0])
    expect([broken.refused, broken.no_answer].map((item) => cause(item).slice(-5))).toEqual(['(111)', '(110)'])
    // 原因が違っても、1行目の文は同じ
    for (const item of [broken.refused, broken.no_answer, broken.unknown_host])
      expect(item.log[0]).toContain('There is an issue connecting with your hostname')
    // リクエストの途中で切れても、検索とトランザクションの開始は別のコネクションで続ける。前のリクエストの後に切れたときは、どの処理も続ける
    expect(broken.cut_outside.map((r) => (r.failed ? r.failed : r.after! > r.before!))).toEqual([true, true, ...Array(2).fill('ActiveRecord::ConnectionFailed')])
    expect(broken.idle_outside.ok.after).toBeGreaterThan(broken.idle_outside.ok.before)
    expect([broken.cut_inside, broken.idle_inside].every(({ log }) => log[0].startsWith('ActiveRecord::ConnectionFailed'))).toBe(true)
  })

  it('第66章　何も返ってこないと、connect_timeout の2倍の時間を待つ', () => {
    expect([broken.no_answer.seconds, broken.no_answer_5.seconds].map(Math.round)).toEqual([240, 10])
    expect(broken.wait_timeout).toBe(8 * 60 * 60)
    says('66/4', '240秒かかりました', '10秒で例外が発生しました', 'mysql2は120秒待ちます', '28,800秒（8時間）')
    says('90/5', '合わせて240秒待ちます')
  })

  it('第72章　止まったデプロイの出力から、タスク、理由、終わった処理が分かる', () => {
    says('72/0', `${stopped.lines}行を出力しました。同じエラーが${stopped.times}回`)
    expect(stopped.text.match(/✔ 01 deploy@\w+/g)).toHaveLength(4)
    expect(stopped.text).toMatch(/AddEntryCodeToReservations: migrated[^]*AddPlaceToEvents: migrating/)
    expect(stopped.text).toMatch(/as deploy@app01:\nbin\/rails exit status: 1[^]*Tasks: TOP => events:prepare/)
  })

  it('第92章　Basic認証を付けると、WebhookとAPIのリクエストも401になる', () => {
    const { none, right, wrong, health, webhook, api } = closed.requests
    expect([none, right, wrong, health, webhook, api].map((r) => r.status)).toEqual([401, 200, 401, 200, 401, 401])
    says('92/7', `${Object.keys(closed.requests).length}種類のリクエスト`)
  })

  it('第14章　名簿のメールアドレスは、条件を画面のビューに書くとJSONとCSVに残る', () => {
    expect(columnRows).toEqual([
      ['画面のビュー', '入っていない', '入っている', '入っている'],
      ['ポリシー', '入っていない', '入っていない', '入っていない'],
    ])
  })

  it('第48章　80万行のCSVを読む時間とメモリ', () => {
    says('48/2', `${large.rows / 10_000}万行、${large.megabytes}MBのファイル`)
    const { parse, new: created, foreach } = large.readers
    expect(parse.peak).toBeGreaterThan(created.peak * 5)
    expect(created.peak).toBeGreaterThan(foreach.peak)
    expect(foreach.seconds).toBeGreaterThan(created.seconds)
  })

  it('第53章　履歴をすべて取得したときだけ、消したキーが見つかる', () => {
    expect([scan.known.status, scan.shallow.status, scan.dummy.status]).toEqual([1, 0, 0])
    // マージのコミットで書いたキーは、--include=merges を付けたときだけ見つかる
    expect([scan.merged.status, scan.skipped.status]).toEqual([1, 0])
    expect(scan.known.output).toContain('REDACTED')
    expect(JSON.stringify(scan)).not.toMatch(/AIza[\w-]{35}/)
  })

  it('第55章　お知らせと確認メールの待ち時間', () => {
    const same = pickCase('same')
    const moved = pickCase('moved')
    says(
      '55/4',
      `3人に確認メールが届いたのは${Math.round(same.confirmed.at(-1)!)}秒後`,
      `${planned}秒かかる計算`,
      `${moved.moved_at}秒後に3件を移し終え、${moved.confirmed.at(-1)}秒後には`,
      `${pickCase('limited').rejected}回の送信`,
      `確認メールは${pickCase('split').confirmed.at(-1)}秒後に`,
    )
    const [size, , kinds] = moved.look as [number, number, Record<string, number>]
    expect(kinds.ConfirmationJob).toBe(3)
    expect(kinds.ConfirmationJob + kinds.NewsJob).toBe(size)
    expect(backlogRows(['same'])[0].slice(1)).toEqual([`${same.confirmed.at(-1)}秒後`, `${same.news.last}秒後`, 'なし'])
    expect(backlogData.cases.every((c) => c.news.count === backlogData.people)).toBe(true)
  })

  it('第55章　6万件のジョブが空になるまでの時間', () => {
    expect(length(drain(firstPile).empty!)).toBe('50分')
    expect(length(drain({ ...firstPile, arriving: 10 }).empty!)).toBe('1時間40分')
    expect(drain({ ...firstPile, arriving: 20 }).empty).toBeUndefined()
  })

  it('第53章　IPアドレスを変えて送る会員登録は、CAPTCHAの確認を加えると登録されない', () => {
    expect([bots.none, bots.limit, bots.limit_spread, bots.captcha_spread].map((run) => run.accounts)).toEqual([60, 5, 60, 0])
    expect(bots.captcha_spread.statuses).toEqual({ 422: bots.times })
    expect([bots.person.reservations, bots.refused.reservations, bots.refused.status]).toEqual([1, 0, 422])
    expect(bots.silent).toMatchObject({ reservations: 1, seconds: 2, log: ['captcha: Net::OpenTimeout'] })
    says('53/4', `登録を${bots.times}件送り`, `${bots.silent.seconds}秒であきらめて`)
  })

  it('第58章　PDFのフォント、作る時間、リトライ、備考に入力されたHTML', () => {
    expect(pdf.ubuntu.before).toEqual([])
    for (const font of ['none', 'noto'] as const) {
      expect(pageOf({ topic: 'font', font, note: 'html' }).lines.filter((l) => l.on).map((l) => l.text.replace(/\s+/g, ' '))).toEqual([
        `請求書の番号 ${pdf.number} 発行日 2027年5月31日`,
        '合計 40,608円',
      ])
      const [first, ...rest] = pdf[font].times
      expect(Math.max(...rest)).toBeLessThan(first / 2)
      expect(Math.round(Math.max(...rest) * 10)).toBe(1)
      expect(Math.round(pdf[font].chrome_mb / 100)).toBe(3)
    }
    expect([pdf.noto.box.map(Math.round), pdf.noto.default_box]).toEqual([[0, 0, 596, 843], [0, 0, 612, 792]]) // A4とレターサイズ
    expect(pdf.job.again).toMatchObject({ rows: 1, blobs: 1, same: true })
    expect(pdf.job.both).toMatchObject({ rows: 1, errors: ['ActiveRecord::RecordNotUnique'] })
    expect([pdf.row_first.failed.rows, pdf.row_first.failed.opened, pdf.row_first.retried.opened]).toEqual([1, 'ActiveStorage::FileNotFoundError', 'ActiveStorage::FileNotFoundError'])
    expect([pdf.upload_first.failed.rows, pdf.upload_first.retried.opened]).toEqual([0, '%PDF'])
    expect([pdf.note_html.total, pdf.note_text.total]).toEqual(['合計 10,608円', '合計 40,608円'])
    const { unchecked, default: now, offline } = pdf.network
    expect([unchecked.hits, now.hits, offline.hits]).toEqual([['10.0.1.21', '198.51.100.66'], ['198.51.100.66'], []])
    expect(unchecked.shown).toContain('会員の管理')
    expect(offline.images).toBe(1)
    expect(pdf.prawn.error).toBe('Prawn::Errors::IncompatibleStringEncoding')
    says('58/8', pdf.direct.error, `1回目が${pdf.noto.times[0]}秒`, `「${pdf.none.total}」はそのまま取り出せました`)
  })

  it('第58章　会費の支払いと申し込める期間', () => {
    const open = (scene: (typeof scenes)[number]['value'], limit: (typeof limits)[number]['value']) => duesData.scenes[scene][limit].usable
    expect(open('paid', 'strict')).toEqual([[10, duesData.hours]])
    expect(open('failed', 'grace')).toEqual([[0, 7 * 24]])
    for (const scene of ['paid', 'recovered', 'cancelled'] as const) expect(open(scene, 'grace')).toEqual([[0, duesData.hours]])
    expect(open('cancelled', 'strict')[0][1]).toBe(9 * 24 + 10)
    expect(duesRows({ scene: 'failed', limit: 'grace' }).at(-1)!.cells).toEqual(['8月8日 0時', '7日の猶予が終わった', '申し込めない'])
    expect(duesRows({ scene: 'cancelled', limit: 'grace' }).map((r) => r.fit)).toEqual([true, true, true, false])
    for (const { value: scene } of scenes)
      for (const { value: limit } of limits) {
        expect(duesSpans({ scene, limit })).toHaveLength(2)
        expect(duesResult({ scene, limit }).good).toBe(limit === 'grace')
      }
    expect(duesData.rows).toBe(1)
    expect(duesData.joined).toEqual({ rows: 1, same: true, usable: false })
    says('58/9', '入会のボタンを2回押しても契約は1件のまま')
    says('58/9', `期限は${duesData.twice.extend[0]}から${duesData.twice.extend[1]}に延びました`, `通知が2回届いても${duesData.twice.pay[1]}のまま`)
  })

  it('第65章　開いた回数と同じ数だけ残るのは、クラスの変数に足す行が作ったオブジェクト', () => {
    const { runs, as_is, blocked, opened } = retained
    expect([blocked, opened]).toEqual([403, 200])
    expect([runs['100'][0], runs['200'][0]]).toEqual([['app/models/search_history.rb:5', 100], ['app/models/search_history.rb:5', 200]])
    expect(runs['100'].slice(1)).toEqual(runs['200'].slice(1))
    expect(as_is[0]).toEqual(['uri-1.1.4/lib/uri/common.rb:465', 100])
    says('65/1', 'app/models/search_history.rb の5行目が作ったオブジェクトだけが')
  })

  it('第70章　Ctrl+CではALTER TABLEが残り、KILLでは募集ページがすぐに戻る', () => {
    const altering = (way: string) => stuck[way].after.some(({ info }) => info?.startsWith('ALTER TABLE'))
    expect([altering('interrupt'), stuck.interrupt.shown, stuck.interrupt.added]).toEqual([true, false, true])
    expect([altering('kill_change'), stuck.kill_change.shown, stuck.kill_change.added]).toEqual([false, true, false])
  })

  it('第17章　Deviseの:confirmableでは、update!で置き換えたメールアドレスが確認待ちになり、本物が残る', () => {
    const { with_update, with_columns, erase } = devise.replaced
    const real = 'sasaki@example.com'
    expect(with_update.every((m) => m.email === real && m.unconfirmed?.endsWith('@example.invalid'))).toBe(true)
    expect([...with_columns, ...erase].every((m) => m.email.endsWith('@example.invalid') && !m.unconfirmed && !m.mails.length)).toBe(true)
    // 本人が変えたときは、リンクを開くまで前のアドレスのまま使う
    expect([devise.change.with_password.email, devise.change.opened.email]).toEqual([real, 'sasaki.new@example.com'])
  })

  it('第89章　2つのパスワードを使える間に切り替え、前のパスワードを消しても、つないだままの接続は切れない', () => {
    const works = ({ old, new: next }: { old: string; new: string }) => [old === 'ok', next === 'ok']
    expect([twoPasswords.before, twoPasswords.retained, twoPasswords.discarded].map(works)).toEqual([
      [true, false],
      [true, true],
      [false, true],
    ])
    expect(twoPasswords.connected).toBe('ok')
  })

  it('第89章　チームを離れた石井さんだけが、多要素認証なしでAWSを操作できる', () => {
    const [head, ...users] = sheet.users.split('\n').map((line) => line.split(','))
    expect(head).toEqual(['user', 'password_enabled', 'mfa_active', 'access_key_1_active', 'access_key_2_active'])
    expect(users.filter((user) => user[2] === 'false')).toEqual([['ishii', 'true', 'false', 'true', 'false']])
  })

  it('第76章　変えた値は、Pumaを停止して起動したときだけ届き、取り出せなければ前の値か起動しないかになる', () => {
    const reached = (at: (typeof moments)[number]['value']) => placesOf(at).map(({ value }) => value)
    expect(moments.map(({ value }) => reached(value))).toEqual([
      ['before', 'before', 'before'],
      ['after', 'before', 'before'],
      ['after', 'before', 'before'],
      ['after', 'after', 'after'],
      ['after', 'before', 'before'],
      ['after', 'none', 'none'],
    ])
    const { scenes, seconds, quote, mode, filesystem } = secretsData
    // サーバーを再起動したときも、接続を戻したときも、新しい値で起動する
    expect([scenes.rebooted, scenes.recovered].map((s) => [s.file, s.puma, s.active])).toEqual(Array(2).fill(['after', 'after', 'active']))
    expect([mode, filesystem, secretsData.user_manager]).toEqual(['root deploy 640', 'tmpfs', 'deploy'])
    // 一重引用符を含む値では失敗し、前のファイルが残る
    expect([quote.status > 0, quote.file]).toEqual([true, 'after'])
    says('76/5', `起動には${Math.round(seconds.offline)}秒`, `デフォルトでは${Math.round(seconds.unlimited)}秒`)
    expect(secretsData.unlimited_log).toContain('start-pre operation timed out')
  })

  it('第84章　クローラーごとに数えたときだけ、ほかの人を止めずにクローラーを減らせる', () => {
    expect(crawlerWays.map(({ value }) => crawlerRows(value).map((row) => row.fit))).toEqual([
      [false, true, true],
      [false, false, true],
      [false, true, true],
      [true, true, true],
    ])
    expect(crawlerRows('address')[1].cells[3]).toBe('29件が開けない')
    // 1分間に4,800件のうち、ブラウザから開いた人は600件で、8倍になっている
    const counts = [...crawlerLog.agents.matchAll(/^ +(\d+) /gm)].map(([, n]) => Number(n))
    expect(counts.slice(0, 2)).toEqual([3600, 600])
    expect((crawlerLog.total - 3600 - 600) * 8).toBe(crawlerLog.total)
    expect(crawlerLog.sources).toMatch(/^ +900 203\.0\.113\.80\n +225 66\./)
    expect((3600 - 900) / 225).toBe(12)
    expect(crawlerLog.last_week.slice(-10) > '2071-03-16').toBe(true)
    says('84/6', '1分間に届いた4,800件', '3,300件', '1秒に55件', '約28本', '12個のIPアドレスからは225件ずつ')
  })

  it('第92章　bcryptの値はそのまま、MD5の値は計算し直して、前のパスワードを引き継げる', () => {
    const { logins, alias } = passwords
    for (const prefix of ['$2y$', '$2a$', '$2b$'] as const) expect(logins[prefix]).toEqual(['ログインできる', 'ログインできない'])
    // 正しいパスワード、置き換えた後の2回目、MD5の値そのもの
    expect(logins.md5).toEqual(['ログインできる', 'ログインできる', 'ログインできない'])
    expect(logins.md5_as_is).toEqual(['BCrypt::Errors::InvalidHash'])
    expect(alias).toEqual([false, 'Account']) // authenticate は、上書きしたメソッドを呼び出さない
    const { first, second } = migrationData.runs
    const each = (second.seconds - first.seconds) / second.numbers.members.moved
    says('92/5', `1人あたり約${each.toFixed(2)}秒`, `会員が12万人いれば${Math.round((each * 120_000) / 3600)}時間ほど`)
  })

  it('第82章　前のRedisのジョブは、つないだSidekiqを残したときだけ実行され、定期実行は1つに絞る', () => {
    const { loaded, ways, cluster } = moveData
    expect(Object.values(loaded)).toEqual([3, 2, 1])
    expect(ways.swap.left).toEqual(loaded)
    for (const way of ['both', 'ordered'] as const) expect(ways[way].executed).toEqual({ ...loaded, new: 1 })
    expect([ways.swap.cron, ways.both.cron, ways.ordered.cron]).toEqual([[1], [2], [1]])
    expect(moveRows('ordered').every(({ fit }) => fit)).toBe(true)
    // クラスターモードでは、追加したジョブが残ったままになる
    expect(cluster).toMatchObject({ left: 1, error: expect.stringContaining('CROSSSLOT') })
  })

  it('第82章　Redisのメモリの上限と、キーの一覧を取得する間の待ち時間', () => {
    expect(redis.info).toMatch(/evicted_keys:[1-9]/)
    says('82/10', 'キーが100万件あるRedis')
    expect(redis.keys).toBe(1_000_000)
    expect(redis.lists.keys.wait_ms).toBeGreaterThan(redis.lists.scan.wait_ms * 5)
    expect([redis.clears.plain.jobs, redis.clears.namespace.jobs]).toEqual([0, 1])
  })

  it('第83章　文字コードを変えると絵文字を保存でき、同じ値になる行は変更に失敗するか、消える', () => {
    const { before, after, old_encoding, same_value, tool, compact, join, locked } = emoji
    expect(before.save.plain).toBeNull()
    expect([before.save.emoji, before.save.kanji, old_encoding].every((e) => e.message.includes('Incorrect string value'))).toBe(true)
    expect([after.save.emoji, after.save.kanji]).toEqual([null, null])
    // テーブルを変えても、DBのデフォルトを変えるまでは、新しいテーブルが utf8mb3 になる
    expect(emoji.new_table).toEqual({ before: 'utf8mb3', after: 'utf8mb4' })
    expect(after.note).toContain('size: :medium')
    expect(locked.message).toContain('LOCK=NONE is not supported')
    expect(same_value.message).toContain('Duplicate entry')
    expect(emoji.found).toEqual([['はは,ぱぱ', 2]])
    expect([tool.status, tool.names]).toEqual([0, ['はは']])
    expect(compact.message).toContain('max key length')
    // 実習が入力に合わせて作るエラーは、記録したエラーと同じになる
    expect(noteError('楽しみです🔭', 'utf8mb3')).toBe(before.save.emoji.message)
    expect(noteError('𠮷田 蓮', 'utf8mb3')).toBe(before.save.kanji.message.replace("'name'", "'note'"))
    expect(noteError('楽しみです🔭', 'utf8mb4')).toBeUndefined()
    // 前と同じ比べ方の照合順序なら行は残り、絵文字どうしは同じ値になる
    expect([emoji.general.names, emoji.general.tool.names]).toEqual([['はは', 'ぱぱ'], ['はは', 'ぱぱ']])
    expect(emoji.general.emoji.message).toContain('Duplicate entry')
    says('83/4', `読む行が${join.same.rows}行から約${Math.round(join.mixed.rows / 10_000)}万行に増えた`)
  })

  it('第80章　講演会の予約が200件増えると、並び順のインデックスが選ばれて遅くなり、複合インデックスで20件だけ読むようになる', () => {
    const [small, large, hint, both] = [planRun('1400', 'none'), planRun('1600', 'none'), planRun('1600', 'hint'), planRun('1600', 'index')]
    expect([small.index, large.index, hint.index, both.index]).toEqual(['event_id', 'created_at', 'event_id', 'event_id, created_at'])
    expect([small.read, hint.read, both.read]).toEqual([1400, 1600, 20])
    expect(large.read).toBeGreaterThan(large.estimate * 50)
    expect(planRecord.estimate).toContain(`actual`)
    expect(planRecord.estimate).toContain(`rows=${large.read} loops=1`)
    expect(large.ms).toBeGreaterThan(small.ms * 10)
    expect(planRecord.others + 1600).toBe(101600)
    // 101,600件のうち1,600件が同じ割合で入っていると仮定したときの見積もり
    expect(Math.abs(large.estimate - (20 * 101600) / 1600)).toBeLessThan(30)
    says('80/7', `${large.read.toLocaleString('ja-JP')}件に増えました`)
  })

  it('第66章　3台から20本ずつ接続すると上限に達し、1台を止めると担当者も接続できる', () => {
    const app = (rows: typeof crowded.full) => rows.filter((row) => row.user === 'app').map((row) => Number(row.connections))
    expect(crowded.limit).toBe(60)
    expect([app(crowded.full), app(crowded.after)]).toEqual([[20, 20, 20], [20, 20]])
    expect(crowded.after.some((row) => row.user === 'operator')).toBe(true)
    says('66/3', crowded.refused, 'app 10.0.1.21（job01） 20本')
  })

  it('第90章　例外のメッセージのメールアドレスは、送る直前に置き換えるまでSentryに送られる。教材の設定なら、次のメジャーバージョンのデフォルトでも送られない', () => {
    const { default: now, next, masked } = reports
    expect(now.request.leaks.map((leak) => leak.path)).toEqual(['exception.values.0.value', 'exception.values.1.value'])
    expect(next.request.data).toEqual({ email: 'ito@example.test', name: '伊藤', event_id: '7' }) // filter_parametersに指定していても送られる
    expect(next.job.arguments).toEqual(['ito@example.test'])
    expect([masked.request, masked.job, masked.handled].flatMap((event) => event.leaks)).toEqual([])
    expect([now.handled.count, masked.handled.count]).toEqual([0, 1])
    expect(body('90/3')).toContain('リクエストの本文の名前とメールアドレス 送られない 送られる')
  })

  it('第86章　名前を変えて分割すると新しいログが空のままになり、コピーして空にすると一部の行が残らない', () => {
    const [rename, noSu, noGlobalSu, copied] = ['rename', 'no_su', 'no_global_su', 'copytruncate'].map((name) => rotated.runs.find((run) => run.name === name)!)
    expect([rename.size, rename.after, rename.old_last, rename.kept]).toEqual([0, 0, rename.written, rename.written])
    expect(copied.after).toBeGreaterThan(0)
    expect(copied.kept).toBeLessThan(copied.written)
    // アプリの設定に su がなくても、Ubuntuの /etc/logrotate.conf にある su が使われる
    expect(rotated.defaults).toContain('su root adm')
    expect([noSu.status, noSu.files]).toEqual([0, ['production.log', 'production.log.1']])
    expect([noGlobalSu.status, noGlobalSu.files]).toEqual([1, ['production.log']])
    expect(noGlobalSu.error).toContain('insecure permissions')
    // 番号の付いたファイルが14個と、書き込み中の1個
    expect(rotated.kept_files).toHaveLength(15)
    says('86/1', `${copied.written.toLocaleString('ja-JP')}行のうち${copied.written - copied.kept}行はどちらのファイルにも残りませんでした`)
  })
})
