import { describe, expect, it } from 'vitest'
import data from '../examples/release_records.json'
import { current, folders, linkHistory, stages } from '../src/labs/release'
import { decide, evidence, inspect, startInspection, trials, type Inspection } from '../src/labs/inspection'

describe('第23章　Capistranoで初めてデプロイする', () => {
  it('deploy:updating の時点ではcurrentは前のバージョンを指し、deploy:publishing で切り替わる', () => {
    expect(data.firstDir).toMatch(/^\d{14}$/)
    expect(data.secondDir).toMatch(/^\d{14}$/)
    expect(data.secondDir > data.firstDir).toBe(true)
    expect(linkHistory).toEqual([
      ['deploy:updating', 'v1', '未作成'],
      ['deploy:publishing', 'v1', 'v1'],
      ['deploy:updating', 'v2', 'v1'],
      ['deploy:publishing', 'v2', 'v2'],
      ['deploy:reverting', 'v1', 'v2'],
      ['deploy:publishing', 'v1', 'v1'],
    ])
    expect(data.steps.filter((line) => line.startsWith('events:prepare '))).toEqual([
      'events:prepare v1 shared/log -',
      'events:prepare v2 shared/log v1',
    ])
    expect(data.steps.filter((line) => line.startsWith('deploy:check - - -'))).toHaveLength(2)
    expect(JSON.stringify(data)).not.toMatch(/Set-Cookie|X-CSRF-Token|LAB_PASSWORD|SECRET_KEY_BASE|\/tmp\//i)
  })

  it('ディレクトリの作成、DBとCSSの準備、currentの切り替え、Pumaの起動、レスポンスの確認の順に進む', () => {
    const steps = stages.map((_, i) => folders(i))
    expect(steps).toHaveLength(10)
    for (const [i, state] of steps.entries()) {
      expect(state).toMatchObject({
        created: i >= 1,
        release: i >= 2,
        prepared: i >= 3,
        published: i >= 4,
        workingDirectory: i < 7 ? '/srv/events' : current,
        running: i >= 8,
        checked: i === 9,
      })
    }
    expect(stages[2].code).toContain(data.firstDir)
    expect(stages[3].code).toContain('public' + data.asset.split(' ')[1])
    expect(data.asset).toMatch(/\.css 200 upstream=- upstream_status=-$/)
    expect(stages[5].code).toContain('502 Bad Gateway')
    expect(stages[6].code).toContain('Could not locate Gemfile')
    expect(stages[7].code).toContain('daemon-reload')
    expect(stages[9].code).toContain('200 OK\nX-Events-Release: v1\n天体観測会')
  })
})

function choose(s: Inspection, label: string) {
  const item = evidence(s).choices.find((c) => c.label === label)
  if (!item) throw new Error(s.phase + ' に次の選択肢がありません　' + label)
  return decide(s, item)
}

describe('第24章　デプロイしたアプリをチームで確認する', () => {
  it('記録Aでは完了画面が開き、復元先にはデプロイ前の予約だけがある', () => {
    const saved = choose(startInspection('A'), '予約を1件申し込む')
    expect(evidence(saved).log).toContain('303 See Other\nLocation: /reservations/2')
    expect(inspect(saved).reservations).toEqual([
      [1, 7],
      [2, 7],
    ])
    const read = choose(saved, '予約番号2の完了画面を開く')
    expect(evidence(read).log).toContain('受付番号 2')
    expect(evidence(read).diagnostic).toContain('2 examples, 0 failures')
    const restore = choose(read, '復元先を選ぶ')
    expect(data.restored).toEqual([[1, 7]])
    expect(data.restored).toEqual(data.original)
    const decision = choose(restore, 'events_restore に復元')
    expect(evidence(decision).log).toContain('events_restore　天体観測会')
    const done = choose(decision, 'v2の動作確認を続ける')
    expect(done.phase).toBe('complete')
    expect(inspect(done)).toMatchObject({ target: 'v2', running: 'v2', reservations: data.saved })
  })

  it('記録Bでは200でも旧バージョンのレスポンスなので、Pumaを再起動するまで予約に進まない', () => {
    const s = startInspection('B')
    expect(evidence(s).log).toContain('200 OK\nX-Events-Release: v1')
    expect(inspect(s)).toMatchObject({ running: 'v1', target: 'v2' })
    const wrong = choose(s, '予約を1件申し込む')
    expect(wrong.feedback).toContain('旧バージョン')
    expect(inspect(wrong).reservations).toEqual(data.original)
    const ready = choose(wrong, 'Pumaを再起動する')
    expect(ready.feedback).toBeUndefined()
    expect(evidence(ready).log).toContain('X-Events-Release: v2')
    expect(choose(ready, '予約を1件申し込む').phase).toBe('saved')
  })

  it('記録Cでは申し込みを再送せず、使用中のデータベースには復元せずに、v1へロールバックする', () => {
    let s = choose(startInspection('C'), '予約を1件申し込む')
    s = choose(s, '予約番号2の完了画面を開く')
    expect(evidence(s).log).toBe('GET /reservations/2\nHTTP/1.1 500 Internal Server Error')
    expect(evidence(s).diagnostic).toContain('[failed] ' + data.detail)
    expect(evidence(s).diagnostic).toContain('2 examples, 1 failure')
    expect(choose(s, '申し込みをもう一度送信する').feedback).toContain('重複する')
    s = choose(s, '復元先を選ぶ')
    const wrong = choose(s, 'events_staging に復元')
    expect(wrong.feedback).toContain('予約番号2を失う')
    expect(inspect(wrong).reservations).toEqual(data.saved)
    s = choose(wrong, 'events_restore に復元')
    expect(choose(s, 'v2の動作確認を続ける').phase).toBe('decide')
    expect(choose(s, 'データベースをデプロイ前に戻す').phase).toBe('decide')
    s = choose(s, 'v1にロールバックする')
    expect(inspect(s)).toMatchObject({ target: 'v2', running: 'v2' })
    s = choose(s, 'Pumaを停止する')
    expect(inspect(s)).toMatchObject({ target: 'v2', running: '停止中' })
    s = choose(s, 'deploy:rollback を実行')
    expect(inspect(s)).toMatchObject({ target: 'v1', running: '停止中' })
    expect(evidence(s).log).toContain('502 Bad Gateway')
    s = choose(s, 'v1のPumaを起動する')
    expect(inspect(s)).toMatchObject({ target: 'v1', running: 'v1' })
    expect(s.phase).toBe('verify')
    s = choose(s, '予約番号2の完了画面をもう一度開く')
    expect(s.phase).toBe('complete')
    expect(evidence(s).log).toContain(
      'GET /reservations/2\nHTTP/1.1 200 OK\nX-Events-Release: v1\n予約番号 2',
    )
    expect(inspect(s).reservations).toEqual([
      [1, 7],
      [2, 7],
    ])
  })

  it('どの段階で間違った選択肢を選んでも、状態は変わらずに理由が表示され、最後まで進める', () => {
    for (const trial of trials) {
      let s = startInspection(trial)
      const visited = new Set()
      while (s.phase !== 'complete') {
        expect(visited.has(s.phase)).toBe(false)
        visited.add(s.phase)
        const { choices } = evidence(s)
        for (const item of choices.filter((c) => 'reason' in c)) {
          const before = s
          s = decide(s, item)
          expect(s.feedback).toBeTruthy()
          expect(s.phase).toBe(before.phase)
          expect(inspect(s)).toEqual(inspect(before))
        }
        const valid = choices.filter((c) => 'next' in c)
        expect(valid).toHaveLength(1)
        s = decide(s, valid[0])
        expect(s.feedback).toBeUndefined()
      }
      expect(evidence(s).choices).toHaveLength(0)
      expect(inspect(s).reservations).toEqual(data.saved)
    }
  })
})
