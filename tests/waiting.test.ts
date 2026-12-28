import { describe, expect, it } from 'vitest'
import {
  hops,
  judge,
  logsAt,
  measures,
  pickTime,
  reach,
  routeData,
  segments,
  statements,
  tracePick,
} from '../src/labs/waiting/route'
import {
  choose,
  edits,
  forwardData,
  headerRows,
  hosts,
  keeps,
  pickLocation,
  reloadBeats,
  reloadErrors,
  rewrites,
  settings,
  turnRows,
  urls,
  ways,
} from '../src/labs/waiting/forward'
import {
  bufferPick,
  caseLogs,
  gatewayData,
  incidents,
  pickCase,
  sizePick,
  sources,
  trace,
  troubleRows,
} from '../src/labs/waiting/gateway'
import { gaps, pickReuse, reuseData, type Keepalive } from '../src/labs/waiting/reuse'
import unixSocket from '../examples/unix_socket/records.json'
import ports from '../examples/ports/records.json'
import {
  crashBeats,
  pickKind,
  pickQueue,
  pickSlow,
  processes,
  tally,
  threadsData,
  victim,
} from '../src/labs/waiting/threads'
import {
  allocatorRequests,
  allocatorRows,
  pickLoad,
  pickMemory,
  pickStart,
  pickViewer,
  preloadData,
} from '../src/labs/waiting/preload'
import { pickWay, sceneOf, shortage, ways as memoryWays } from '../src/labs/waiting/memory'
import * as status from '../src/labs/waiting/status'
import { callModes, pickCall, weatherData } from '../src/labs/waiting/weather'
import {
  check,
  clues,
  estimate,
  guesses,
  pickMany,
  pickStyle,
  poolData,
  samples,
} from '../src/labs/waiting/pool'

describe('第61章のリクエストの経路と権限', () => {
  it('ユーザーの操作とサーバーの状態によって、経路とログが変わる', () => {
    const ends = (v: Parameters<typeof hops>[0], s: Parameters<typeof hops>[1]) => hops(v, s).map((h) => h.to)
    expect(ends('asset', 'ok')).toEqual(['dns', 'lb', 'nginx1', 'browser'])
    expect(ends('page', 'down')).toEqual(['dns', 'lb', 'nginx1', 'nginx2', 'puma2', 'db', 'browser'])
    expect(ends('book', 'ok')).toContain('redis')
    expect(logsAt(hops('asset', 'ok'), 9).map((l) => l[0])).toEqual(['ロードバランサー', 'app01　Nginx'])
    expect(logsAt(hops('page', 'ok'), 9).map((l) => l[0])).toEqual([
      'ロードバランサー',
      'app01　Nginx',
      'app01　Rails',
      'db01　MySQL',
    ])
  })
  it('許可する接続元とサブネットの両方で、不要な接続を遮断する', () => {
    const open = (app: 'any' | 'lb', db: 'any' | 'app' | 'both', net: 'public' | 'private') =>
      reach({ app, db, net })
        .filter((r) => r.ok !== r.need)
        .map((r) => r.from + r.to)
    const near = ['job01app01', 'ロードバランサーdb01']
    expect(open('any', 'any', 'public')).toEqual(['ユーザーのパソコンapp01', 'ユーザーのパソコンdb01', ...near])
    expect(open('lb', 'app', 'public')).toEqual(['job01db01'])
    expect(open('lb', 'both', 'public')).toEqual([])
    expect(open('any', 'any', 'private')).toEqual(near)
  })
  it('DenyはAllowより優先され、書いていない操作は拒否される', () => {
    const able = (...a: Parameters<typeof statements>) =>
      judge(statements(...a))
        .filter((o) => o.ok)
        .map((o) => o.action)
    expect(able('all', false)).toHaveLength(5)
    expect(able('all', true)).toEqual(['s3:PutObject', 's3:GetObject', 's3:DeleteObject', 's3:GetObject'])
    expect(able('roster', false)).toEqual(['s3:PutObject', 's3:GetObject', 's3:DeleteObject'])
    expect(able('read', false)).toEqual(['s3:GetObject'])
  })
  it('リクエストIDをRailsに渡すと3つのログで見つかり、渡さないとNginxのログだけで見つかる', () => {
    const count = (...a: Parameters<typeof tracePick>) =>
      tracePick(...a).logs.map((l) => l.lines.filter((x) => x.on).length)
    expect(count('create', 'pass')).toEqual([1, 1, 4, 2])
    expect(count('create', 'none')).toEqual([1, 1, 0, 0])
    expect(count('asset', 'pass')).toEqual([1, 1, 0, 0])
    expect([tracePick('create', 'none').id, tracePick('create', 'none').railsId]).toEqual([
      '1d64ef03',
      'b3925c70',
    ])
    expect(tracePick('create', 'pass').railsId).toBe('1d64ef03')
    expect(JSON.stringify(routeData)).not.toMatch(/\/home|\/tmp/)
  })
  it('測る対象ごとに、最も長い区間が本文どおりになる', () => {
    const longest = (n: (typeof measures)[number]['value']) =>
      segments(n).reduce((a, b) => (b.value > a.value ? b : a)).name
    expect(longest('slow')).toBe('最初の1バイトまで')
    expect(longest('large')).toBe('残りの受信')
    expect(segments('again')[1].value).toBe(0)
    expect(pickTime('far').total).toBeGreaterThan(80)
    expect(pickTime('puma').total).toBeLessThan(20)
    for (const m of measures) for (const s of segments(m.value)) expect(s.value).toBeGreaterThanOrEqual(0)
  })
})

