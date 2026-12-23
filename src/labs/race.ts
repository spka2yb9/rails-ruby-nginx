export type Actor = '伊藤' | '森'
export const actors: Actor[] = ['伊藤', '森']
type Status = 'ready' | 'checked' | 'waiting' | 'saved' | 'full'
export interface Race {
  states: Record<Actor, Status>
  saved: Actor[]
  owner?: Actor
  log: string[]
}

export function startRace(): Race {
  return { states: { 伊藤: 'ready', 森: 'ready' }, saved: [], log: [] }
}

export function action(state: Race, actor: Actor) {
  switch (state.states[actor]) {
    case 'ready':
      return '空席を確認する'
    case 'checked':
      return '予約を保存する'
    case 'waiting':
      return state.owner ? undefined : '空席を確認する'
    default:
      return undefined
  }
}

export function advance(state: Race, actor: Actor, lock: boolean): Race {
  if (!action(state, actor)) return state
  const next: Race = structuredClone(state)
  let message: string
  if (state.states[actor] === 'checked') {
    next.saved.push(actor)
    next.states[actor] = 'saved'
    next.owner = undefined
    message = '予約を保存してコミットしました。' + (lock ? 'ロックを解放しました。' : '')
  } else if (lock && state.owner) {
    next.states[actor] = 'waiting'
    message = state.owner + 'さんの処理がロックを解放するまで待ちます。'
  } else if (state.saved.length) {
    next.states[actor] = 'full'
    message = '予約はすでに2件です。満席のため予約できません。'
  } else {
    if (lock) next.owner = actor
    next.states[actor] = 'checked'
    message = (lock ? 'イベントの行をロックし、' : '') + '残り1席であることを確認しました。'
  }
  next.log.push(actor + 'さん　' + message)
  return next
}

export function suggested(state: Race): Actor | undefined {
  const available = actors.filter((actor) => action(state, actor))
  return available.find((actor) => state.states[actor] === 'ready') ?? available[0]
}
