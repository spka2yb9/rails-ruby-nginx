/* 進捗の保存と、GitHub Gistでの同期。端末は、モジュールを読み込み直して空の localStorage を渡したものとし、GitHubはメモリ上の偽物を使う。 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type Files = Record<string, { content: string; truncated?: boolean }>
interface Gist {
  id: string
  public: boolean
  description: string
  updated_at: string
  files: Files
}

function fakeGitHub() {
  const gists = new Map<string, Gist>()
  const calls: string[] = []
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const respond = async (address: string, init: RequestInit) => {
    const url = new URL(address)
    const method = init.method ?? 'GET'
    calls.push(method + ' ' + url.pathname)
    expect(url.origin).toBe('https://api.github.com')
    if ((init.headers as Record<string, string>).Authorization !== 'Bearer good') return json({}, 401)
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    if (url.pathname === '/gists' && method === 'GET') {
      const from = (Number(url.searchParams.get('page')) - 1) * 100
      return json([...gists.values()].slice(from, from + 100))
    }
    if (url.pathname === '/gists') {
      const id = gists.size.toString(16).padStart(32, 'a')
      gists.set(id, { id, updated_at: '2026-12-28T00:00:00Z', ...body })
      return json(gists.get(id), 201)
    }
    const gist = gists.get(url.pathname.split('/')[2])
    if (!gist) return json({}, 404)
    if (method === 'PATCH') Object.assign(gist.files, body.files)
    return json(gist)
  }
  return { gists, calls, respond }
}

/** 読み込み直しても同じ localStorage を渡せば、同じ端末を開き直したことになる。 */
async function device(saved = new Map<string, string>()) {
  vi.resetModules()
  const storage = {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  }
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('window', new EventTarget())
  const progress = await import('../src/progress')
  const sync = await import('../src/sync')
  const has = (id: string) => progress.currentRecords().get(id)?.value ?? null
  /** 端末を切り替えてから操作する。 */
  const on = <T>(work: () => T) => {
    vi.stubGlobal('localStorage', storage)
    return work()
  }
  return { ...progress, ...sync, saved, has, on }
}

