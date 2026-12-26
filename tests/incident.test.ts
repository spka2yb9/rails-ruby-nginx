import { describe, expect, it } from 'vitest'
import {
  alb,
  claims,
  crowd,
  doubts,
  hourOf,
  items,
  judge,
  lastMinute,
  measure,
  noticeResult,
  outcome,
  plans,
  postTimes,
  received,
  schedule,
  serve,
  times,
  ways,
} from '../src/labs/incident/response'
import * as switching from '../src/labs/incident/failover'
import * as leak from '../src/labs/incident/leak'
import * as postmortem from '../src/labs/incident/postmortem'
import * as repair from '../src/labs/incident/repair'
import * as restore from '../src/labs/incident/restore'
import * as server from '../src/labs/incident/server'
import failoverText from '../src/chapters/incident/Failover.tsx?raw'
import leakText from '../src/chapters/incident/Leak.tsx?raw'
import postmortemText from '../src/chapters/incident/Postmortem.tsx?raw'
import repairText from '../src/chapters/incident/Repair.tsx?raw'
import restoreText from '../src/chapters/incident/Restore.tsx?raw'
import serverText from '../src/chapters/incident/Server.tsx?raw'
import { booking, callers, firstId, impact, impactAt, minuteOf, momentOf, moments, spanOf, timeOf, views } from '../src/labs/incident/timeline'
import { countOf, cpus, loadOf, mean, pickState, states } from '../src/labs/incident/load'

describe('第85〜90章に共通する時刻と件数', () => {
  it('出来事は時刻の順に並び、知った時刻は起きた時刻より前にならない', () => {
    const at = moments.map((m) => minuteOf(m.at))
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(new Set(moments.map((m) => m.key)).size).toBe(moments.length)
    for (const m of moments) expect(minuteOf(m.known ?? m.at)).toBeGreaterThanOrEqual(minuteOf(m.at))
  })

  it('300件の予約のうち104人が500を受け取り、app02を外すと止まる', () => {
    expect(new Set(views.map((v) => v.id)).size).toBe(booking.capacity)
    expect(impact).toEqual({ errors: 150, people: 104, shown: 64, unseen: 40 })
    expect(views.every((v) => (v.status === 500) === (v.app === 'app02'))).toBe(true)
    expect(views.every((v) => v.second < spanOf('12:00', timeOf(v.app === 'app02' ? 'remove' : 'stop')) * 60)).toBe(true)
    // 問い合わせた3人は、連絡するより前に500を受け取り、完了画面をまだ見ていない。
    for (const [key, id] of Object.entries(callers)) {
      const mine = views.filter((v) => v.id === id && v.second < spanOf('12:00', timeOf(key)) * 60)
      expect(mine.length).toBeGreaterThan(0)
      expect(mine.every((v) => v.status === 500)).toBe(true)
    }
    expect(views.find((v) => v.status === 500)!.id).toBe(callers.ito)
  })
})