describe('第62章のリバースプロキシ', () => {
  it('location を選ぶ順番の説明が、実行結果と一致する', () => {
    for (const { value: url } of urls)
      for (const { value: host } of hosts)
        for (const { value: keep } of keeps) {
          const pick = { url, host, keep }
          const name = choose(pick).chosen?.name.replace('\\.(png|css|js)$', 'png|css|js') ?? ''
          expect([pick, name]).toEqual([pick, pickLocation(pick).location])
        }
    expect(pickLocation({ url: '/events/12/photo.png', host: 'events.example.com', keep: 'no' }).status).toBe(
      '404',
    )
    expect(
      pickLocation({ url: '/events/12/photo.png', host: 'events.example.com', keep: 'yes' }).status,
    ).toBe('200')
    // try_files では、消えたCSSへのリクエストもPumaに届く
    const lost = (keep: string) =>
      forwardData.locations.find((l) => l.path === '/assets/old.css' && l.host === 'events.example.com' && l.keep === keep)
    expect(lost('yes')).toMatchObject({ status: '404', location: '~* png|css|js' })
    expect(lost('try')).toMatchObject({ status: '404', location: '@puma' })
  })
  it('末尾のスラッシュでパスが変わり、転送先が停止していると別の転送先に再送する', () => {
    expect(rewrites.map((r) => [r.location, r.target, r.status, r.path])).toEqual([
      ['/api/', 'http://puma', '200', '/api/v1/events/12?page=2'],
      ['/api/', 'http://puma/', '404', '/v1/events/12?page=2'],
      ['/api/', 'http://puma/api/', '200', '/api/v1/events/12?page=2'],
      ['/api', 'http://puma/', '404', '//v1/events/12?page=2'],
    ])
    expect(turnRows('one').map((r) => r[2])).toEqual(['200', '502、次に 200', '200', '200', '200', '200'])
    expect(turnRows('one').every((r) => r[3] === '200')).toBe(true)
  })
  it('ヘッダーの設定とリクエストの送り方で、実際と違う項目が変わる', () => {
    const wrong = settings.map((s) =>
      ways.map((w) =>
        headerRows(s.value, w.value)
          .filter((r) => !r.ok)
          .map((r) => r.name),
      ),
    )
    expect(wrong[0][0]).toEqual(['Nginxが記録した接続元', 'request.host', '完了画面のURL'])
    expect(wrong[1][0]).toEqual(['Nginxが記録した接続元', 'request.ssl?', '完了画面のURL'])
    expect(wrong[1][1]).not.toContain('request.remote_ip')
    expect(wrong[2]).toEqual([[], [], []])
    expect(wrong[3]).toEqual([[], [], ['Nginxが記録した接続元', 'request.remote_ip']])
  })
  it('チェックに通っても502になる場合と、前の設定で動き続ける場合を区別する', () => {
    const end = Object.fromEntries(edits.map((e) => [e.value, reloadBeats(e.value).at(-1)!]))
    expect([end.right.live, end.right.answer]).toEqual(['9293番', '200 v2'])
    expect(end.right.out).toEqual(['200　X-Events-Release: v1'])
    expect([end.port.live, end.port.answer]).toEqual(['9294番', '502'])
    expect([end.colon.live, end.colon.answer, end.name.live, end.name.answer]).toEqual([
      '9292番',
      '200 v1',
      '9292番',
      '200 v1',
    ])
    expect(reloadErrors('colon')[0]).toContain('events.conf:3')
    expect(JSON.stringify(forwardData)).not.toMatch(/\/home|\/tmp/)
  })
})

