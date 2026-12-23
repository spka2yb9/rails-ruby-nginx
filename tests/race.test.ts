import { describe, it, expect } from 'vitest'
import { startRace, advance, actors, action, suggested, type Race } from '../src/labs/race'
import records from '../examples/records.json'

function endings(state: Race, locked: boolean): Race[] {
  const allowed = actors.filter((person) => action(state, person))
  if (!allowed.length) return [state]
  return allowed.flatMap((person) => endings(advance(state, person, locked), locked))
}

describe('最後の1席', () => {
  it('ロックがないと、両方が保存前に予約を数えた場合だけ定員を超える', () => {
    const cases = endings(startRace(), false)
    expect(cases).toHaveLength(6)
    expect(cases.filter((s) => s.saved.length === 2)).toHaveLength(4)
    expect(cases.filter((s) => s.saved.length === 1)).toHaveLength(2)
  })
  it('行ロックがあれば、どちらが先でも満席で終わる', () => {
    const cases = endings(startRace(), true)
    expect(cases).toHaveLength(4)
    for (const state of cases) {
      expect(state.saved).toHaveLength(1)
      expect(Object.values(state.states).sort()).toEqual(['full', 'saved'])
      expect(state.owner).toBeUndefined()
    }
  })
  it.each([true, false])('「次へ」で進めた結果が、MySQLの実行記録と一致する（ロック %s）', (lock) => {
    let state = startRace()
    while (suggested(state)) state = advance(state, suggested(state)!, lock)
    const rows = (lock ? records.locked : records.unsafe).rows
    expect(['青木 葵', ...state.saved]).toEqual(rows.map((r) => r[2]))
  })
  it('1つ前に戻るための履歴を変更しない', () => {
    const start = startRace()
    const first = advance(start, '森', true)
    const second = advance(first, '伊藤', true)
    expect(advance(second, '伊藤', true)).toBe(second)
    expect(first.states['伊藤']).toBe('ready')
    expect(start).toEqual(startRace())
  })
})
