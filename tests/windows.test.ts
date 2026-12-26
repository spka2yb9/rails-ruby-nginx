import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  callBeats,
  callers,
  describeTrial,
  designs,
  intakeData,
  pickCall,
  pickPlace,
  pickTrial,
  places,
  requests,
  rules,
  scenes,
  stillOpen,
} from '../src/labs/windows/intake'
import {
  describeReading,
  missing,
  pickCheck,
  pickDownloads,
  pickImport,
  pickRetry,
  report,
  rosterData,
  sheets,
  sizeOf,
} from '../src/labs/windows/roster'
import { accessSteps, apiData, broken, describeLimit, pickAccess, pickAnswer, pickLimit, shownBy } from '../src/labs/windows/api'
import { appChanges, changedBody, describeFetch, fetchWays, graphData, pickFetch, pickQuery, pickRun, shortSql, specData } from '../src/labs/windows/apiSpecs'
import {
  describeDesign,
  describeStory,
  designData,
  designs as noticeDesigns,
  fileMap,
  moveRows,
  pickSending,
  pickSteps,
  planTotal,
  requests as noticeRequests,
  sizeOf as designSize,
  smallest,
  specRows,
  stories,
  typoRows,
} from '../src/labs/windows/designs'
import {
  actorTest,
  bugs,
  causeRows,
  describeBug,
  describeData,
  describeDouble,
  doubleRows,
  failedIn,
  flakyData,
  found,
  fourth,
  inserted,
  pickData,
  pickDouble,
  runData,
  seedRows,
  specRows as bugRows,
  terminal,
} from '../src/labs/windows/flaky'
import { contrast, contrastRatio, describeLook, looks, passes, pickRepeat, scaleOf, speeds, systemData, waited, ways } from '../src/labs/windows/systemSpec'
import { lineCount, splitPatch } from '../src/labs/windows/trial'

const read = (path: string) => readFileSync('examples/' + path, 'utf8')
import slow from '../examples/slow_specs/records.json'
import pages from '../examples/accessibility/records.json'

describe('第47章の受付処理の置き場所', () => {
  it('本人の画面だけを修正すると、残りの2つから申し込める', () => {
    expect(stillOpen('none')).toEqual(['本人の画面', '主催者の代理入力', 'CSVのインポート'])
    expect(stillOpen('pause_web')).toEqual(['主催者の代理入力', 'CSVのインポート'])
    expect(stillOpen('pause_repeated')).toEqual([])
  })

  it('変更したファイルと行の数が、本文とdiffに合う', () => {
    const count = (r: (typeof requests)[number]['value'], d: (typeof designs)[number]['value']) => {
      const { files, examples } = pickTrial(r, d)
      expect(examples.every((e) => e.passed)).toBe(true)
      return [files.length, lineCount(files)]
    }
    expect(count('pause', 'repeated')).toEqual([3, 3])
    expect(count('pause', 'gathered')).toEqual([1, 1])
    expect(count('trim', 'repeated')).toEqual([1, 1])
    expect(count('trim', 'gathered')).toEqual([1, 1])
    expect(pickTrial('visit', 'repeated').files.map((f) => f.file)).toEqual(['visits_controller.rb'])
    expect(pickTrial('visit', 'gathered').files.map((f) => f.file)).toContain('booking_intake.rb')
    for (const t of intakeData.trials.filter((t) => t.patch)) {
      const parts = splitPatch(read(`intake/changes/${t.patch}.diff`))
      expect(parts.map((p) => [p.file, p.lines.filter((l) => l[0] === '+').length, p.lines.filter((l) => l[0] === '-').length])).toEqual(
        t.files.map((f) => [f.file, f.added, f.removed]),
      )
    }
    expect(describeTrial('pause', 'gathered')).toBe('1個のファイルで1行を変更しました。RSpecは9件のうち9件が成功しました。')
  })

  it('定員を確認する行は、経路ごとに書いたコードで3か所、共通化したコードで1か所にある', () => {
    const found = (dir: string) =>
      readdirSync('examples/intake/' + dir).filter((f) => read(`intake/${dir}/${f}`).includes('confirmed.count'))
    expect(found('repeated')).toHaveLength(3)
    expect(found('gathered')).toEqual(['booking_intake.rb'])
  })

  it('呼び出し元を変えても、予約の受付処理とテーブルの動きは同じになる', () => {
    for (const { value: scene } of scenes) {
      const inner = (from: (typeof callers)[number]['value']) =>
        callBeats(from, scene).filter((b) => b.lane > 1 && !b.code?.startsWith('source'))
      expect(inner('web')).toEqual(inner('host'))
      expect(inner('console')).toEqual(inner('host'))
      for (const { value } of callers) for (const b of callBeats(value, scene)) expect(b.text).toBeTruthy()
    }
    expect(['open', 'full', 'closed', 'blank'].map((s) => pickCall('host', s as 'open').result)).toEqual([303, 409, 409, 422])
    expect(pickCall('console', 'full').result).toBe('Reservation::Conflict: full')
    expect(pickCall('console', 'blank').result).toContain('RecordInvalid')
    expect(pickCall('host', 'open').saved).toMatchObject({ source: 'host', actor: [4] })
  })

  it('ルールごとに、期待どおりの結果になる場所が違う', () => {
    const off = Object.fromEntries(
      rules.map((r) => [r.value, places.map((p) => pickPlace(r.value, p.value).filter((x) => !x.fits).map((x) => x.job))]),
    )
    expect(off).toEqual({ name: [[], ['blank']], closed: [['move', 'erase'], []], log: [['host', 'move'], []] })
  })
})