describe('第85章の障害対応の開始', () => {
  it('時刻ごとに、届いた記録だけを根拠にする', () => {
    expect(times.map((t) => received(t.value).length)).toEqual([3, 7, 9, 12])
    expect(claims.map((c) => times.map((t) => judge(c.value, t.value).state))).toEqual([
      ['unknown', 'unknown', 'unknown', 'no'],
      ['unknown', 'unknown', 'unknown', 'no'],
      ['unknown', 'unknown', 'no', 'no'],
      ['unknown', 'unknown', 'yes', 'yes'],
    ])
    // 結論が出た時刻には、根拠になる記録が画面に出ている。
    for (const c of claims)
      for (const t of times) {
        const { signs, state } = judge(c.value, t.value)
        const seen = received(t.value).filter((m) => signs[m.key] === 'for' || signs[m.key] === 'against')
        if (state !== 'unknown') expect(seen.length).toBeGreaterThan(0)
      }
  })

  it('ログの集計結果と本文の件数が、共通の記録と合う', () => {
    const { errors, people, unseen } = impactAt('12:15')
    expect([errors, people, unseen]).toEqual([147, 104, 48])
    expect(alb.errors.trim()).toBe('147 10.0.1.12:80 500 "GET https://events.example.com:443/reservations/:id')
    expect([alb.people, alb.unseen]).toEqual([people, unseen])
    expect(alb.line).toContain(`/reservations/${callers.ito}`)
    expect(measure('asked', 12).value).toBe(3)
    expect(measure('people', 12).value).toBe(104)
    // 500を受け取った人数は最初の1分から変わらず、完了画面を見ていない人だけが減る。
    const each = (way: (typeof ways)[number]['value']) => Array.from({ length: lastMinute }, (_, i) => measure(way, i + 1).value)
    expect(new Set(each('people'))).toEqual(new Set([104]))
    const left = each('unseen')
    expect(left).toEqual([...left].sort((a, b) => b - a))
    expect(left.at(-1)).toBe(impact.unseen)
    expect(crowd(15).reduce((n, s) => n + s.errors, 0)).toBe(errors)
    expect(crowd(15)[0].id).toBe(firstId)
  })

  it('3人で分担し、質問を指揮担当が受けた場合が、実際の時刻と合う', () => {
    const done = Object.fromEntries(
      plans.map(({ value }) => [value, [schedule(value).removed, schedule(value).posted].map(hourOf)]),
    )
    expect(done).toEqual({
      solo: ['12:29', '12:44'],
      pair: ['12:21', '12:32'],
      direct: ['12:27', '12:32'],
      trio: [timeOf('remove'), timeOf('notice')],
    })
    expect(schedule('solo').crew[0].shifts.filter((s) => s.from < minuteOf('12:22')).every((s) => s.key === 'declare' || s.key === 'question')).toBe(true)
    // 1人が同じ時刻に2つの作業をしない。
    for (const { value } of plans)
      for (const { shifts } of schedule(value).crew) for (let i = 1; i < shifts.length; i++) expect(shifts[i].from).toBeGreaterThanOrEqual(shifts[i - 1].to)
  })

  it('起きていることによって、選ぶ操作が変わる', () => {
    const good = (['page', 'post', 'paid'] as const).map((t) => (['keep', 'remove', 'stop'] as const).filter((a) => outcome(t, a).ok))
    expect(good).toEqual([['remove'], ['remove'], ['stop']])
    const failing = (t: 'page' | 'post' | 'paid', a: 'keep' | 'remove' | 'stop') =>
      serve(t, a).filter((s) => s.pool && (s.post === false || !s.page)).length
    expect(failing('page', 'remove')).toBe(0)
    expect(failing('page', 'stop')).toBe(1)
    expect(failing('paid', 'remove')).toBe(2)
  })

  it('お知らせに書く内容が足りないと疑問が残り、原因の推測は訂正が必要になる', () => {
    const facts = items.map((p) => p.key).filter((key) => key !== 'cause')
    for (const { value } of postTimes) {
      expect(noticeResult(value, facts).ok).toBe(true)
      expect(noticeResult(value, [...facts, 'cause']).ok).toBe(false)
      for (const key of facts) expect(noticeResult(value, facts.filter((k) => k !== key)).ok).toBe(false)
    }
    expect(doubts('12:24', facts).every((d) => !d.left.length)).toBe(true)
    expect(doubts('12:17', facts).map((d) => d.left.length)).toEqual([1, 1, 0])
    // 参加者向けの文に、内部の名前を書かない。
    for (const p of items) for (const { value } of postTimes) expect(p.text[value]).not.toMatch(/app0|500[^円]|ロードバランサー/)
  })
})