let github: ReturnType<typeof fakeGitHub>
beforeEach(() => {
  github = fakeGitHub()
  vi.stubGlobal('fetch', github.respond)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('同期を付ける前に保存した記録を引き継ぎ、開き直しても残る', async () => {
  const saved = new Map([
    ['rails-lab:v2:read', '9/0 e6/1'],
    ['rails-lab:v2:skills', '使いやすい画面を作る\n曖昧な依頼を仕様にする'],
    ['rails-lab:v2:last', '9/1'],
  ])
  const a = await device(saved)
  expect(['read:9/0', 'read:e6/1', 'skill:使いやすい画面を作る', 'last'].map(a.has)).toEqual([true, true, true, '9/1'])
  a.markRead('10/0')
  a.clearRead(['9/0', '3/0'])
  const again = await device(saved)
  expect(['read:9/0', 'read:e6/1', 'read:10/0', 'read:3/0'].map(again.has)).toEqual([null, true, true, null])
  // 読んでいない節を消しても、記録は増やさない。
  expect(again.currentRecords().has('read:3/0')).toBe(false)
})

it('最初のページを開いただけでは、前回の続きを変えない', async () => {
  const a = await device()
  a.markLast('20/3')
  a.markLast('1/0')
  expect(a.has('last')).toBe('20/3')
})

it('別のタブが保存した記録を、上書きしない', async () => {
  const a = await device()
  const other = await device(a.saved)
  other.markRead('2/0')
  a.markRead('3/0')
  const again = await device(a.saved)
  expect(['read:2/0', 'read:3/0'].map(again.has)).toEqual([true, true])
})

it('2台の進捗を合わせ、消した記録はオフラインだった端末の古い記録で元に戻らない', async () => {
  const a = await device()
  a.markRead('9/0')
  a.markSkill('使いやすい画面を作る', true)
  expect(await a.connect('good')).toBe(true)
  expect(github.gists.size).toBe(1)
  const [gist] = github.gists.values()
  expect(gist.public).toBe(false)
  expect(Object.keys(gist.files)).toEqual(['rails-lab-progress.json'])
  expect(JSON.stringify(gist)).not.toContain('good')

  const b = await device()
  b.markRead('10/0')
  b.markLast('10/1')
  expect(await b.connect('good')).toBe(true)
  expect(github.gists.size).toBe(1)
  expect(['read:9/0', 'skill:使いやすい画面を作る'].map(b.has)).toEqual([true, true])
  // 端末ごとに別のファイルへ書く。
  expect(Object.keys(gist.files)).toHaveLength(2)

  expect(await a.on(a.syncNow)).toBe(true)
  expect(['read:10/0', 'last'].map(a.has)).toEqual([true, '10/1'])
  a.on(() => a.clearRead(['9/0']))
  await a.on(a.syncNow)
  await b.on(b.syncNow)
  await a.on(a.syncNow)
  expect([a.has('read:9/0'), b.has('read:9/0')]).toEqual([null, null])
  // もう一度読めば、両方で読了になる。
  b.on(() => b.markRead('9/0'))
  await b.on(b.syncNow)
  await a.on(a.syncNow)
  expect(a.has('read:9/0')).toBe(true)

  // 変更がなければ書き込まない。
  github.calls.length = 0
  await a.on(a.syncNow)
  expect(github.calls).toEqual(['GET /gists/' + gist.id])
})

it('時計が遅れている端末でも、見えている記録を消せる', async () => {
  const a = await device()
  a.adopt(new Map([['read:9/0', { updatedAt: Date.now() + 3_600_000, value: true }]]))
  a.clearRead(['9/0'])
  expect(a.has('read:9/0')).toBe(null)
})

it('101件目以降のGistも探し、進捗の保存先が複数あれば選んでもらう', async () => {
  const a = await device()
  await a.connect('good')
  const [first] = [...github.gists.values()]
  github.gists.clear()
  for (let i = 0; i < 100; i++) github.gists.set('c' + i, { ...first, id: 'c' + i, files: { 'memo.txt': { content: '' } } })
  github.gists.set('d1', { ...first, id: 'd1', public: true })
  github.gists.set(first.id, first)

  const b = await device()
  expect(await b.connect('good')).toBe(true)
  expect(b.syncState().gistId).toBe(first.id)

  github.gists.set('b2', { ...structuredClone(first), id: 'b2' })
  const c = await device()
  expect(await c.connect('good')).toBe(false)
  expect([c.syncState().status, c.syncState().choices.map((g) => g.id)]).toEqual(['idle', [first.id, 'b2']])
  expect(await c.connect('good', 'b2')).toBe(true)
  expect(c.syncState()).toMatchObject({ gistId: 'b2', choices: [], status: 'synced' })
  expect(github.calls.filter((call) => call.startsWith('POST'))).toHaveLength(1)
})

it('トークンが違う、Gistがない、ファイルが読めないときは、理由を表示し、記録を変えない', async () => {
  const a = await device()
  a.markRead('9/0')
  expect(await a.connect('bad')).toBe(false)
  expect(a.syncState().error).toContain('トークンが正しくないか')
  expect(a.saved.has('rails-lab:progress-sync')).toBe(false)

  await a.connect('good')
  const [gist] = github.gists.values()
  const { content } = gist.files['rails-lab-progress.json']
  for (const broken of ['{', '{"version":2,"records":{}}', '{"version":1,"records":{"read:1/1":{"updatedAt":-1,"value":true}}}']) {
    gist.files['rails-lab-progress.json'].content = broken
    expect(await a.syncNow()).toBe(false)
    expect(a.syncState().error).toContain('rails-lab-progress.json を読み込めません')
  }
  gist.files['rails-lab-progress.json'].content = content
  expect(await a.syncNow()).toBe(true)
  expect([a.syncState().error, a.has('read:9/0'), a.currentRecords().size]).toEqual([undefined, true, 1])

  github.gists.clear()
  expect(await a.syncNow()).toBe(false)
  expect(a.syncState().error).toContain('gist 権限')
})

it('変更の1秒後と1分ごとに同期し、取り込んだだけでは送らない。解除すると送らなくなる', async () => {
  const a = await device()
  await a.connect('good')
  const [gist] = github.gists.values()
  vi.useFakeTimers()
  const stop = a.startSync()
  await vi.advanceTimersByTimeAsync(1_000)
  github.calls.length = 0

  a.markRead('9/0')
  await vi.advanceTimersByTimeAsync(900)
  expect(github.calls).toEqual([])
  await vi.advanceTimersByTimeAsync(200)
  expect(github.calls).toEqual(['GET', 'PATCH'].map((m) => `${m} /gists/${gist.id}`))

  // ほかの端末が書いた記録は、1分以内に届く。
  gist.files['rails-lab-progress-' + 'f'.repeat(32) + '.json'] = {
    content: '{"version":1,"records":{"read:2/0":{"updatedAt":5,"value":true}}}',
  }
  github.calls.length = 0
  await vi.advanceTimersByTimeAsync(61_100)
  expect(a.has('read:2/0')).toBe(true)
  expect(github.calls.length).toBeLessThanOrEqual(2)

  a.disconnect()
  github.calls.length = 0
  a.markRead('3/0')
  await vi.advanceTimersByTimeAsync(180_000)
  expect(github.calls).toEqual([])
  expect([a.has('read:3/0'), a.saved.has('rails-lab:progress-sync')]).toEqual([true, false])
  stop()
})

it('接続設定は、読み込み直しても残る', async () => {
  const a = await device()
  await a.connect('good')
  const again = await device(a.saved)
  expect(again.syncState().gistId).toBe(a.syncState().gistId)
  expect(await again.syncNow()).toBe(true)
})