describe('第48章の名簿のインポート', () => {
  it('文字コードをそろえてから読むと、どの名簿も読める', () => {
    for (const { value } of sheets) expect(describeReading(value, 'text').good).toBe(true)
    expect(describeReading('quoted', 'split').text).toContain('名前が途中で切れ')
    expect(describeReading('bom', 'csv').text).toContain('メールアドレスが nil になりました')
    expect(describeReading('cp932', 'csv').text).toContain('line 2')
  })

  it('名簿を開ける人が、使うURLによって変わる', () => {
    const readers = (url: 'own' | 'standard' | 'off') => pickDownloads(url).filter((d) => d.read).map((d) => d.who)
    expect(readers('standard')).toHaveLength(4)
    expect(readers('own')).toEqual(['host'])
    expect(readers('off')).toEqual([])
    expect(pickDownloads('off').every((d) => d.status === 404)).toBe(true)
    expect(rosterData.purge).toEqual({ before: { blobs: 1, files: 1, rows: 5 }, after: { blobs: 0, files: 0, rows: 5 }, attached: false })
  })

  it('エラーになったファイルは、ストレージにもテーブルにも残らない', () => {
    for (const f of ['big', 'image', 'book', 'header'] as const)
      expect(pickCheck(f)).toMatchObject({ status: 422, imports: 0, blobs: 0, files: 0, rows: 0 })
    for (const f of ['good', 'excel_type'] as const) expect(pickCheck(f)).toMatchObject({ status: 303, files: 1, rows: 5 })
    expect(pickCheck('image')).toMatchObject({ declared: 'text/csv', found: 'image/png' })
    expect(sizeOf(pickCheck('big').bytes)).toBe('1.4MB')
  })

  it('トランザクションの範囲によって、登録される人数が変わる', () => {
    const count = (scene: 'wrong' | 'short' | 'taken' | 'clean') =>
      (['each', 'all'] as const).map((way) => pickImport(way, scene).rows.filter((r) => r.state === 'booked').length)
    expect([count('wrong'), count('short'), count('taken'), count('clean')]).toEqual([[3, 0], [4, 0], [4, 0], [5, 5]])
    expect(report(pickImport('all', 'wrong').rows)).toBe(
      '4行目が「このメールアドレスの会員がいません」、5行目が「名前がありません」のため、5行とも登録していません。',
    )
  })

  it('2回目の後の予約は、同じ人が重ならず、送り方によって足りない人が出る', () => {
    for (const r of rosterData.again) expect(new Set(r.second.booked).size).toBe(r.second.booked.length)
    const lacks = (['each', 'all'] as const).map((way) =>
      (['roster', 'fixed', 'rest', 'resume'] as const).map((f) => missing(pickRetry(way, f).second.booked).length),
    )
    expect(lacks).toEqual([[2, 0, 0, 0], [5, 0, 3, 0]])
    expect(pickRetry('each', 'resume').first.rows.map((r) => r.state)).toEqual(['booked', 'booked', 'pending', 'pending', 'pending'])
    expect(pickRetry('all', 'resume').first.booked).toEqual([])
  })
})