describe('第63章のレスポンスの遅れとエラー', () => {
  it('バッファリングを有効にすると、Pumaが書き出す時間とほかのユーザーの待ち時間が短くなる', () => {
    const [on, off] = [bufferPick('on'), bufferPick('off')]
    // どの設定でも、募集ページの処理はレスポンスが届く前に始まる
    expect(gatewayData.buffers.filter((b) => b.page < b.served)).toHaveLength(3)
    expect(on.held * 3).toBeLessThan(off.held)
    expect(on.wait * 3).toBeLessThan(off.wait)
    expect(Math.abs(on.rows[0].spans[0].to - off.rows[0].spans[0].to)).toBeLessThan(200)
  })
  it('Nginxがファイルを送信すると、Pumaのスレッドはすぐに空き、ログインなしではダウンロードできない', () => {
    const [on, accel] = [bufferPick('on'), bufferPick('accel')]
    expect(accel.held * 10).toBeLessThan(on.held)
    expect(Math.abs(on.rows[0].spans[0].to - accel.rows[0].spans[0].to)).toBeLessThan(200)
    expect(gatewayData.guard).toEqual([401, 404])
  })
  it('接続を使い回すと、接続元のポート番号が足りなくならない', () => {
    expect(ports.runs.map((r) => [r.way, r.done, r.waiting])).toEqual([['each', 100, 101], ['reuse', 300, 1]])
    expect(ports.runs[0].error).toContain('EADDRNOTAVAIL')
    expect(ports.usual).toEqual([32768, 60999])
  })
  it('サイズの上限を超えたリクエストはRailsに届かず、413になる', () => {
    expect(gatewayData.sizes.map((s) => [s.status, s.reached])).toEqual([
      [201, true],
      [413, false],
      [413, false],
      [201, true],
      [201, true],
      [413, false],
    ])
    expect(sizePick('default', '2000000').error).toContain('too large body')
  })
  it('発生した問題ごとに、ステータスコード、保存の有無、エラーログが本文どおりになる', () => {
    const seen = ['ok', 'refused', 'connect', 'read', 'closed', 'app', 'client'].map((n) => [
      n,
      pickCase(n).status,
      pickCase(n).saved,
    ])
    expect(seen).toEqual([
      ['ok', 201, 1],
      ['refused', 502, 0],
      ['connect', 504, 0],
      ['read', 504, 1],
      ['closed', 502, 0],
      ['app', 502, 0],
      ['client', 0, 1],
    ])
    expect(caseLogs('refused').nginx[1]).toContain('Connection refused')
    expect(caseLogs('connect').nginx[1]).toContain('while connecting to upstream')
    expect(caseLogs('read').nginx[1]).toContain('while reading response header from upstream')
    expect(caseLogs('refused').nginx[0]).toContain('upstream_status=502')
    expect(caseLogs('client').nginx).toHaveLength(1)
    expect(caseLogs('client').nginx[0]).toContain(' 499 ')
    expect(caseLogs('closed').rails.some((l) => l.includes('Completed'))).toBe(false)
    expect(troubleRows('read')[2].spans[0].to).toBeGreaterThan(troubleRows('read')[0].spans[0].to)
    expect(JSON.stringify(gatewayData)).not.toMatch(/\/home|\/tmp/)
  })
  it('Nginxが閉じた直後に送ったときだけレスポンスが返らず、ログにも残らない', () => {
    const second = (t: Keepalive) => gaps.map((g) => pickReuse(t, g.value).second)
    expect(second('5s')).toEqual([200, null, 200])
    expect(second('75s')).toEqual([200, 200, 200])
    expect(gaps.map((g) => pickReuse('5s', g.value).reused)).toEqual([true, true, false])
    expect(pickReuse('5s', '5').events.map((e) => e.at)).toEqual([4.95, 5, 5.05])
    expect(pickReuse('5s', '5').log).toHaveLength(1)
    const [first, next] = pickReuse('5s', '8').log.map((l) => l.split(' ')[0])
    expect(first).not.toBe(next)
    for (const b of reuseData.burst) expect(b['200'] + (b.closed ?? 0)).toBe(b.count)
    expect(reuseData.burst.map((b) => b.closed ?? 0)).toEqual([0, 11, 0, 0])
    expect(Object.keys(reuseData.burst[1].errors)[1]).toBe('[alert] 20 worker_connections are not enough')
    expect(reuseData.warning).toContain('4096 worker_connections exceed open file resource limit: 1024')
    expect(reuseData.limited.message).toContain('Too many open files')
    expect(reuseData.limited.lines).toBeGreaterThan(10000)
  })
  it('サンプルごとに、ログの内容と一致する場所は1つだけになる', () => {
    const fit = incidents.map((i) => sources.filter((s) => trace(i.value, s.value).fits).map((s) => s.value))
    expect(fit).toEqual([['nginx'], ['rails'], ['nginx'], ['lb'], ['lb']])
  })
  it('ソケットのファイルに接続できない原因は、エラーログの番号で区別できる', () => {
    const number = (error = '') => /\((\d+): /.exec(error)?.[1]
    expect(unixSocket.cases.map((c) => [c.name, c.status, number(c.error ?? ''), c.left.length])).toEqual([
      ['ok', 200, undefined, 1],
      ['stopped', 502, '2', 0],
      ['killed', 502, '111', 1],
      ['denied', 502, '13', 1],
    ])
    const [file, port] = unixSocket.full
    expect([file.kind, file.statuses['502'], number(Object.keys(file.errors)[0])]).toEqual(['unix', 5, '11'])
    expect([port.kind, port.statuses['200']]).toEqual(['tcp', 8])
  })
})

describe('第64章のPumaの並行処理', () => {
  it('終了したワーカーの代わりを、同じマスタープロセスが起動する', () => {
    expect(processes.before.map((p) => p[1] === processes.before[0][0])).toEqual([false, true, true])
    expect(processes.after.map((p) => p[0])).not.toContain(victim)
    expect(processes.after).toHaveLength(3)
    expect(crashBeats[3].code).toContain('Worker 0')
    expect(new Set(threadsData.workers.during)).toEqual(new Set([processes.before[2][0]]))
  })
  it('スレッドが少ないほど待ち時間が長くなり、処理中の件数はスレッドの数を超えない', () => {
    const last = (s: '1x1' | '1x5' | '2x5', n: '4' | '12' | '24') => pickQueue(s, n).last
    expect(last('1x1', '12')).toBeGreaterThan(3 * last('1x5', '12'))
    expect(last('1x5', '24')).toBeGreaterThan(last('2x5', '24'))
    expect(last('1x5', '12')).toBeGreaterThan(880)
    expect(last('1x5', '12')).toBeLessThan(1000)
    expect(tally(pickQueue('1x5', '12').rows, 100)).toEqual({ running: 5, waiting: 7, done: 0 })
    const [a, b] = pickQueue('2x5', '24').share
    expect(a + b).toBe(24)
    expect(a).not.toBe(b)
    for (const q of threadsData.queues)
      for (let t = 0; t < 7000; t += 50)
        expect(tally(q.rows, t).running).toBeLessThanOrEqual(
          q.shape === '1x1' ? 1 : q.shape === '1x5' ? 5 : 10,
        )
  })
  it('I/O待ちはスレッドを、計算はプロセスを増やすと短くなる', () => {
    const total = (s: string, k: 'wait' | 'calc' | 'both') => pickKind(s, k).total
    expect(total('1x4', 'wait') * 3).toBeLessThan(total('1x1', 'wait'))
    expect(total('1x4', 'calc')).toBeGreaterThan(total('1x1', 'calc') * 0.9)
    expect(total('4x1', 'calc') * 1.5).toBeLessThan(total('1x4', 'calc'))
    expect(pickKind('4x1', 'wait').rows.filter((r) => r.name.endsWith('プロセス1'))).toHaveLength(2)
    expect(pickKind('4x1', 'wait').rows.some((r) => r.name.endsWith('プロセス4'))).toBe(false)
    expect(total('2x2', 'both')).toBeLessThan(total('1x4', 'both'))
  })
  it('Reactorがリクエストの残りを待つと、ほかのリクエストは待たない', () => {
    expect(pickSlow('true').wait).toBeLessThan(50)
    expect(pickSlow('false').wait).toBeGreaterThan(1100)
    expect(JSON.stringify(threadsData)).not.toMatch(/\/home|\/tmp/)
  })
})

describe('第65章のPumaの起動方法', () => {
  it('設定の組み合わせで、読み込む回数とタイミングが変わる', () => {
    const [yes, no] = ['yes', 'no'] as const
    const sum = (preload: 'yes' | 'no', eager: 'yes' | 'no') => {
      const r = pickLoad({ preload, eager })
      return [r.rails, r.event, r.late]
    }
    expect([sum(yes, yes), sum(yes, no), sum(no, yes), sum(no, no)]).toEqual([
      [1, 1, false],
      [1, 2, true],
      [2, 2, false],
      [2, 2, true],
    ])
    expect(pickLoad({ preload: 'yes', eager: 'no' }).table).toEqual([
      ['Railsとgem', '起動時', '', ''],
      ['Eventクラス', '', '最初のリクエスト時', '最初のリクエスト時'],
    ])
  })
  it('RSSの合計とPSSの合計では、多い少ないが逆になる', () => {
    const [shared, alone] = [pickMemory('yes', 'boot'), pickMemory('no', 'boot')]
    expect(shared.rss).toBeGreaterThan(alone.rss)
    expect(shared.pss).toBeLessThan(alone.pss)
    const pss = (['boot', 'read', 'gc', 'write'] as const).map((s) => pickMemory('yes', s).pss)
    expect(pss[1] - pss[0]).toBeLessThan(5)
    expect(pss[2]).toBeGreaterThan(pss[0] + 20)
    expect(pss[3]).toBeGreaterThan(pss[2])
  })
  it('短い測定では、jemallocのほうがメモリを多く使った', () => {
    expect(allocatorRows).toHaveLength(3)
    const [glibc, , jemalloc] = allocatorRows.map((r) => parseInt(r[2]))
    expect(jemalloc).toBeGreaterThan(glibc)
    expect(allocatorRequests).toBe(2000)
  })
  it('マスタープロセスで用意すると接続が共有されてスレッドが止まり、ワーカーで用意すると起きない', () => {
    const [parent, worker] = [pickStart('parent'), pickStart('worker')]
    expect([parent.wrong > 0, parent.alive, parent.moved, parent.lost]).toEqual([true, [false], [false], 0])
    expect(parent.warning[0]).toContain('WARNING: Detected 1 Thread')
    expect([worker.wrong, worker.alive, worker.moved, worker.warning]).toEqual([0, [true], [true], []])
  })
  it('メモリが足りなくなったときに止まる範囲は、systemdの設定とCSVの書き方で変わる', () => {
    const [stop, keep, lines, two, limit] = memoryWays.map((w) => sceneOf(w.value))
    const said = (s: typeof stop, text: string) => s.journal.find((j) => j.text.includes(text))
    expect([stop.policy, stop.restarts, keep.policy, keep.restarts]).toEqual(['stop', 1, 'continue', 0])
    const [failed, restart] = [said(stop, "Failed with result 'oom-kill'")!, said(stop, 'Scheduled restart job')!]
    expect(Math.round(restart.at - failed.at)).toBe(3)
    expect(stop.pages.failed).toBeGreaterThan(keep.pages.failed + 50)
    expect([keep, two].every((s) => s.kills.length > 0 && !said(s, 'Failed with result'))).toBe(true)
    // 空きメモリがなくなってから強制終了までは、ほとんど応答しない。
    expect(stop.kills[0].at).toBeGreaterThan(shortage('stop')[0].from)
    expect(stop.unfinished).toBeGreaterThan(0)
    // 1行ずつ書き出すと、4件とも保存できる。上限を決めると、おもにCSVが失敗する。
    const saved = (s: typeof stop) => s.exports.filter((e) => e.status === '200').length
    expect([lines.kills.length, lines.pages.failed, saved(lines)]).toEqual([0, 0, 4])
    expect(limit.pages.failed).toBeLessThan(5)
    expect(saved(limit)).toBeLessThan(2)
    // 空きがなくなったときだけ、ディスクから大量に読み直す（1秒に100MB以上）。
    const heaviest = (s: typeof stop) => Math.max(...s.reads.slice(2))
    expect(heaviest(stop)).toBeGreaterThan(100_000)
    expect([lines, limit].map(heaviest).every((kb) => kb < 5_000)).toBe(true)
    expect(limit.kills.every((k) => k.text.startsWith('Memory cgroup out of memory'))).toBe(true)
    expect(limit.lowest).toBeGreaterThan(300)
    expect(memoryWays.filter((w) => pickWay(w.value).ok).map((w) => w.value)).toEqual(['lines'])
    // 帯は、強制終了と再起動の時刻で区切る。
    for (const { value } of memoryWays)
      for (const { spans } of pickWay(value).rows) for (const { from, to } of spans) expect(to).toBeGreaterThanOrEqual(from)
    // systemdがPuma全体を停止した間は、どのワーカーの帯も途切れる。
    const booted = said(stop, 'booted in')!.at
    for (const { spans } of pickWay('stop').rows.filter((r) => r.name.startsWith('ワーカー')))
      expect([spans.length, spans[0].to <= failed.at, spans[1].from >= booted]).toEqual([2, true, true])
  })
  it('CurrentAttributes を使った場合だけ、別の人の名前が表示されない', () => {
    const ok = (['shared', 'thread', 'current'] as const).map((s) =>
      (['overlap', 'after'] as const).map((c) => pickViewer(s, c).ok),
    )
    expect(ok).toEqual([
      [false, false],
      [true, false],
      [true, true],
    ])
    expect(JSON.stringify(preloadData)).not.toMatch(/\/home|\/tmp/)
  })
})

describe('第66章のDBコネクション待ち', () => {
  it('トランザクションと connection は、レスポンスを待つ間もコネクションを占有する', () => {
    const held = (s: 'each' | 'within' | 'connection' | 'block') => pickStyle(s).held
    for (const s of ['within', 'connection'] as const) expect(held(s)).toBeGreaterThan(600)
    for (const s of ['each', 'block'] as const) expect(held(s)).toBeLessThan(100)
    expect(pickStyle('connection').rows[2].spans).toHaveLength(1)
  })
  it('上限2本では3人が待ち、タイムアウトを延ばすと例外は発生せずに長く待つ', () => {
    const [short, long, enough] = [
      pickMany('2', '1', 'within'),
      pickMany('2', '5', 'within'),
      pickMany('5', '5', 'within'),
    ]
    expect([short.waited, short.failed]).toEqual([3, 1])
    expect(short.error).toContain('ActiveRecord::ConnectionTimeoutError')
    expect(short.stat).toMatchObject({ size: 2, busy: 2, idle: 0, waiting: 3 })
    expect([long.waited, long.failed]).toEqual([3, 0])
    expect(long.longest).toBeGreaterThan(1100)
    expect([enough.waited, enough.failed, enough.stat.busy]).toEqual([0, 0, 5])
    for (const l of ['1', '5'] as const) expect(pickMany('2', l, 'each').waited).toBe(0)
    expect([poolData.stats.idle.busy, poolData.stats.leak.busy]).toEqual([0, 2])
  })
  it('サンプルごとに、ログの内容と一致する原因は1つだけになる', () => {
    const fit = samples.map((s) => guesses.filter((g) => check(s.value, g.value).fits).map((g) => g.value))
    expect(fit).toEqual(samples.map((s) => [s.value]))
    for (const s of samples) expect(clues(s.value).user).toBeGreaterThan(1000)
    expect(clues('lock').list[0]).toContain('FOR UPDATE')
    expect(clues('sql').list[0]).toContain('SLEEP(1.2)')
  })
  it('サーバーの台数、スレッド、コネクションの上限から、待つ場所と合計を計算する', () => {
    const base = { hosts: 2, workers: 2, threads: 5, pool: 5, busy: 30, limit: '60' } as const
    expect(estimate(base)).toEqual({
      processes: 4,
      using: 20,
      forPool: 0,
      forThread: 10,
      web: 20,
      total: 35,
      over: false,
    })
    expect(estimate({ ...base, threads: 10 })).toMatchObject({
      using: 20,
      forPool: 10,
      forThread: 0,
      total: 35,
    })
    expect(estimate({ ...base, threads: 10, pool: 10 })).toMatchObject({
      total: 55,
      over: false,
      forPool: 0,
      forThread: 0,
    })
    expect(estimate({ ...base, hosts: 3, threads: 10, pool: 10 })).toMatchObject({ total: 75, over: true })
    expect(poolData.total).toEqual({ before: 0, after: 10 })
    expect(poolData.refused.made).toBeGreaterThanOrEqual(6)
    expect(poolData.refused.failed).toBeGreaterThan(0)
    expect(poolData.refused.errors[0]).toBe('ActiveRecord::ConnectionNotEstablished (Too many connections)')
    expect(JSON.stringify(poolData)).not.toMatch(/\/home|\/tmp/)
  })
})

describe('第67章のPumaの状態', () => {
  it('Puma 6では、待っているリクエストがbacklogではなくRecv-Qに数えられる', () => {
    const waiting = unixSocket.queue.map((q) => [
      q.puma,
      Number(q.ss.split('\n')[1].split(/\s+/)[1]),
      q.workers.reduce((sum, w) => sum + w.backlog, 0),
    ])
    expect(waiting).toEqual([
      ['6.6.1', 4, 0],
      ['7.2.0', 0, 4],
    ])
    expect(unixSocket.queue.flatMap((q) => q.workers.map((w) => w.pool_capacity))).toEqual([0, 0, 0, 0])
  })
  it('stateファイルを読めるユーザーだけが、Pumaを停止できる', () => {
    const out = (p: 'default' | 'narrow', a: 'deploy' | 'report') =>
      status.pickPermission(p, a).commands.map((c) => c.output)
    expect(out('default', 'report')[0]).toContain('-rw-r--r--')
    expect(out('default', 'report')[2]).toBe('Command stop sent success')
    expect(out('default', 'report')[3]).toBe('')
    expect(out('narrow', 'report')[1]).toContain('Permission denied')
    expect(out('narrow', 'report')[3].split('\n')).toHaveLength(3)
    expect(out('narrow', 'deploy')[2]).toBe('Command stop sent success')
    expect(status.statusData.permission.old.ls.output).toContain('-rw-r--r--')
  })
  it('status はどの設定でも同じで、stats は両方を設定したときだけ取得できる', () => {
    const [none, url, both] = (['none', 'url', 'both'] as const).map((c) => status.pickControl(c).commands)
    for (const c of [none, url, both]) expect(c[0].output).toBe('Puma is started')
    expect(none[1].output).toContain('not available via pid only')
    expect(url[1].output).toContain('wrong auth token')
    const { worker_status } = JSON.parse(both[1].output.split('\n')[1])
    expect(worker_status.map((w: { pid: number }) => w.pid)).toEqual([2102, 2103])
    const { output } = status.statusData.permission.default.ps
    for (const i of [0, 1]) expect(output).toContain(`${2102 + i}  2101 puma: cluster worker ${i}`)
  })
  it('空きと待ちはワーカーごとに分かれ、送信直後は送信前の値のままになる', () => {
    const pick = (l: '4' | '10' | '14') => status.pickLoad(l, 'later')
    expect(pick('4').workers.map((w) => [w.working, w.pool_capacity])).toEqual([
      [2, 3],
      [2, 3],
    ])
    expect(pick('10').workers.map((w) => [w.busy_threads, w.backlog, w.pool_capacity])).toEqual([
      [6, 1, 0],
      [4, 0, 1],
    ])
    expect([pick('14').working, pick('14').waiting, pick('14').free]).toEqual([10, 4, 0])
    expect(pick('14').workers.every((w) => w.backlog > 0)).toBe(true)
    for (const l of ['4', '10', '14'] as const)
      expect(status.pickLoad(l, 'soon')).toMatchObject({ working: 0, waiting: 0, free: 10 })
  })
  it('サンプルごとに、コマンドの結果と一致する原因は1つだけになる', () => {
    const fit = status.cases.map((c) =>
      status.causes.filter((x) => status.check(c.value, x.value).fits).map((x) => x.value),
    )
    expect(fit).toEqual(status.cases.map((c) => [c.value]))
    expect(status.facts('busy')).toMatchObject({ queue: 0, waiting: 4, free: 0 })
    expect(status.facts('boot')).toMatchObject({ queue: 3, booted: false })
    expect(status.facts('port').port).toBe('9293')
    const cmds = status.cases.map((c) => status.caseCommands(c.value).map((x) => x.cmd))
    expect(new Set(cmds.map((c) => c.join())).size).toBe(1)
    expect(JSON.stringify(status.statusData)).not.toMatch(/\/home|\/tmp|control_auth_token: [0-9a-f]/)
  })
  it('外部サービスの遅れは、呼び出しを使わない申し込みも待たせる', () => {
    const { threads_doing: doing, retried } = weatherData
    expect(doing.single).toHaveLength(5)
    for (const lines of doing.single) expect(lines).toEqual(doing.single[0])
    expect(doing.single[0].at(-1)).toBe("app/models/weather_forecast.rb:5:in 'WeatherForecast.fetch'")
    expect(doing.cluster).toEqual([])
    expect(retried).toEqual([2, 1])

    const [none, limited, breaker] = callModes.map((m) => pickCall(m.value))
    for (const r of [none, limited, breaker]) expect([r.page.sent, r.booking.sent]).toEqual([48, 12])
    for (const { spans } of none.lanes) expect(spans.find((s) => s.name === '募集ページ')!.from).toBeLessThan(1000)
    expect([none, limited, breaker].map((r) => r.booking.got)).toEqual([2, 12, 12])
    expect(limited.booking.longest).toBeGreaterThan(3000)
    expect(breaker.booking.longest).toBeLessThan(1000)
    expect(breaker.page.got).toBe(48)
    expect(breaker.called).toBeLessThan(10)
    // 10秒の時点で待っていた呼び出しも数える。
    expect([none, limited].map((r) => r.called)).toEqual([10, 48])
  })
})