describe('第86章のサーバーの切り分け', () => {
  const { disk } = server
  it('ディスクの使用率とログの大きさが、障害の記録と本文に合う', () => {
    const percent = (host: server.Host) => Math.ceil((100 * server.usedMb(host)) / server.total)
    expect([percent('app02'), percent('app01'), server.clearedPercent()]).toEqual([100, 85, 77])
    expect(momentOf('full').code).toContain('100% /srv')
    expect(momentOf('clear').text).toContain('77%')
    expect([server.size(server.logSize('app02')), server.size(server.logSize('app01'))]).toEqual(['2.5G', '1.7G'])
    const [saved, normal] = [server.logs.app02.slice(0, 4).reduce((a, b) => a + b), server.logs.app01[1]]
    expect(server.size(saved)).toBe('1.2G')
    expect(server.logs.app02.slice(1, 3).every((mb) => mb > normal * 3)).toBe(true)
    for (const text of ['2.5GB', '1.7GB', '合計1.2GB', '77%', '20GB']) expect(serverText).toContain(text)
    // ターミナルに出す警告と使用率は、実行記録やほかの表と同じにする。
    const shown = server.consoleOf('app02').map((c) => c.output).join('\n')
    expect(shown).toContain(Object.keys(disk.full.journal)[0])
    expect(shown).toContain(`${momentOf('full').at}:07 +0900`)
    expect(server.consoleOf('app01').map((c) => c.cmd)).toEqual(server.consoleOf('app02').map((c) => c.cmd))
    for (const [, , found] of server.resourceRows()) expect(found).not.toContain('undefined')
  })

  it('容量が不足すると、完了画面だけが500になる', () => {
    const changed = server.requestRows().filter(([, , before, after]) => before !== after)
    expect(changed.map(([name, , before, after]) => [name, before, after])).toEqual([['GET /reservations/:id', '200', '500']])
    expect(disk.full.row.status).toBe('confirmed')
    expect(disk.full.written).toEqual({ rails: 0, nginx: 4 })
    const { info, debug } = disk.levels
    expect(debug.bytes['/reservations/:id'] / info.bytes['/reservations/:id']).toBeGreaterThan(3)
    expect(debug.sample.some((l) => l.includes('Reservation Load'))).toBe(true)
    expect(info.sample.some((l) => /Load|Render/.test(l))).toBe(false)
  })

  it('保存してから空にした場合だけ、完了画面とログの両方が残る', () => {
    expect(server.fixes.filter((f) => server.fixRows(f.value).ok).map((f) => f.value)).toEqual(['copy'])
    const { first, second, third, open_deleted } = disk.actions.rm
    expect([first.used, second.used, third.used]).toEqual(['100%', '100%', '1%'])
    expect(open_deleted).toEqual(['/srv/events/shared/log/production.log (deleted)'])
    expect(disk.actions.restart.second.page).toBe(500)
  })

  it('ロードアベレージが近い値でも、vmstatを見ると待っているものが分かる', () => {
    for (const state of ['disk', 'busy'] as const) expect(loadOf(state)[0]).toBeGreaterThan(cpus)
    expect([mean('disk', 'b'), mean('disk', 'id'), mean('busy', 'r'), mean('busy', 'id')]).toEqual([4, 0, 4, 0])
    expect(mean('disk', 'wa')).toBeGreaterThan(80)
    expect(mean('disk', 'us', 'sy')).toBeLessThan(15)
    expect(mean('busy', 'us', 'sy')).toBeGreaterThan(90)
    expect(mean('steal', 'st')).toBeGreaterThan(50)
    // 速さを制限すると、ほかの処理を待たせない。
    expect(countOf('disk')!).toBeGreaterThan(countOf('idle')! * 3)
    expect(countOf('limited')!).toBeLessThan(countOf('idle')! * 2)
    expect(loadOf('limited')[0]).toBeLessThan(cpus / 2)
    expect(pickState('disk').processes.match(/^D cp /gm)).toHaveLength(4)
    expect(states.filter((s) => pickState(s.value).ok).map((s) => s.value)).toEqual(['idle', 'limited'])
  })

  it('最初に異常が見つかる項目が原因と一致し、証明書の期限切れだけは接続の確認でも見つかる', () => {
    for (const row of server.matrix()) {
      expect(server.same[row.value].status).toBe(500)
      expect(server.checks[row.cells.indexOf(false)].value).toBe(row.value === 'certificate' ? 'refused' : row.value)
      expect(row.cells[server.checks.findIndex((c) => c.value === row.value)]).toBe(false)
    }
    expect(server.matrix().filter((r) => r.restarted === 200).map((r) => r.label)).toEqual(['例3'])
    expect(server.readCheck('files', 'files').text).toContain('1021個')
    expect(serverText).toContain('1,021個')
    const codes = (['name', 'refused', 'certificate'] as const).map((c) => server.same[c].checks.refused.exit)
    expect(codes).toEqual([6, 7, 60])
  })

  it('古い内容が残っている場所によって、必要な操作が違う', () => {
    const fresh = server.cases.map((c) => server.steps.filter((s) => server.isFresh(c.value, s.value)).map((s) => s.value))
    expect(fresh).toEqual([['deploy'], ['phased', 'restart', 'deploy'], ['clear'], ['restart']])
    const first = server.cases.map((c) => server.staleRows(c.value, 'none').find(([, , ok]) => !ok)![0])
    expect(first).toEqual(['current のリンク先', 'ワーカーが動いているリリース', 'Nginxのレスポンス（80番）', 'Pumaのプロセスの環境変数'])
    expect(server.staleRows('cache', 'none').at(-1)![1]).toContain('X-Cache-Status HIT')
  })

  it('停止条件のあるスクリプトは、どの状況でもログを失わない', () => {
    const { scripts } = disk
    const kept = (name: server.Script) => server.scenes.filter((s) => scripts[s.value][name].kept).map((s) => s.value)
    expect(kept('save_log')).toEqual(server.scenes.map((s) => s.value))
    expect(kept('clear_log')).toEqual(['full', 'low', 'other'])
    expect(server.scenes.every((s) => scripts[s.value].clear_log.exit === 0)).toBe(true)
    expect(server.scenes.filter((s) => scripts[s.value].save_log.exit).map((s) => s.value)).toEqual(['same', 'small', 'other'])
    expect(server.scenes.filter((s) => server.sceneResult(s.value).ok).map((s) => s.value)).toEqual(['full'])
    expect(server.sceneResult('other').text).toContain('91%')
    expect(serverText).toContain('使用率が91%')
  })
})