describe('第49章の予約API', () => {
  it('同じ申し込みに、画面はHTML、APIはJSONを返し、残る予約は同じになる', () => {
    const status = (scene: 'open' | 'full' | 'blank' | 'again') => [pickAnswer(scene, 'web').status, pickAnswer(scene, 'api').status]
    expect([status('open'), status('full'), status('blank'), status('again')]).toEqual([[303, 201], [409, 409], [422, 422], [409, 409]])
    for (const a of apiData.answers) {
      expect(a.saved).toHaveLength(a.scene === 'open' || a.scene === 'again' ? 1 : 0)
      expect(a.cookie).toBe(a.from === 'web')
    }
    expect(JSON.parse(pickAnswer('again', 'api').body).error.code).toBe('already_booked')
  })

  it('予約できるのは、現在のトークンで担当のイベントに申し込んだときだけ', () => {
    expect(pickAccess('fresh', '7')).toMatchObject({ status: 201, added: 1 })
    expect(pickAccess('fresh', '8')).toMatchObject({ status: 404, added: 0 })
    for (const kind of ['none', 'wrong', 'old'] as const) expect(pickAccess(kind, '7')).toMatchObject({ status: 401, added: 0 })
    expect(accessSteps('fresh', '8').map((r) => r[1])).toEqual(['市民講座の案内サイトが見つかった', '担当のイベントにない', '実行していない'])
    expect(apiData.stored).toMatchObject({ digest: 64, same: false })
  })

  it('URLに付けたトークンだけが、アクセスログに残る', () => {
    expect(apiData.log.map((l) => l.includes('SAMPLE-TOKEN'))).toEqual([false, true])
    expect(JSON.stringify(apiData)).not.toMatch(/[0-9a-f]{64}/)
  })

  it('仕様書と照合したときだけ、名前、型、エラーコードの違いでテストが失敗する', () => {
    const failures = (check: 'status' | 'schema') => appChanges.map(({ value }) => pickRun(value, check).filter((r) => r.error).length)
    expect(failures('status')).toEqual([0, 0, 0, 0, 0])
    expect(failures('schema')).toEqual([0, 1, 1, 1, 0])
    expect(pickRun('rename', 'schema')[0].message).toMatch(/missing required parameters: id \(docs\/openapi\.yaml:71\)$/)
    expect(pickRun('newcode', 'schema')[2].message).toContain('"paused" isn\'t part of the enum')
    expect(JSON.parse(changedBody('newcode').body).error.code).toBe('paused')
    expect(JSON.parse(changedBody('add').body).reservation.source).toBe('api')
    expect(JSON.stringify(specData)).not.toMatch(/\/tmp|\/home|[0-9a-f]{64}/)
  })

  it('同じ画面のデータを取得する方法によって、リクエストとSQLの数が変わる', () => {
    expect(fetchWays.map(({ value }) => [pickFetch(value).requests.length, pickFetch(value).sql.length])).toEqual([[4, 7], [1, 2], [1, 4], [1, 2]])
    expect(describeFetch('resources')).toBe('リクエストは4回、受け取ったデータは合計984バイト、発行したSQLは7本です。')
    // どの方法でも、画面に並べる名前は同じになる。
    const names = (way: 'graphql' | 'batched') =>
      JSON.parse(pickFetch(way).requests[0].body).data.events.map((e: { title: string; reservations: { name: string }[] }) => ({
        title: e.title,
        names: e.reservations.map((r) => r.name),
      }))
    const screen = JSON.parse(pickFetch('screen').requests[0].body)
    expect([names('graphql'), names('batched')]).toEqual([screen, screen])
    expect(shortSql(pickFetch('batched').sql[1])).toBe("SELECT * FROM reservations WHERE status = 'confirmed' AND event_id IN (7, 9, 12) ORDER BY id ASC")
  })

  it('誤ったクエリと深すぎるクエリにも200を返し、SQLは発行しない', () => {
    expect(graphData.queries.map((q) => [q.kind, q.status, q.sql])).toEqual([['ok', 200, 2], ['typo', 200, 0], ['deep', 200, 0]])
    expect(JSON.parse(pickQuery('typo').body).data).toBeUndefined()
    expect(pickQuery('deep').body).toContain('exceeds max depth of 5')
    const sizes = graphData.nested.map((n) => n.bytes)
    sizes.slice(1).forEach((b, i) => expect(b / sizes[i]).toBeGreaterThan(2.5))
  })

  it('数える単位によって、429になる案内サイトが変わる', () => {
    expect(pickLimit('address').calls.map((c) => c.status)).toEqual([201, 201, 429, 201])
    expect(pickLimit('client').calls.map((c) => c.status)).toEqual([201, 201, 201, 429])
    expect(describeLimit('address')).toBe('3回目に届いた学校の案内サイトのリクエストに429を返しました。')
    expect(describeLimit('client')).toBe('4回目に届いた市民講座の案内サイトのリクエストに429を返しました。')
  })

  it('レスポンスの変更ごとに、案内サイトの画面が動くかどうか', () => {
    const count = (reader: 'by_code' | 'by_text') =>
      (['none', 'add', 'rename', 'type', 'wording', 'newcode'] as const).map((c) => broken(c, reader).length)
    expect(count('by_code')).toEqual([0, 0, 1, 0, 0, 0])
    expect(count('by_text')).toEqual([0, 1, 1, 1, 1, 1])
    expect(shownBy('newcode', 'by_code')[1].text).toBe('申し込めませんでした')
  })
})

