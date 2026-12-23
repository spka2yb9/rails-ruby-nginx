import { describe, expect, it } from 'vitest'
import { rubyExercise } from '../src/labs/investigateRuby'
import { methodSource } from '../src/labs/methodRuby'
import { full, explainCall, probes, sampleFor, summary } from '../src/labs/declarations'
import { environments, changes, phase, stages, pickCase, marks, takeaway } from '../src/labs/loading'
import methods from '../examples/runtime/methods.json'
import loading from '../examples/runtime/loading.json'
import title from '../examples/runtime/lab/app/models/roster_title.rb?raw'
import settings from '../examples/runtime/lab/config/initializers/roster.rb?raw'
import development from '../examples/runtime/lab/config/environments/development.rb?raw'
import production from '../examples/runtime/lab/config/environments/production.rb?raw'

describe('第27章　Railsが定義するメソッドを読む', () => {
  it('入力できるコードの形を、実行する前にチェックする', () => {
    for (const code of ['def heading', 'def self.heading']) {
      const req = { lang: 'Ruby', exercise: 'receiver', code } as const
      expect(rubyExercise(req).startsWith(methodSource(req).join('\n'))).toBe(true)
    }
    for (const code of [
      'def heading()',
      'def foo',
      'def self.heading\nend',
      'def Event.heading',
      'heading',
    ]) {
      expect(() => rubyExercise({ lang: 'Ruby', exercise: 'receiver', code })).toThrow()
    }
    for (const code of ['"本部"', '"案内所"']) {
      for (const fixed of [false, true]) {
        const req = { lang: 'Ruby', exercise: 'closure', fixed, code } as const
        const source = methodSource(req)
        expect(source[4]).toBe('label = -> { ' + (fixed ? '"受付"' : 'prefix') + ' + "名簿" }')
        expect(source[6]).toBe('prefix = ' + code)
        expect(rubyExercise(req)).toContain(source.slice(0, -1).join('\n'))
      }
    }
    for (const code of ['本部', '""', '"ab#{1}"', '"a" + "b"', '"案内\\n所"', '"12345678901"']) {
      expect(() => rubyExercise({ lang: 'Ruby', exercise: 'closure', code, fixed: false })).toThrow()
    }
  })
  it('12通りの宣言ごとに、呼び出せるメソッドと最初に見つからないメソッドを記録している', () => {
    const used = new Set()
    for (const many of [false, true])
      for (const one of [false, true])
        for (const scope of ['none', 'direct', 'concern'] as const) {
          const r = sampleFor({ many, one, scope })
          used.add(r)
          const named = scope !== 'none'
          expect(r.access.missing).toBe(many ? null : 'reservations')
          expect(r.access.sql).toEqual([])
          expect(r.ids.value).toEqual(many ? [1, 2, 3] : null)
          expect(r.parent.value).toEqual(one ? 7 : null)
          expect(r.all.value).toEqual(named ? [2, 3, 4] : null)
          expect(r.roster.value).toEqual(named && many ? [2, 3] : null)
          expect(r.roster.missing).toBe(!many ? 'reservations' : named ? null : 'confirmed')
          expect(r.included).toBe(scope === 'concern')
          expect(r.reflection).toEqual(
            many ? { macro: 'has_many', name: 'Reservation', key: 'event_id' } : null,
          )
          for (const [key] of probes) {
            expect(summary(r[key])).not.toContain('null')
            expect(explainCall(r, key)?.length).toBeGreaterThan(8)
            if (r[key].missing) {
              expect(r[key].sql).toEqual([])
              expect(r[key].method).toBeNull()
            }
          }
        }
    expect(used.size).toBe(12)
    expect(used.size).toBe(methods.samples.length)
  })
  it('scopeを書く場所を変えても定義元とSQLは同じで、別のイベントの予約は名簿に混ざらない', () => {
    const direct = sampleFor(full)
    const concern = sampleFor({ ...full, scope: 'concern' })
    expect(direct.all).toEqual(concern.all)
    expect(direct.roster).toEqual(concern.roster)
    expect(direct.roster.sql[0]).toContain("reservations.event_id = 7 AND reservations.status = 'confirmed'")
    expect(direct.all.sql[0]).not.toContain('event_id')
    expect(direct.ids.sql[0]).not.toContain('status')
    expect(direct.all.method).toMatchObject({
      file: direct.scope_method.file,
      source: 'singleton_class.define_method(name) do |*args|',
    })
    expect(direct.access.method).toMatchObject({
      owner: 'Event::GeneratedAssociationMethods',
      source: 'def #{name}',
    })
    expect(direct.parent.method?.owner).toBe('Reservation::GeneratedAssociationMethods')
  })
})

