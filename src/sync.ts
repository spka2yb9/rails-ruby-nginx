import { useSyncExternalStore } from 'react'
import { adopt, covers, currentRecords, formatRecords, merge, parseRecords, type Records, watch } from './progress'

/** GitHubのシークレットGistで、進捗をほかの端末と同期する。infra-learning の同期と同じ仕組み。 */
export const tokenPage = 'https://github.com/settings/tokens/new?scopes=gist'
const api = 'https://api.github.com/gists'
const mainFile = 'rails-lab-progress.json'
const deviceFile = /^rails-lab-progress-[a-f0-9]{32}\.json$/
const settingsKey = 'rails-lab:progress-sync'
const pollEvery = 60_000
const saveAfter = 1_000
const perPage = 100

const isGistId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{1,64}$/i.test(id)

interface Settings {
  token: string
  gistId: string
  /** この端末が書き込むファイルの名前に付ける */
  deviceId: string
}
function loadSettings(): Settings | undefined {
  try {
    const { token, gistId, deviceId } = JSON.parse(localStorage.getItem(settingsKey) ?? '')
    if (typeof token === 'string' && token && isGistId(gistId) && /^[a-f0-9]{32}$/.test(deviceId)) return { token, gistId, deviceId }
  } catch {
    /* 未接続として扱う */
  }
}

/** 画面にそのまま表示できる説明を持つ失敗 */
class SyncError extends Error {}

async function request(token: string, url: string, method = 'GET', body?: object): Promise<unknown> {
  const response = await fetch(url, {
    method,
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  })
  if (response.ok) return response.json()
  if (response.status === 401)
    throw new SyncError(
      'トークンが正しくないか、期限が切れています。' +
        (settings ? '「接続を解除」を押してから、新しいトークンで接続してください。' : '貼り付けたトークンを確認してください。'),
    )
  if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0')
    throw new SyncError('GitHubに送れるリクエストの上限に達しました。しばらくしてから、もう一度同期してください。')
  if (response.status === 403 || response.status === 404)
    throw new SyncError('Gistを読み書きできません。トークンに gist 権限があることと、Gistを削除していないことを確認してください。')
  throw new SyncError(`GitHubからエラーが返りました（HTTP ${response.status}）。しばらくしてから、もう一度同期してください。`)
}

interface Gist {
  id: string
  public: boolean
  files: Record<string, { content?: string; truncated?: boolean }>
  description?: string | null
  updated_at?: string
}
export type GistChoice = Pick<Gist, 'id' | 'description' | 'updated_at'>

const holdsProgress = (gist: Gist) => !gist.public && isGistId(gist.id) && Object.hasOwn(gist.files, mainFile)

/** 進捗を保存したGistを、ファイル名で探す。 */
async function findGists(token: string) {
  const found = new Map<string, GistChoice>()
  for (let page = 1; ; page++) {
    const list = (await request(token, `${api}?per_page=${perPage}&page=${page}`)) as Gist[]
    for (const gist of list.filter(holdsProgress))
      found.set(gist.id, { id: gist.id, description: gist.description, updated_at: gist.updated_at })
    if (list.length < perPage) return [...found.values()]
  }
}

/** 端末ごとのファイルを合わせて、1つの記録にする。 */
function readGist(gist: Gist & { truncated?: boolean }): Records {
  if (gist.truncated || !holdsProgress(gist)) throw new SyncError('進捗を保存したシークレットGistを読み込めませんでした。')
  return merge(
    ...Object.entries(gist.files)
      .filter(([name]) => name === mainFile || deviceFile.test(name))
      .map(([name, file]) => {
        const records = file.truncated ? undefined : parseRecords(file.content ?? null)
        if (!records) throw new SyncError(`Gistの ${name} を読み込めません。ファイルの内容を編集していないかを確認してください。`)
        return records
      }),
  )
}

interface State {
  gistId?: string
  /** 進捗を保存したGistが複数あるときの候補 */
  choices: GistChoice[]
  status: 'idle' | 'syncing' | 'synced' | 'error'
  error?: string
  syncedAt?: number
}
let settings = loadSettings()
let state: State = { gistId: settings?.gistId, choices: [], status: 'idle' }
let running: Promise<boolean> | undefined
let retryAt = 0
/** 取り込んだ記録を、この端末での変更と間違えて送り直さないための印 */
let adopting = false
const listeners = new Set<() => void>()
const update = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((f) => f())
}