describe('第87章のDBの復元と照合', () => {
  const { record } = restore
  it('RPOとRTOを満たす方法が、起きたことによって変わる', () => {
    const good = (loss: restore.Loss, rpo: restore.Limit, rto: restore.Limit) =>
      restore.goalResult(loss, rpo, rto).rows.filter((r) => r[3] === '満たす').map((r) => r[0])
    expect(good('sql', 'short', 'long')).toEqual(['ダンプとバイナリログ'])
    expect(good('disk', 'short', 'long')).toEqual(['ダンプとバイナリログ', 'レプリカ'])
    expect(good('sql', 'short', 'short')).toEqual([])
    // 作業時間の仮定は、この日の復元の時刻と合わせる。
    expect(restore.minutes.load + restore.minutes.apply).toBe(spanOf(timeOf('restore'), timeOf('reached')))
  })

  it('誤ったSQLは300件を変え、レプリカにも届く', () => {
    expect(restore.wrongSql).toBe("UPDATE reservations SET status = 'cancelled' WHERE event_id = 12")
    expect(restore.wrongResult).toContain('Rows matched: 321  Changed: 300')
    const { before, after } = record.replica
    expect([before.db01.confirmed, before.db01.cancelled, after.db01.confirmed, after.db01.cancelled]).toEqual([300, 21, 0, 321])
    expect([before.db02, after.db02]).toEqual([before.db01, after.db01])
    // 切り替えた後に両方へ書き込むと、同じ予約番号が違う人に付く。
    expect(record.switch.db01.id).toBe(record.switch.db02.id)
    expect(record.switch.db01.name).not.toBe(record.switch.db02.name)
    expect(restoreText).toContain(`番号の${record.switch.db01.id}を使い`)
  })

  it('誤ったSQLの開始位置で止めると、直前の予約がそろう', () => {
    expect(restore.stopAt('before')).toBe(restore.near.wrong.from)
    expect(record.restore.before.count).toEqual(record.replica.before.db01)
    expect(record.status).toContain(`Exec_Source_Log_Pos: ${restore.stopAt('before')}`)
    expect(restore.eventRows()[0][0]).toBe(String(restore.stopAt('before')))
    expect(restore.stops.filter((s) => restore.stopResult(s.value).ok).map((s) => s.value)).toEqual(['before'])
    const applied = restore.stops.map((s) => restore.stopRows(s.value).filter((r) => r[2] === '適用した').length)
    expect(applied).toEqual([0, 3, 4, 5])
  })

  it('予約の種類ごとの結果を合計すると、戻し方ごとの記録と合う', () => {
    expect(restore.groups.map((g) => g.count)).toEqual([300, 1, 49, 1, 20, 1])
    for (const { value } of restore.ways) {
      const results = restore.groups.map((g) => ({ count: g.count, ...restore.effect(value, g) }))
      const total = (key: 'lost' | 'back') => results.filter((r) => r[key]).reduce((n, r) => n + r.count, 0)
      expect(total('lost')).toBe(record.ways[value].lost)
      expect(total('back') - record.targets.total).toBe(record.ways[value].revived)
      expect(restore.wayResult(value).ok).toBe(results.every((r) => r.ok))
    }
    expect(restore.ways.filter((w) => restore.wayResult(w.value).ok).map((w) => w.value)).toEqual(['targets'])
    expect(record.repair).toEqual(['300件を予約中に戻しました', '300件のはずが、0件でした'])
    expect([record.repaired.db01.confirmed, record.repaired.history, record.final.twice, record.deleted]).toEqual([346, 300, 0, 0])
  })

  it('受付を止めた時刻と定員から計算した人数が、記録と本文に合う', () => {
    const pause = minuteOf(timeOf('pause'))
    expect(restore.reopen(pause, '300').text).toContain(`予約中は${record.final.db01.confirmed}件で、定員を44人超えて`)
    expect(restore.reopen(pause, '350').text).toContain('残りは6席')
    expect(restore.reopen(restore.pauseRange[1], '300').text).toContain('定員を298人超えて')
    expect([record.final.db02.confirmed, record.final.capacity]).toEqual([record.final.db01.confirmed, 350])
    const spent = restore.spentRows().map((r) => parseInt(r[2]))
    expect(spent.reduce((a, b) => a + b)).toBe(spanOf(timeOf('wrong'), timeOf('reopen')))
    expect(spent[3] * 3).toBeLessThan(90)
    for (const text of ['321件', '21件を除く300件', '346件', '344件', '44人', '298人', '6席', '28分', '90分']) expect(restoreText).toContain(text)
  })
})