describe('第28章　起動時に読み込まれるファイルを調べる', () => {
  it('変更前のファイルと環境ごとの設定が、実習で使う実行記録と一致する', () => {
    expect(loading.cases).toHaveLength(changes.length)
    for (const { value } of changes) {
      const sample = pickCase(value)
      const src = value === 'setting' ? settings : title
      expect(src).toContain(sample.from)
      expect(src).not.toContain(sample.to)
      for (const side of environments) {
        const file = side === 'development' ? development : production
        const { boot, first } = sample[side]
        expect(file).toContain('config.eager_load = ' + boot.eager)
        expect(file).toContain('config.enable_reloading = ' + boot.reload)
        expect(boot.log.slice(0, 5)).toEqual(['application', 'initialize', side, 'initializer', 'prepare'])
        expect(boot.log.at(-1)).toBe('ready')
        expect(boot.log.includes('model')).toBe(side === 'production')
        expect(first.log).toEqual(side === 'development' ? ['show', 'model'] : ['show'])
        expect(first.body).toBe('受付 / 名簿')
      }
    }
  })
  it('全36場面の結果と、記録に出てくる処理のそれぞれに説明がある', () => {
    expect(stages).toHaveLength(6)
    for (const { value: change } of changes)
      for (const side of environments)
        for (const step of stages.keys()) {
          const view = { change, step }
          const result = phase(view, side)
          expect(result.body).toBeTruthy()
          expect(result.note).toBeTruthy()
          expect(takeaway(view)).toBeTruthy()
          for (const name of result.log) expect(marks[name]?.length).toBe(2)
          if (step === 2) expect(result.kind).toBe('edited')
        }
    expect(JSON.stringify(loading)).not.toMatch(/\/tmp\/|\/home\/|secret_key_base|password|Cookie/i)
  })
  it('開発環境でモデルを変更した場合だけ、次のリクエストで新しいクラスになる', () => {
    for (const change of ['model', 'setting'] as const)
      for (const side of environments) {
        const run = pickCase(change)[side]
        const reload = change === 'model' && side === 'development'
        expect(run.next.same).toBe(!reload)
        expect(run.next.log).toEqual(reload ? ['prepare', 'show', 'model'] : ['show'])
        expect(phase({ change, step: 3 }, side).body).toBe(reload ? '受付 / 当日名簿' : '受付 / 名簿')
        expect(phase({ change, step: 5 }, side).body).toBe(
          change === 'model' ? '受付 / 当日名簿' : '本部 / 名簿',
        )
      }
  })
  it('クラス名の間違いは使ったときか起動時に検出し、起動できなかった場合はレスポンスを表示しない', () => {
    const change = 'mismatch'
    const broken = pickCase(change)
    expect(broken.check).toContain('expected file app/models/roster_title.rb to define constant RosterTitle')
    expect(phase({ change, step: 3 }, 'production').body).toBe('受付 / 名簿')
    expect(phase({ change, step: 3 }, 'development').body).toBe('Zeitwerk::NameError')
    expect(phase({ change, step: 4 }, 'development').kind).toBe('ready')
    expect(phase({ change, step: 4 }, 'production').kind).toBe('failed')
    expect(phase({ change, step: 5 }, 'production').kind).toBe('skipped')
    expect(phase({ change, step: 5 }, 'development').kind).toBe('failed')
    expect(broken.repair?.check).toBe('All is good!')
    expect(broken.repair?.first).toMatchObject({ status: 200, body: '受付 / 名簿' })
  })
})