/** 1つずつ実行し、結果を画面に反映する。成功すると true を返す。 */
function run(work: () => Promise<void>) {
  running ??= (async () => {
    update({ status: 'syncing', error: undefined })
    try {
      await work()
      retryAt = 0
      return true
    } catch (e) {
      retryAt = Date.now() + pollEvery
      const error = e instanceof SyncError ? e.message : '同期できませんでした。ネットワークの接続と、ブラウザがデータの保存を許可しているかを確認してください。'
      update({ status: 'error', error })
      return false
    } finally {
      running = undefined
    }
  })()
  return running
}

/** 読み込んで合わせ、Gistにない記録があれば書き込む。 */
async function exchange({ token, gistId, deviceId }: Settings, checkWrite = false) {
  // Gistには条件付きの更新がない。端末ごとに別のファイルへ書き、同時に更新しても互いの記録を消さないようにする。
  const work = async () => {
    const remote = readGist((await request(token, `${api}/${gistId}`)) as Gist)
    adopting = true
    adopt(remote)
    adopting = false
    const all = currentRecords()
    if (checkWrite || !covers(remote, all))
      await request(token, `${api}/${gistId}`, 'PATCH', { files: { [`rails-lab-progress-${deviceId}.json`]: { content: formatRecords(all) } } })
  }
  await (navigator.locks ? navigator.locks.request(`rails-lab-progress:${gistId}`, work) : work())
}

/** 保存先のGistを探すか作り、最初の同期まで行う。候補が複数あれば選んでもらうので、false を返す。 */
export async function connect(token: string, chosen?: string) {
  let connected = false
  await run(async () => {
    const found = chosen ? [{ id: chosen }] : await findGists(token)
    if (found.length > 1) return update({ status: 'idle', choices: found })
    const next = { token, gistId: found[0]?.id, deviceId: crypto.randomUUID().replaceAll('-', '') }
    if (next.gistId) await exchange(next, true)
    else {
      const files = { [mainFile]: { content: formatRecords(currentRecords()) } }
      const gist = (await request(token, api, 'POST', { description: 'Railsの実験室の進捗', public: false, files })) as Gist
      if (!isGistId(gist.id)) throw new SyncError('Gistを作成できませんでした。')
      next.gistId = gist.id
    }
    localStorage.setItem(settingsKey, JSON.stringify(next))
    settings = next
    connected = true
    update({ gistId: next.gistId, choices: [], status: 'synced', syncedAt: Date.now() })
  })
  return connected
}

export function syncNow() {
  const current = settings
  if (!current) return Promise.resolve(false)
  return run(async () => {
    await exchange(current)
    update({ status: 'synced', syncedAt: Date.now() })
  })
}

/** この端末に保存した接続設定だけを消す。Gistと、ブラウザにある記録は残す。 */
export function disconnect() {
  if (running) return
  localStorage.removeItem(settingsKey)
  settings = undefined
  update({ gistId: undefined, choices: [], status: 'idle', error: undefined, syncedAt: undefined })
}
export const forgetChoices = () => {
  if (state.choices.length) update({ choices: [] })
}

export const syncState = () => state
export const useSync = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    syncState,
    syncState,
  )

/** 変更の1秒後、1分ごと、画面に戻ったとき、オンラインに戻ったときに同期する。 */
export function startSync() {
  let timer: ReturnType<typeof setTimeout>
  const schedule = () => {
    if (adopting) return
    clearTimeout(timer)
    if (!settings) return
    timer = setTimeout(() => void (running ? running.then(schedule) : syncNow()), Math.max(saveAfter, retryAt - Date.now()))
  }
  // 別のタブで接続や解除をしたら、このタブにも反映する。
  const follow = (e: StorageEvent) => {
    if (e.key !== settingsKey && e.key !== null) return
    const reload = () => {
      settings = loadSettings()
      retryAt = 0
      update({ gistId: settings?.gistId, choices: [], status: 'idle', error: undefined, syncedAt: undefined })
      schedule()
    }
    if (running) void running.then(reload)
    else reload()
  }
  const poll = setInterval(schedule, pollEvery)
  const unwatch = watch(schedule)
  window.addEventListener('focus', schedule)
  window.addEventListener('online', schedule)
  window.addEventListener('storage', follow)
  schedule()
  return () => {
    clearTimeout(timer)
    clearInterval(poll)
    unwatch()
    window.removeEventListener('focus', schedule)
    window.removeEventListener('online', schedule)
    window.removeEventListener('storage', follow)
  }
}