describe('第88章の通知と決済の補正', () => {
  const { record } = repair
  const inText = (...texts: string[]) => texts.forEach((t) => expect(repairText).toContain(t))
  const notUnique = 'ActiveRecord::RecordNotUnique'
  it('決済は、予約のステータスと組み合わせて数えると食い違いが見つかる', () => {
    expect(repair.audits.map((a) => repair.auditResult(a.value).text)).toEqual([
      '375件のうち、滞留が8件、結果不明が4件、失敗が2件あります。',
      '378件のうち、滞留が8件、結果不明が3件あります。',
      '378件のうち、滞留が3件、結果不明が3件、食い違いが8件あります。',
      '会員IDが374の人に、支払いの記録が2件あります。',
    ])
    for (const audit of repair.audits) expect(repair.auditResult(audit.value).rows.every((r) => r.at(-1))).toBe(true)
    expect(record.kinds).toEqual(['confirmed'])
    inText('375件のうち、361件は送信が終わって', '残りの14件', '8件のうち5件は、予約が')
  })

  it('予約番号ごとの説明が、2つのサービスの記録と合う', () => {
    const state = (id: number) => {
      const c = repair.caseOf(id)
      return [id, c.status, c.message?.state, c.mail, c.payment.state, c.charge?.status].map((v) => v ?? '―').join(' ')
    }
    expect(Object.values(repair.idsOf).flat().map(state)).toEqual([
      '5364 confirmed unknown msg_362 paid paid',
      '5367 confirmed unknown ― paid paid',
      '5373 held ― ― unknown paid',
      '5374 held ― ― unknown paid',
      '5376 held ― ― unknown ―',
      '5002 confirmed sent msg_2 refund_pending paid',
      '5187 cancelled sent msg_187 refund_pending paid',
      '5034 confirmed sent msg_34 refunded refunded',
      '5167 cancelled sent msg_167 paid paid',
    ])
    // Webhookを受け取ったのは、誤ったSQLを実行してからSidekiqを停止するまでの間。
    for (const id of [callers.ito, callers.aoki]) {
      const [[kind, at]] = repair.caseOf(id).events
      expect(kind).toBe('payment.paid')
      expect(minuteOf(at)).toBeGreaterThan(minuteOf(timeOf('wrong')))
      expect(minuteOf(at)).toBeLessThan(minuteOf(timeOf('pause')))
    }
    expect([repair.caseOf(callers.ito).events[0][1], repair.caseOf(callers.aoki).payment.changed]).toEqual(['14:26', '14:25'])
    // 決済どうしの照合では、予約と食い違う3件が見つからない。
    const found = record.reconciled.map(([id]) => id)
    expect(found).toHaveLength(11)
    for (const id of [...repair.refundedByMistake, 5167]) expect(found).not.toContain(id)
    expect(spanOf(repair.caseOf(5376).payment.changed, timeOf('audit'))).toBeGreaterThan(15)
    inText('14時26分に再送した', '14時25分に返金まで', '15時54分なので', '11件が見つかりました')
  })

  it('再送の方法と日時ごとの件数が、本文と合う', () => {
    const twice = (day: number) => record.resends.filter((r) => r.time === day).map((r) => r.twice)
    expect(record.resends.map((r) => r.way)).toEqual(repair.resends.flatMap((r) => [r.value, r.value]))
    expect(twice(10)).toEqual([364, 0, 0, 0])
    expect(twice(12)).toEqual([364, 364, 3, 0])
    expect(record.resends.find((r) => r.way === 'same' && r.time === 10)!.posted).toBe(9)
    expect(record.resends.every((r) => r.missing === 0 && r.failed === 2)).toBe(true)
    expect([record.delivered, record.expired]).toEqual([364, '404'])
    expect(record.unknowns.map((u) => [u.again.charges, u.inquire.charges, u.inquire.confirmed])).toEqual([
      [2, 1, 1],
      [2, 2, 1],
      [1, 0, 0],
    ])
    expect(record.unknowns.map((u) => [u.again.refused, u.inquire.refused])).toEqual([
      [null, null],
      ['Reservation::Conflict', notUnique],
      [null, null],
    ])
    inText('364人に2通届いた', '必要な9通だけ', '2通届いた人は3人に')
  })

  it('補正してから再開すると、誤った返金と返金漏れがなくなる', () => {
    const result = (fix: repair.Fix) => repair.restart(fix).rows.map((r) => r[2])
    expect(result('asis')).toEqual(['5002、5047、5093、5210、5266', '5167、5374', '5374、5376'])
    expect(result('paid')).toEqual(['―', '5167、5187、5203、5338、5374', '5374、5376'])
    expect(result('inquire')).toEqual(['―', '5167、5374', '5374、5376'])
    // 補正しなければ、問い合わせのジョブは2回とも5374で止まり、後ろの5376を処理しない。
    expect(record.restarts.map((r) => r.errors)).toEqual([...Array(3).fill([notUnique, notUnique]), [null, null]])
    expect(repair.fixes.filter((f) => repair.restart(f.value).ok).map((f) => f.value)).toEqual(['matched'])
    for (const r of record.restarts) expect(r.cancelled).toEqual(r.refunded)
    expect(record.corrections).toHaveLength(7)
    expect(repair.correctionRows().map((r) => r[1])).toEqual(['held → cancelled', 'refund_pending → paid', 'paid → refund_pending'])
    expect(record.same_person).toBe(false)
    expect(repair.afterRows().map((r) => r[2])).toEqual(['0件', '0件', '2件', '0件', '0件', '0件', '2件'])
    expect(record.after.twice).toBe(0)
    expect(Math.abs(spanOf(timeOf('pause'), timeOf('resume')) - 180)).toBeLessThan(5)
    inText('補正の記録は7件です', '約3時間は', `<code>${notUnique}</code>`)
  })

  it('相手に合わせた文だけが、3つの疑問に答える', () => {
    const said = (person: repair.Person, letter: repair.Letter) => repair.mail(person, letter).rows.map((r) => r[2])
    for (const { value } of repair.people) {
      expect(said(value, 'same')).toEqual(Array(3).fill('書かれていない'))
      expect(said(value, 'own')).toEqual(Array(3).fill('伝わる'))
    }
    expect(said('refund', 'back')).toEqual(['伝わる', '事実と違う', '伝わる'])
    expect(said('none', 'back')).toEqual(Array(3).fill('事実と違う'))
    expect(repair.recipientRows()[0][1]).toBe('296人')
    // 残りの席は、再開した後の予約中の件数から計算する。
    expect(repair.recipients.none.lines.todo).toContain(`残りは${350 - record.after.outcome.confirmed}席`)
  })
})