describe('第51章の設計案の比較', () => {
  it('真偽値の3つのカラムでは矛盾した表示になり、状態の1つのカラムではエラーになる', () => {
    const last = (way: 'flags' | 'state', story: (typeof stories)[number]['value']) => pickSteps(way, story).at(-1)!
    const wanted = { clean: '完了', retry: '完了', again: '完了', skip: '待機中' }
    for (const { value } of stories) {
      expect(last('state', value).label).toBe(wanted[value])
      expect(describeStory.state[value].good).toBe(true)
      expect(last('flags', value).label === wanted[value]).toBe(describeStory.flags[value].good)
    }
    expect(last('flags', 'retry')).toMatchObject({ row: { failed: true, finished: true }, label: '失敗' })
    expect(designData.moves.filter((m) => m.to)).toHaveLength(4)
    expect(moveRows).toHaveLength(4)
    expect(typoRows.map((r) => r[2])).toEqual(['finish', 'uploaded', 'uploaded'])
  })

  it('設計案と仕様変更ごとに、変更したファイルと行の数が本文に合う', () => {
    const table = noticeRequests.slice(1).map((r) => noticeDesigns.map((d) => designSize(d.value, r.value)))
    expect(table.map((row) => row.map((c) => c.files))).toEqual([[3, 4, 2], [1, 3, 3], [2, 3, 1]])
    expect(table.map((row) => row.map((c) => c.lines))).toEqual([[17, 24, 15], [7, 9, 9], [11, 13, 6]])
    for (const d of noticeDesigns) for (const r of noticeRequests) expect(describeDesign(d.value, r.value)).not.toContain('中0件が成功')
    for (const t of designData.trials) expect(t.examples.every((e) => e.passed)).toBe(true)
    for (const t of designData.trials.filter((t) => t.request)) {
      const parts = splitPatch(read(`designs/changes/${t.request}_${t.design}.diff`))
      expect(parts.flatMap((p) => p.lines).join('\n')).not.toContain('region')
      const count = (lines: string[], mark: string) => lines.filter((l) => l[0] === mark).length
      expect(parts.map((p) => [p.file, count(p.lines, '+'), count(p.lines, '-')])).toEqual(t.files.map((f) => [f.file, f.added, f.removed]))
    }
    expect(fileMap('by_class', 'summary')[2].files.find((f) => f.file === 'roster_notice.rb')?.change).toBe('+0　−6')
  })

  it('送信先を変えても予約は保存され、引数で受け取るコードのテストだけが送信のコードの変更に影響されない', () => {
    expect(designData.sending.every((s) => s.booked === 1)).toBe(true)
    expect(pickSending('stopped').error).toContain('ECONNREFUSED')
    expect(pickSending('smtp').smtp[0]).toContain('予約を受け付けました')
    expect(specRows.map((r) => r.slice(1))).toEqual([['4行', '成功', '失敗'], ['1行', '成功', '成功']])
  })

  it('仕様変更の回数によって、変更量が少ない案が変わる', () => {
    const place = { kiosk: 0, place: 6, summary: 0 }
    expect(noticeDesigns.map((d) => planTotal(d.value, place).files)).toEqual([6, 18, 18])
    expect(smallest(place)).toEqual({ files: ['案A'], lines: ['案A'] })
    expect(smallest({ kiosk: 4, place: 0, summary: 0 })).toEqual({ files: ['案C'], lines: ['案C'] })
    for (let k = 0; k <= 6; k++) for (let p = 0; p <= 6; p++) for (let s = 0; s <= 6; s++)
      if (k + p + s) expect(Object.values(smallest({ kiosk: k, place: p, summary: s })).flat()).not.toContain('案B')
  })
})

