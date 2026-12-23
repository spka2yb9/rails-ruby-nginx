export type Host = 'local' | 'staging'
export type Method = 'phased' | 'hot' | 'systemd'
export type Scenario = 'normal' | 'preload' | 'gem' | 'failure'
export type Version = 'v1' | 'v2'
export type Job = { host: Host; command: string } | { tick: true }
type PumaWorker = { pid: number; version: Version; phase: number }
type Sample = { status: number; ms: number; version?: Version; reason: string }
export const dir = '/srv/events'
export const control = 'bundle exec pumactl -S /srv/events/shared/puma.state '
export const commands: Record<Method, string> = {
  phased: control + 'phased-restart',
  hot: control + 'restart',
  systemd: 'sudo systemctl restart puma.service',
}
export const check = 'whoami && hostname && pwd && readlink -f current'
export const publish = 'bundle exec cap staging deploy'
export const rollback = publish + ':rollback'
export const curl = 'curl -i --max-time 1 http://localhost/events/7'
export const verify = control + 'stats && ' + curl
export const scenarios = {
  normal: 'アプリのコードだけを更新する',
  preload: 'preload_app! を有効にしている',
  gem: 'Puma本体も更新する',
  failure: 'v2の起動に失敗する',
}

export function initial(scenario: Scenario) {
  const state = {
    scenario,
    current: 'v1' as Version,
    master: 4100 as number | null,
    phase: 0,
    workers: [4101, 4102].map((pid) => ({ pid, version: 'v1', phase: 0 })) as (PumaWorker | null)[],
    nextPid: 4200,
    active: null as Method | null,
    lastMethod: null as Method | null,
    stage: 0,
    failed: false,
    inspected: false,
    deployed: false,
    verified: false,
    needsRestart: false,
    history: [] as Sample[],
    journal: [] as string[],
  }
  sample(state, 'デプロイ前')
  return state
}
export type DeployState = ReturnType<typeof initial>
export function live(s: DeployState) {
  return s.workers.filter((w): w is PumaWorker => !!w)
}
export function listener(s: DeployState) {
  return s.master !== null
}
export function response(s: DeployState): Omit<Sample, 'reason'> {
  const pool = live(s)
  if (!listener(s)) return { status: 502, ms: 3 }
  if (!pool.length) return { status: 0, ms: 1000 }
  return {
    status: 200,
    ms: pool.length === 1 ? 87 : 42,
    version: pool[s.history.length % pool.length].version,
  }
}
function sample(s: DeployState, reason: string) {
  s.history.push({ ...response(s), reason })
  s.journal.push(
    reason +
      '  master=' +
      (s.master ?? '-') +
      ' workers=' +
      live(s)
        .map((w) => w.pid + '(' + w.version + ')')
        .join(','),
  )
}
export function switchLink(s: DeployState, target: Version) {
  if (s.active) throw Error('Pumaの再起動の途中です。「時間を進める」を押して、起動結果を確認してください。')
  if (s.current === target) throw Error('current はすでに ' + target + ' を指しています。')
  s.current = target
  s.deployed = true
  s.verified = false
  s.needsRestart = true
  sample(s, 'current → ' + target)
}

export function blocked(s: DeployState, method: Method) {
  if (s.active) return 'Pumaの再起動の途中です。「時間を進める」を押して、起動結果を確認してください。'
  if (method === 'systemd') return ''
  if (!s.master || s.failed) return 'この演習では、起動に失敗した後はsystemdでサービス全体を再起動します。'
  if (method !== 'phased') return ''
  if (s.scenario === 'preload')
    return 'preload_app! が有効なので、アプリはマスタープロセスが読み込みます。マスタープロセスも起動し直す hot restart を選んでください。'
  if (s.scenario === 'gem')
    return 'マスタープロセスが読み込んだPuma本体も更新するので、hot restart か systemd を選んでください。'
  return ''
}
export function restart(s: DeployState, method: Method) {
  const why = blocked(s, method)
  if (why) throw Error('この演習の事前確認で中止しました。' + why)
  s.verified = false
  s.failed = false
  s.stage = 0
  s.active = method
  s.lastMethod = method
  if (method === 'phased') {
    s.phase++
    s.workers[0] = null
    sample(s, '1つ目のワーカーを停止')
  } else {
    if (method === 'systemd') s.master = null
    s.phase = 0
    s.workers = [null, null]
    sample(s, method === 'hot' ? 'exec でPumaを再起動' : 'サービスを停止')
  }
}
export function advanceTime(s: DeployState) {
  if (!s.active) throw Error('進行中の再起動はありません。')
  const spawn = () => ({ pid: s.nextPid++, version: s.current, phase: s.phase })
  if (s.scenario === 'failure' && s.current === 'v2') {
    if (s.active !== 'phased') s.master = null
    s.failed = true
    s.active = null
    sample(s, 'v2の起動に失敗（設定値が不足）')
    return
  }
  if (s.active === 'phased') {
    s.stage++
    if (s.stage === 1) {
      s.workers[0] = spawn()
      sample(s, '1つ目のワーカーが起動')
      return
    }
    if (s.stage === 2) {
      s.workers[1] = null
      sample(s, '2つ目のワーカーを停止')
      return
    }
    s.workers[1] = spawn()
  } else {
    if (!s.master) s.master = s.nextPid++
    s.workers = [spawn(), spawn()]
  }
  s.active = null
  s.needsRestart = false
  sample(s, 'ワーカーが2つとも起動')
}

export function instruction(s: DeployState, method: Method): Job & { label: string } {
  if (s.active) return { tick: true, label: '時間を進める' }
  if (s.failed && s.current === 'v2')
    return { host: 'local', command: rollback, label: 'v1にロールバックする' }
  if (!s.inspected && !s.deployed) return { host: 'staging', command: check, label: 'デプロイ先を確認する' }
  if (!s.deployed) return { host: 'local', command: publish, label: 'v2をデプロイする' }
  if (s.needsRestart)
    return {
      host: 'staging',
      command: commands[s.failed ? 'systemd' : method],
      label: s.failed ? 'v1を起動する' : '再起動を指示する',
    }
  return { host: 'staging', command: verify, label: s.verified ? 'もう一度確認する' : 'レスポンスを確認する' }
}