describe('第89章の情報漏えいの疑い', () => {
  const { record } = leak
  const inText = (...texts: string[]) => texts.forEach((t) => expect(leakText).toContain(t))
  it('記録を保存してから止めた場合だけ、リクエストを拒否し、記録も残る', () => {
    expect(leak.orders.filter((o) => leak.orderResult(o.value).ok).map((o) => o.value)).toEqual(['save'])
    const answered = leak.orders.map((o) => leak.orderOf(o.value).steps.flatMap((s) => ('status' in s && s.status !== 401 ? [s.status] : [])))
    expect(answered).toEqual([[409, 200], [], []])
    expect(leak.orders.map((o) => [leak.orderOf(o.value).logins, leak.orderOf(o.value).digest])).toEqual([[11, true], [0, false], [11, true]])
    // 記録を保存し、トークン、アカウントの順に止める。
    expect(leak.orderOf('save').steps.slice(0, 3).map((s) => `${s.at} ${s.key}`)).toEqual(['10:23 save', '10:24 token', '10:25 account'])
    expect(record.digest).toEqual({ characters: 64, name: '市民講座の案内サイト' })
    expect(record.check.split('\n').every((l) => l.endsWith('OK'))).toBe(true)
    expect(record.changed.split('\n').filter((l) => l.endsWith('FAILED'))).toEqual(['alb-0711.log.gz: FAILED'])
    inText('リクエストが2件届き', '10時24分からは401', '11時40分', '64文字')
  })

  it('認証情報を1つ変えるごとに、使える操作が減る', () => {
    const usable = record.rotation.map((r) => (['token', 'password', 'cookie', 'member'] as const).filter((key) => r[key] !== 401))
    expect(usable).toEqual([
      ['token', 'password', 'cookie', 'member'],
      ['password', 'cookie', 'member'],
      ['cookie', 'member'],
      ['member'],
      [],
    ])
    expect(leak.changes.map((c) => c.value)).toEqual(record.rotation.map((r) => r.step))
    expect(leak.changes.filter((c) => leak.changeResult(c.value).ok).map((c) => c.value)).toEqual(['logins'])
  })

  it('権限の範囲とアクセスログの件数が、本文と合う', () => {
    const seen = (c: leak.Credential) => leak.scopeResult(c, 'both').rows.map((r) => [r[1], r[2]].join(' '))
    expect(seen('token')).toEqual(['あり（201） 401が1件、409が1件、422が8件', 'あり（201） 0件', 'なし（404） 0件'])
    expect(seen('host')).toEqual([
      'あり（200） 200が3件',
      'あり（200） 401が1件',
      'なし（404） 404が1件',
      'なし（404） 0件',
      'あり（303） 0件',
    ])
    const applied = leak.requests.filter((r) => r.from === leak.stranger && r.request.startsWith('POST /api'))
    expect(applied.reduce((sum, r) => sum + r.count, 0)).toBe(10)
    expect(record.views).toHaveLength(3)
    // 知らない送信元がログインしたのは2回で、どちらもログイン記録と同じ時刻に見つかる。
    expect(leak.loginRows().filter((r) => r[2] === '分からない').map((r) => r[0])).toEqual(['7月12日22時41分7秒', '7月13日9時38分15秒'])
    expect(leak.loginRows().every((r) => r[2])).toBe(true)
    inText('10件の申し込みが届いて', '8件の422', '1件の401', '3回返していました', '2回ログインしていました')
  })

  it('連絡する相手の人数が、キャンセルした時刻と名簿を開かれた時刻に合う', () => {
    expect(record.people).toEqual({ now: 343, last: 344, views: 346, scope: 348 })
    expect(record.views.map((v) => v.people)).toEqual([346, 346, 344])
    for (const { value } of leak.counts) {
      const { people, rows } = leak.countResult(value)
      expect(people).toBe(record.people.now + rows.filter((r) => r.at(-1) === '入る').length)
    }
    expect(leak.counts.filter((c) => leak.countResult(c.value).ok).map((c) => c.value)).toEqual(['views'])
    // 3人とも、1回目に名簿を開かれた時刻より後にキャンセルしている。
    expect(record.gone.every((g) => g.at > record.views[0].time)).toBe(true)
    inText('343人に連絡すると、3人に届かない', '名簿は344人', '346人になり', '合わせて348人', '22時41分、22時43分、7月13日9時38分')
  })

  it('送信元を確認すると、新しいトークンが漏れても使われない', () => {
    const statuses = leak.restarts.map(({ value }) => {
      const r = leak.restartOf(value)
      return [r.guide, r.old, r.cookie, r.again, r.added]
    })
    expect(statuses).toEqual([
      [201, 401, 401, 201, 201],
      [201, 401, 401, 403, 403],
    ])
    expect(record.unregistered).toBe(403)
    expect(leak.auditRows()).toEqual([['7月14日14時20分31秒', '4', '192.0.2.15', '12', `${record.people.now}人`]])
  })
})