describe('第52章のテストの設計', () => {
  it('作り方ごとのINSERTの回数と、残る行数が本文に合う', () => {
    expect((['build', 'build_stubbed', 'create'] as const).map(inserted)).toEqual([0, 0, 4])
    expect(pickData('build', 'none').persisted).toBe(false)
    expect(pickData('build_stubbed', 'none').persisted).toBe(true)
    expect(pickData('list', 'none').events).toBe(3)
    expect(pickData('shared', 'none').events).toBe(1)
    expect([fourth('list').error, fourth('shared').error]).toEqual([null, 'Conflict: full'])
    for (const d of flakyData.data.filter((x) => x.cleanup === 'rollback')) {
      expect(Object.values(d.after)).toEqual([0, 0, 0])
      expect(Object.values(d.outside)).toEqual([0, 0, 0])
    }
    expect(describeData('create', 'none').text).toContain('4行がテストの後にも残っています')
    expect(describeData('create', 'rollback').good).toBe(true)
  })

  it('テストの送信先ごとに、検出できる変更が違う', () => {
    expect(doubleRows).toEqual([
      ['double', '検出できない', '検出できない', '検出できない'],
      ['instance_double', '検出できた', '検出できた', '検出できない'],
      ['ListMailbox', '検出できない', '検出できない', '検出できない'],
      ['ローカルのSMTPサーバー', '検出できた', '検出できた', '検出できた'],
    ])
    expect(pickDouble('double', 'none').sent).toBe(true)
    expect(describeDouble('instance_double', 'lost').good).toBe(false)
    for (const change of ['renamed', 'argument', 'lost'] as const) expect(pickDouble('smtp', change).sent).toBe(false)
  })

  it('同じ4件が、範囲、時刻、同時に動く別のテストによって失敗する', () => {
    const names = (c: Parameters<typeof failedIn>[0]) => failedIn(c).map((t) => t.id)
    expect(names({ scope: 'all', clock: 'night', other: true })).toHaveLength(4)
    expect(names({ scope: 'alone', clock: 'morning', other: false })).toEqual([])
    expect(names({ scope: 'all', clock: 'morning', other: false })).toEqual(['roster', 'notice'])
    expect(causeRows.map((r) => r.slice(1).indexOf('失敗'))).toEqual([1, 2, 0, 0])
    expect(causeRows.every((r) => r.filter((c) => c === '失敗').length === 1)).toBe(true)
    expect(seedRows.filter((r) => r[1] === 'なし').map((r) => r[0])).toEqual(['2', '8'])
    const night = terminal({ scope: 'all', clock: 'night', other: true })
    for (const part of ['6 examples, 4 failures', `Randomized with seed ${runData.seed}`, 'got: 5', 'RecordNotFound']) expect(night).toContain(part)
    expect(runData.fixed.output).toContain('6 examples, 0 failures')
    expect(runData.bisect).toContain('from 4 to 1')
    expect(runData.bisect).toContain('seats_left_spec.rb[1:1]')
    expect(JSON.stringify(runData) + JSON.stringify(flakyData)).not.toMatch(/\/home|\/tmp|LAB_PASSWORD/)
  })

  it('ボタンを押した後の確認は、画面の文字を待つときだけ、処理時間がばらついても成功する', () => {
    const counts = Object.fromEntries(ways.map((w) => [w.value, speeds.map((s) => passes({ way: w.value, speed: s.value }))]))
    expect(counts.now[0]).toBeGreaterThan(0)
    expect(counts.now[0]).toBeLessThan(10)
    expect(counts.now.slice(1)).toEqual([0, 0])
    expect(counts.sleep[0]).toBe(10)
    expect(counts.sleep[1]).toBeGreaterThan(0)
    expect(counts.sleep[1]).toBeLessThan(10)
    expect(counts.sleep[2]).toBe(0)
    expect(counts.text).toEqual([10, 10, 0])
    for (const way of ['now', 'sleep', 'text'] as const)
      for (const { value: speed } of speeds) {
        const { runs, message } = pickRepeat({ way, speed })
        expect(runs).toHaveLength(10)
        // 予約を保存した後に確認した回だけが成功する。
        expect(runs.map((r) => r.passed)).toEqual(runs.map((r) => r.saved <= r.checked))
        expect(Math.max(...runs.map((r) => r.checked))).toBeLessThanOrEqual(scaleOf({ way, speed }))
        expect(message === null).toBe(runs.every((r) => r.passed))
      }
    for (const r of pickRepeat({ way: 'text', speed: 'slow' }).runs) expect(Math.abs(r.checked - 2000)).toBeLessThan(400)
    expect(waited({ way: 'sleep', speed: 'fast' })).toBeGreaterThanOrEqual(1000)
    expect(waited({ way: 'text', speed: 'fast' })).toBeLessThan(200)
    expect(systemData.same_connection).toEqual([true])
    expect(systemData.system_milliseconds).toBeGreaterThan(systemData.request_milliseconds * 10)
  })

  it('画面のJavaScriptの間違いは、システムスペックだけが見つける', () => {
    const passed = (output: string) => output.includes('1 example, 0 failures')
    expect(Object.values(systemData.apps).every((a) => passed(a.requests))).toBe(true)
    expect(Object.entries(systemData.apps).flatMap(([name, a]) => (passed(a.system) ? [name] : []))).toEqual(['before', 'script', 'no_token_default'])
    expect(systemData.apps.params.system).toContain('expected to find text "受け付けました"')
    expect(systemData.apps.params.console.join()).toContain("reading 'value'")
    expect(systemData.apps.page_default.console.join()).toContain("reading 'content'")
    expect(JSON.stringify(systemData)).not.toMatch(/\/home|\/tmp\/|127\.0\.0\.1|LAB_PASSWORD/)
  })

  it('画面を調べるテストは、文字の色の問題だけを見つける', () => {
    const passed = (output: string) => output.includes('1 example, 0 failures')
    expect(Object.values(pages).every((p) => passed(p.booking))).toBe(true)
    expect([passed(pages.before.page), passed(pages.fixed.page)]).toEqual([true, true])
    expect(contrast).toContain('color contrast of 1.97')
    expect(contrast).toMatch(/4\.5:1$/)
    expect(pages.design.page.match(/dequeuniversity/g)).toHaveLength(1)
  })

  it('実習のコントラスト比は、検査の出力とWCAGの例に合う', () => {
    const { text, back } = looks.find((l) => l.value === 'design')!
    expect(pages.design.page).toContain(`contrast of ${contrastRatio(text, back)} (foreground color: ${text}, background color: ${back}`)
    expect([contrastRatio('#000000', '#ffffff'), contrastRatio('#ffffff', '#ffffff')]).toEqual([21, 1])
    expect(looks.map((l) => describeLook({ look: l.value, name: '青木 葵' }).good)).toEqual([true, false, true])
    expect(describeLook({ look: 'design', name: '' }).rows.filter((r) => !r.fit)).toHaveLength(3)
  })

  it('履歴の不具合だけは、テストを追加するまで見つからない', () => {
    expect(found('none', true)).toEqual([])
    expect(found('capacity', false).map((f) => f.layer)).toEqual(['予約の受付処理', '画面とAPI'])
    expect(found('organizer', false).map((f) => f.layer)).toEqual(['画面とAPI'])
    expect(bugs.slice(1).filter((b) => !describeBug(b.value, false).good).map((b) => b.value)).toEqual(['actor'])
    expect(found('actor', true)).toEqual([{ layer: '予約の受付処理', name: actorTest }])
    expect(bugRows.at(-1)!.slice(1)).toEqual(['なし', 'テストがない'])
  })
})

it('必要なテストだけで予約を作ると、INSERTも所要時間も減る', () => {
  expect(slow.before.factories).toMatch(/account\s+209\s/)
  expect(slow.after.inserts).toBeLessThan(slow.before.inserts / 3)
  expect(slow.after.seconds).toBeLessThan(slow.before.seconds / 2)
})