describe('第90章の再発防止策', () => {
  const { record } = postmortem
  const inText = (...texts: string[]) => texts.forEach((t) => expect(postmortemText).toContain(t))
  it('気づくまでと気づいた後の時間が、前の章の時刻と合う', () => {
    expect(postmortem.incidents.map((i) => [i.ttd, i.ttr])).toEqual([[12, 7], [6, 84], [4 * 1440 + 15 * 60 + 8, 5]])
    expect(postmortem.incidents.map((i) => i.share.toFixed(1))).toEqual(['63.2', '6.7', '99.9'])
    expect(postmortem.incidents.map((i) => postmortem.span(i.all))).toEqual(['19分', '90分', '4日15時間13分'])
    // 認証情報の時刻は、第89章の本文と実行記録に合わせる。
    expect(leakText).toContain('7月8日19時12分に追加')
    expect(leakText).toContain('7月13日10時20分')
    expect(leak.orderOf('save').steps.find((s) => s.key === 'account')!.at).toBe('10:25')
    const average = postmortem.incidents.reduce((sum, i) => sum + i.ttr, 0) / 3
    inText('4日15時間13分続き', '19分のうち12分', '99.9%', '90分のうち84分', `MTTRは${average}分`)
  })

  it('改善策を加えると、TTDとTTRのどちらかだけが短くなる', () => {
    const { page, data } = { page: { ttd: 12, ttr: 7 }, data: { ttd: 6, ttr: 84 } }
    const after = (trouble: postmortem.Trouble) =>
      Object.fromEntries(postmortem.plansOf(trouble).map(({ value }) => {
        const { now } = postmortem.replay(trouble, value)
        return [value, now && [now.ttd, now.ttr, now.harm]]
      }))
    expect(postmortem.replay('page', 'watch').was).toMatchObject({ ...page, end: '12:19', harm: '104人（500は150件）' })
    expect(postmortem.replay('data', 'watch').was).toMatchObject({ ...data, end: '15:50', harm: '44人' })
    expect(after('page')).toEqual({ watch: [2, 7, '104人（500は138件）'], runbook: [12, 3, '104人（500は147件）'], alert: null, fallback: null })
    expect(after('data')).toEqual({ watch: [1, 84, '15人'], drill: [6, 64, '44人'], delayed: [6, 56, '44人'], count: null })
    // 500を受け取る人が0人になっても、地図なしで表示する場合だけは、地図が表示されない影響が残る。
    expect(['alert', 'fallback'].map((plan) => postmortem.replay('page', plan).bars[1].note)).toEqual(['影響が出ない', '500は返らず、地図だけが表示されない'])
    // 一覧に書いた訓練の目標は、連絡を受けてから補正を終えるまでの合計と合う。
    const drill = postmortem.replay('data', 'drill').bars[1].parts.slice(1, 4)
    expect(drill.map((p) => p.name)).toEqual(['停止と判断', '復元', '照合と補正'])
    inText(`補正を終えるまでを${drill.reduce((sum, p) => sum + p.value, 0)}分以内`)
    // 訓練しても、ダンプの読み込みとバイナリログの適用にかかる時間は変わらない。
    expect(restore.minutes.load + restore.minutes.apply).toBe(28)
    inText('TTDは12分から2分', 'TTRが7分から3分', '84分から64分', 'TTRは56分', '残りの51分', '44人から15人', '訓練しても28分')
    inText('104人が完了画面で500を受け取った（合計150件）', `調査担当は${spanOf(timeOf('support'), timeOf('count'))}分でログを集計`)
  })

  it('誤ったSQLは、トランザクションの中で実行した場合だけ元に戻せる', () => {
    const left = Object.fromEntries(record.ways.map((w) => [w.name, [w.confirmed, w.cancelled]]))
    expect(left).toEqual({ plain: [0, 321], safe: [0, 321], transaction: [300, 21], no_where: [300, 21] })
    for (const way of ['plain', 'safe', 'transaction']) expect(record.ways.find((w) => w.name === way)!.output).toContain('Query OK, 300 rows affected')
    expect(record.ways.find((w) => w.name === 'no_where')!.output).toBe('ERROR 1175')
    expect(record.key).toBe('index_reservations_on_event_id')
    expect(postmortem.wayRows().map((r) => r.slice(1))).toEqual([['300件', '0件'], ['300件', '0件'], ['300件', '300件']])
  })

  it('テストは修正する前に失敗し、修正した後に成功する', () => {
    const { page, job } = record
    expect(page.before.match(/but it was :internal_server_error \(500\)/g)).toHaveLength(2)
    expect(page.after).toContain('2 examples, 0 failures')
    expect(job.before).toContain('ActiveRecord::RecordNotUnique')
    expect(job.after).toContain('1 example, 0 failures')
    const names = [...`${page.after}\n${job.after}`.matchAll(/^ {2}(\S.*)$/gm)].map((m) => m[1])
    expect(names).toHaveLength(3)
    for (const name of names) inText(`'${name}'`)
    expect(postmortem.failure).toContain(names[0])
  })

  it('しきい値ごとの時刻が、第86章のログの大きさから計算した使用率に合う', () => {
    const { alertAt, percentAt, fullAt } = postmortem
    expect(percentAt('app02', fullAt)).toBeCloseTo(100)
    expect(percentAt('app02', fullAt)).toBeCloseTo((100 * server.usedMb('app02')) / server.total)
    // app01 のログは、12時26分に60MBまで増えていた。
    expect(percentAt('app01', fullAt)).toBeCloseTo((100 * server.usedMb('app01')) / server.total, 0)
    const time = (limit: number) => alertAt(limit).rows[1].slice(1)
    expect(alertAt(80).rows.map((r) => r[1])).toEqual(['いつも超えている', 'いつも超えている'])
    expect(time(90)).toEqual(['7月8日16時48分', '1日19時間4分'])
    expect(time(98)).toEqual(['7月10日6時56分', '4時間56分'])
    // app01 も超えるしきい値では、app02 が超え続ける時刻を表示する。その直前の1分は下回っている。
    for (const [limit, date, at] of [[84, '7月7日3時46分', 226], [85, '7月8日0時46分', 1486]] as const) {
      expect(alertAt(limit).rows[1]).toEqual(['app02', `${date}からは、ずっと超えている`, '―'])
      expect([percentAt('app02', at - 1) < limit, percentAt('app02', at) >= limit]).toEqual([true, true])
    }
    const fine = Array.from({ length: 20 }, (_, i) => 80 + i).filter((limit) => alertAt(limit).ok)
    expect([fine[0], fine.at(-1), fine.length]).toEqual([86, 95, 10])
    inText('7月8日の16時48分', '7月10日の6時56分', '同じ80%')
  })

  it('曜日と、何も直さなくても起きない割合が本文と合う', () => {
    const weekday = (day: number, month = 7) => new Date(Date.UTC(2027, month - 1, day)).getUTCDay()
    expect([9, 10].map((d) => weekday(d))).toEqual([5, 6])
    // 会議、期限、訓練は平日に行う。
    expect([16, 20, 21, 23, 30].map((d) => weekday(d)).concat(weekday(6, 8)).every((d) => d > 0 && d < 6)).toBe(true)
    expect([postmortem.luckyOf('3', '3'), postmortem.luckyOf('12', '3')]).toEqual([37, 78])
    expect(Math.exp(-3 / 12)).toBeCloseTo(0.78, 2)
    inText('37チーム', '78チーム', '約0.78')
  })

  it('DBを切り替えた記録が本文と合う', () => {
    const { failover, times } = switching
    const has = (...texts: (string | number)[]) => texts.forEach((t) => expect(failoverText).toContain(`${t}`))
    has(`${times.failed}秒後に`, `${times.switched}秒後に名前`, `名前が変わるまでの${times.switched - times.failed}秒間は500エラー`, `故障から${times.switched - times.failed}秒`)
    const page = (way: switching.Way, setting: switching.Setting) => failover(way, setting).rows[2].spans.at(-1)!.name

    // 前のDBに接続し直すと、募集ページは表示できるのに、申し込みは再起動するまで失敗する。
    const stale = failover('stale', 'default')
    expect([stale.recovered, page('stale', 'default'), stale.restarted]).toEqual([undefined, 'db01で成功', { status: 201, server: 'db02' }])
    expect(stale.error).toContain('--read-only')

    expect(failover('cut', 'default').recovered).toBe(times.switched)
    const silent = failover('silent', 'default')
    expect([silent.recovered, silent.rows[1].spans.at(-1)!.name]).toEqual([undefined, '返らない'])
    expect(silent.longest).toBeGreaterThanOrEqual(60)

    // 上限を付けると、どの場合も再起動せずに db02 で申し込める。
    expect(switching.ways.map((w) => page(w.value, 'limits'))).toEqual(['db02で成功', 'db02で成功', 'db02で成功'])
    expect([failover('silent', 'limits').longest, failover('stale', 'limits').recovered]).toEqual([5, 10])
    has('申し込みは5秒でエラーになり')
  })
})
