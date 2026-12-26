import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  changes,
  checks,
  dots,
  focus,
  graphAt,
  huntAt,
  ids,
  latest,
  notes,
  outputOf,
  records,
  sides,
  stepsOf,
  trials,
  type Dot,
  type SceneName,
  type Who,
} from '../src/labs/git/merge'

const raw = readFileSync('examples/merge/records.json', 'utf8')
const text = readFileSync('src/chapters/git/Merge.tsx', 'utf8').replace(/\{' '\}|<\/?code>|\s*\n\s*/g, '')
const names = Object.keys(records.scenes) as SceneName[]
const every = names.flatMap((name) => records.scenes[name].map((frame, at) => ({ name, at, frame })))
const shown = every.flatMap(({ name, at, frame }) => (Object.keys(frame.repos) as Who[]).map((who) => ({ name, at, who, repo: frame.repos[who]! })))
/** 名前（mainやorigin/rename）が指しているコミット */
const pointed = (list: Dot[], name: string) => list.find((d) => d.refs.some((r) => r.replace('HEAD → ', '') === name))?.id
const head = (list: Dot[]) => list.find((d) => d.refs.some((r) => r.startsWith('HEAD')))!
const all = (name: SceneName, who: Who, at: number) =>
  dots(records.scenes[name].slice(0, at + 1).findLast((f) => f.repos[who])!.repos[who]!)
const failures = (name: SceneName, at = focus[name]!) => latest(name, at, 'tests')!.filter((t) => !t.passed).map((t) => t.name)
const counts = (tests: { passed: boolean }[]) => [tests.length, tests.filter((t) => !t.passed).length]

describe('第19章のコミットの図', () => {
  it('git log --graph のコミットの行を、残さず同じ順番で並べる', () => {
    for (const { repo } of shown) {
      expect(dots(repo).map((d) => d.id)).toEqual(repo.log.filter((l) => l.includes('*')).map((l) => l.match(/[0-9a-f]{7}/)![0]))
      expect(dots(repo).map((d) => d.lane)).toEqual(repo.log.filter((l) => l.includes('*')).map((l) => l.indexOf('*') / 2))
    }
  })

  it('ターミナルに git log --graph の結果を表示した場面で、図と同じ内容になる', () => {
    const logs = every.filter(({ frame }) => frame.cmd === 'git log --oneline --graph')
    expect(logs.length).toBeGreaterThan(5)
    for (const { name, at, frame } of logs) {
      const printed = dots({ log: frame.out!.split('\n'), lost: [] })
      const map = all(name, frame.who!, at).filter((d) => !d.lost)
      expect(printed.map(({ id, title, refs, lane }) => ({ id, title, refs, lane }))).toEqual(
        map.map(({ id, title, refs, lane }) => ({ id, title, refs, lane })),
      )
    }
  })

  it('親のコミットは子より下にあり、省略したコミットは表示した範囲より古い', () => {
    for (const { name, at, who } of shown) {
      const { dots: list, older } = graphAt(name, who, at)
      const whole = all(name, who, at)
      expect(list.length + older).toBe(whole.length)
      const hidden = whole.slice(list.length).map((d) => d.id)
      for (const [i, d] of list.entries())
        for (const p of d.parents) {
          const to = list.findIndex((x) => x.id === p)
          expect(to < 0 ? hidden.includes(p) : to > i).toBe(true)
        }
      // 省略した行に、ブランチの名前や、作り直して外れたコミットを残さない。
      expect(whole.slice(list.length).filter((d) => d.refs.length || d.lost)).toEqual([])
    }
  })

  it('コミットのコマンドの出力に出たハッシュ値が、図の今のブランチに新しく増えている', () => {
    const committing = every.filter(({ frame }) => /^git (commit|cherry-pick|revert) /.test((frame.cmd ?? '') + ' '))
    expect(committing.length).toBeGreaterThan(10)
    for (const { name, at, frame } of committing) {
      const made = frame.out!.match(/^\[(\S+) ([0-9a-f]{7})\] (.*)$/m)!
      const [before, now] = [all(name, frame.who!, at - 1), all(name, frame.who!, at)]
      expect(head(now)).toMatchObject({ id: made[2], refs: expect.arrayContaining([`HEAD → ${made[1]}`]), title: made[3] })
      expect(changes(before, now).fresh).toEqual([made[2]])
    }
  })

  it('pushとfetchの出力に出た「前..後」が、図のブランチの移動と一致する', () => {
    const sent = every.flatMap(({ name, at, frame }) =>
      [...(frame.out?.matchAll(/([0-9a-f]{7})\.\.\.?([0-9a-f]{7}) +(\S+) +-> (\S+)/g) ?? [])].map(([, a, b, from, to]) => ({ name, at, who: frame.who!, a, b, from, to })),
    )
    expect(new Set(sent.map((s) => s.name))).toEqual(new Set(['force', 'fetched', 'take', 'revert']))
    for (const { name, at, who, a, b, from, to } of sent) {
      const push = !to.startsWith('origin/')
      // 共有リポジトリを図に出していない場面では、リモート追跡ブランチの移動で調べる。
      const [where, ref]: [Who, string] = !push ? [who, to] : records.scenes[name][0].repos.shared ? ['shared', to] : [who, `origin/${to}`]
      expect([pointed(all(name, where, at - 1), ref), pointed(all(name, where, at), ref)]).toEqual([a, b])
      if (push) expect(pointed(all(name, who, at), from)).toBe(b)
    }
  })

  it('fast-forwardのマージではmainだけが動き、--no-ffと、mainが進んだ場合はマージコミットが増える', () => {
    const merge = (name: 'ff' | 'moved' | 'no_ff') => {
      const at = focus[name]!
      const [before, now] = [all(name, 'deadline', at - 1), all(name, 'deadline', at)]
      return { out: records.scenes[name][at].out!, fresh: changes(before, now).fresh, parents: head(now).parents.length, to: head(now).refs }
    }
    expect(merge('ff')).toMatchObject({ out: expect.stringContaining('Fast-forward'), fresh: [], parents: 1, to: ['HEAD → main', 'print-deadline'] })
    for (const name of ['moved', 'no_ff'] as const) {
      expect(merge(name)).toMatchObject({ parents: 2, to: ['HEAD → main'] })
      expect(merge(name).fresh).toHaveLength(1)
    }
    expect(records.scenes.no_ff[focus.no_ff!].cmd).toContain('--no-ff')
  })
})

describe('第19章の条件と説明', () => {
  it('ステップの数だけ説明があり、条件を選んだときに表示するステップが範囲の中にある', () => {
    for (const name of names) {
      expect(notes[name], name).toHaveLength(stepsOf(name).length)
      expect(focus[name] ?? 0).toBeLessThan(stepsOf(name).length)
    }
  })

  it('コンフリクトの直し方で、失敗するテストが変わる', () => {
    const [deadline, roster] = ['18時になるまで印刷ボタンを表示しない', '全員がキャンセルしたら印刷ボタンを表示しない']
    expect(failures('ours')).toEqual([deadline])
    expect(failures('theirs')).toEqual([roster])
    expect(failures('both')).toEqual([roster])
    expect(failures('combined')).toEqual([])
    expect(counts(latest('combined', 5, 'tests')!)).toEqual([4, 0])
    // テストが失敗しても、コミットはできる。
    for (const name of ['ours', 'theirs', 'both', 'combined'] as const)
      expect(records.scenes[name].slice(6, 8).map((f) => [f.cmd!.split(' ').slice(0, 2).join(' '), f.code])).toEqual([['git add', 0], ['git commit', 0]])
  })

  it('コンフリクトしたファイルでは、上が今のブランチ、下がmainの変更になる', () => {
    const marked = sides(latest('ours', 1, 'files')![0].lines)
    expect(marked.filter((l) => l.side === 'marker').map((l) => l.text)).toEqual(['<<<<<<< HEAD', '=======', '>>>>>>> main'])
    expect(marked.filter((l) => l.side === 'mine').map((l) => l.text.trim())).toEqual(['reservations.confirmed.any?'])
    expect(marked.filter((l) => l.side === 'theirs').map((l) => l.text.trim())).toEqual(['!open_for_changes? && reservations.any?'])
    expect(sides(latest('combined', 4, 'files')![0].lines).every((l) => !l.side)).toBe(true)
    // リベースの途中では、HEAD側がmainの内容になる。
    const rebasing = sides(checks.rebase_sides)
    expect(rebasing.find((l) => l.side === 'mine')!.text).toContain('!open_for_changes?')
    expect(rebasing.find((l) => l.side === 'theirs')!.text).toContain('confirmed')
  })

  it('マーカーを残してもコミットでき、git diff --check は3行を表示する', () => {
    expect(checks.markers.check.match(/leftover conflict marker/g)).toHaveLength(3)
    expect(checks.markers.commit).toMatch(/^\[print-confirmed /)
    expect(checks.markers.test.code).toBe(1)
    expect(checks.abort).toMatchObject({ same: true, status: '' })
    expect(outputOf(records.scenes.ours[3]).split('\n').map((l) => l.slice(0, 7)).filter(Boolean)).toEqual([ids.confirmed, ids.after_deadline])
  })

  it('db/schema.rb は version がコンフリクトし、書き出し直すと自分の変更だけがmainとの差分に残る', () => {
    const numbers = checks.schema.conflict.match(/version: \d{4}_\d\d_\d\d_\d{6}/g)!
    expect(checks.schema.conflict.split('\n').map((l) => l.slice(0, 7))).toEqual(['<<<<<<<', 'ActiveR', '=======', 'ActiveR', '>>>>>>>'])
    expect(new Set(numbers).size).toBe(2)
    expect(checks.schema.diff.match(/^[+-](?![+-]).*$/gm)).toEqual([
      `-ActiveRecord::Schema[8.1].define(${numbers[1]}) do`,
      `+ActiveRecord::Schema[8.1].define(${numbers[0]}) do`,
      '+    t.string "venue"',
    ])
    // Gemfile.lock は、自分のブランチの内容にすると、main で更新したgemが古いバージョンに戻る。
    expect(checks.lock.error).toContain('contains merge conflicts')
    const [mine, main] = [checks.lock.rake.bcrypt, checks.lock.rake.main].map((v) => v.split('.').map(Number))
    expect(main[1]).toBeGreaterThan(mine[1])
  })

  it('コンフリクトしなくても、マージする前は成功していたテストが失敗する', () => {
    expect(counts(checks.main_only)[1]).toBe(0)
    expect(counts(checks.rename_only)[1]).toBe(0)
    expect(records.scenes.renamed[1]).toMatchObject({ code: 0, out: expect.not.stringContaining('CONFLICT') })
    const failed = latest('renamed', 2, 'tests')!.filter((t) => !t.passed)
    expect(failed.map((t) => t.message)).toEqual([expect.stringContaining("undefined method 'open_for_changes?'")])
    expect(records.scenes.renamed[2].out).toContain('NoMethodError')
    expect(checks.grep.trim()).toMatch(/^app\/models\/reservation\.rb:.*open_for_changes\?.*$/)
    expect(checks.printable.join()).toContain('    reservations.any?,')
  })
})

describe('第19章のリベースとpush', () => {
  it('リベースすると、変更の内容が同じコミットのハッシュ値が変わる', () => {
    const [before, now] = [all('take_rebase', 'deadline', 0), all('take_rebase', 'deadline', 1)]
    expect([pointed(before, 'rename'), pointed(now, 'rename')]).toEqual([ids.renamed, ids.rebased])
    expect(head(now).parents).toEqual([pointed(now, 'main')])
    expect(now.find((d) => d.id === ids.renamed)!.lost).toBe(true)
    // マージでは、自分のコミットが残る。
    expect(head(all('take_merge', 'deadline', 1)).parents).toEqual([ids.renamed, pointed(now, 'main')])
  })

  it('修正をまとめると1つのコミットになり、テストがすべて成功する', () => {
    const plan = outputOf(records.scenes.fixup[3]).split('\n\n')[0].split('\n')
    expect(plan.map((l) => l.split(' ').slice(0, 2))).toEqual([['pick', ids.rebased], ['fixup', records.scenes.fixup[2].out!.match(/ ([0-9a-f]{7})\]/)![1]]])
    expect(pointed(all('fixup', 'deadline', 3), 'rename')).toBe(ids.squashed)
    expect(counts(latest('fixup', 5, 'tests')!)).toEqual([5, 0])
    expect(checks.own_force).toContain(`${ids.rebased}...${ids.squashed} rename -> rename (forced update)`)
  })

  it('--forceでは同僚のコミットとテストが外れ、cherry-pickで戻る', () => {
    const { force } = records.scenes
    expect(force[1]).toMatchObject({ cmd: 'git push', code: 1, out: expect.stringContaining("'git pull'") })
    expect(all('force', 'shared', 2).find((d) => d.id === ids.colleague)).toMatchObject({ lost: true, by: 'roster' })
    expect(all('force', 'roster', 4).find((d) => d.id === ids.colleague)!.lost).toBe(true)
    expect([3, 7].map((at) => counts(force[at].tests!))).toEqual([[5, 0], [6, 0]])
    expect(force[5].cmd).toBe(`git cherry-pick ${ids.colleague}`)
    expect(force[6]).toMatchObject({ cmd: 'git push', code: 0 })
  })

  it('--force-with-lease は、fetchする前は拒否され、fetchした後は書き換える', () => {
    const { lease, fetched, take } = records.scenes
    expect(lease[2]).toMatchObject({ cmd: 'git push --force-with-lease', code: 1, out: expect.stringContaining('stale info') })
    expect(fetched.slice(2, 5).map((f) => [f.cmd, f.code])).toEqual([
      ['git fetch', 0],
      ['git push --force-with-lease --force-if-includes', 1],
      ['git push --force-with-lease', 0],
    ])
    expect(counts(fetched[5].tests!)).toEqual([5, 0])
    expect(take[3].cmd).toBe('git log --oneline rename..origin/rename')
    expect(take[3].out!.match(/^[0-9a-f]{7}/gm)).toEqual([ids.colleague, ids.rebased])
    expect(counts(take[6].tests!)).toEqual([6, 0])
  })

  it('まとめた後でpullすると、まとめる前のコミットも履歴に戻る', () => {
    // 本文には最後の行を載せている。
    expect(checks.pull.plain.split('\n').at(-1)).toBe('fatal: Need to specify how to reconcile divergent branches.')
    for (const log of [checks.pull.log, checks.pull.rebase]) expect(log.join('\n')).toContain(ids.rebased)
    // 書き換えた後のブランチは、git pull --rebase で同じ2つのコミットになる。
    expect(checks.colleague.log.map((l) => l.slice(0, 7))).toEqual([ids.picked, ids.squashed])
  })
})

describe('第19章の取り消しと復旧', () => {
  it('resetの種類ごとに、説明の行が残る場所が違う', () => {
    const [order, print] = ['<p>予約番号の順に並んでいます。</p>', '<p>印刷は18時からできます。</p>']
    const where = (name: 'soft' | 'mixed' | 'hard', at: number) => {
      const now = latest(name, at, 'areas')!
      return (['head', 'index', 'file'] as const).map((key) => [order, print].filter((l) => now[key].includes(l)).length)
    }
    for (const name of ['soft', 'mixed', 'hard'] as const) expect(where(name, 0)).toEqual([1, 1, 2])
    expect(where('soft', 2)).toEqual([0, 1, 2])
    expect(where('mixed', 2)).toEqual([0, 0, 2])
    expect(where('hard', 2)).toEqual([0, 0, 0])
    // コミットした行だけが、reflogから戻る。
    expect(where('hard', 5)).toEqual([1, 1, 1])
    expect(latest('hard', 5, 'areas')!.file).toContain(order)
    for (const name of ['soft', 'mixed'] as const) {
      expect(where(name, 4)).toEqual([2, 2, 2])
      expect(head(all(name, 'roster', 4)).parents).toEqual([pointed(all(name, 'roster', 4), 'main')])
    }
    const at = records.scenes.hard[4].out!.split('\n')
    expect(at[1]).toContain('HEAD@{1}')
    expect(at[1]).toContain(ids.heading)
  })

  it('revertでは元のコミットが残り、テストが成功し、通常のpushで共有できる', () => {
    const { revert } = records.scenes
    expect(revert[2].cmd).toBe(`git revert ${ids.squashed}`)
    const list = all('revert', 'deadline', 2)
    expect(head(list).id).toBe(ids.reverted)
    expect(list.find((d) => d.id === ids.squashed)!.lost).toBe(false)
    expect(counts(revert[3].tests!)).toEqual([6, 0])
    expect(revert[4]).toMatchObject({ cmd: 'git push', code: 0 })
  })

  it('マージの取り消し、共有したかどうかの確認、ブランチの作り忘れの直し方が、本文のとおりになる', () => {
    expect(checks.revert_merge).toEqual({ gone: true, again: expect.stringMatching(/^Already up to date\.\s*$/), back: true })
    expect(checks.shared_commit).toMatchObject({ id: ids.squashed, branches: expect.arrayContaining(['origin/main']) })
    expect(checks.own_commit).toEqual({ id: ids.heading, branches: [] })
    expect(checks.wrong_branch).toEqual({ kept: true, main: '0' })
    expect(checks.squash).toMatchObject({ parents: 1, delete: expect.stringContaining('not fully merged') })
  })
})

describe('第19章のgit bisect', () => {
  it('コミットごとの判定が、テストの出力と一致する', () => {
    for (const name of ['plain', 'skip'] as const)
      for (const { verdict, out } of trials(name)) {
        const [, , failed] = out.match(/(\d+) examples?, (\d+) failures?/)!
        const outside = out.includes('error occurred outside of examples')
        expect(verdict).toBe(outside ? (name === 'skip' ? 'skip' : 'bad') : failed === '0' ? 'good' : 'bad')
      }
  })

  it('読み込めないコミットを失敗として扱うと、無関係なコミットが原因になる', () => {
    const found = (name: 'plain' | 'skip') => {
      const { suspects } = huntAt(name, focus[name]!)!
      const said = trials(name).at(-1)!.out.match(/^([0-9a-f]{7})\w* is the first/m)![1]
      expect(suspects).toEqual([said])
      return said
    }
    expect(found('plain')).toBe(ids.broken)
    expect(found('skip')).toBe(ids.cause)
    // 候補は、テストするたびに減るか、変わらない。
    for (const name of ['plain', 'skip'] as const) {
      const left = stepsOf(name).flatMap((_, at) => huntAt(name, at)?.suspects.length ?? [])
      expect(left[0]).toBe(8)
      expect(left).toEqual(left.toSorted((a, b) => b - a))
      expect(huntAt(name, 2)).toBeUndefined()
    }
  })

  it('原因のコミットが並び順を変え、直した後は追加したテストも成功する', () => {
    expect(checks.bisect.show).toMatch(/^-.*\.order\(:id\)$/m)
    expect(checks.bisect.show).toMatch(/^\+.*\.order\(:updated_at\)$/m)
    // メッセージに書いてあるのは、変更日時の表示だけ。
    expect(checks.bisect.show).toMatch(/^名簿に変更日時を表示する\n/)
    expect(checks.bisect.show.match(/^\+<.*$/gm)).toEqual(['+<td><%= l reservation.updated_at %></td>'])
    expect(records.scenes.plain[2].tests![0].message).toMatch(/expected: \[1, 2\][\s\S]*got: \[2, 1\]/)
    expect(counts(checks.bisect.existing)).toEqual([6, 0])
    expect(counts(checks.fixed)).toEqual([7, 0])
    expect(checks.missing_spec).toMatchObject({ code: 1, error: expect.stringContaining('cannot load such file') })
    expect(checks.adjacent.match(/^[0-9a-f]{40}$/gm)!.map((id) => id.slice(0, 7))).toContain(ids.broken)
  })
})

describe('第19章の本文と記録', () => {
  it('本文に書いた件数と時間が、記録と一致する', () => {
    const written = [
      'その後に入った8つのコミットのうち',
      '以前からある6件のテストはすべて成功します',
      '4件すべてのテストが成功しました',
      '5件すべてのテストが成功しました',
      '残りの5件だけを実行した',
      'CIも6件のテストを実行しました',
      '6件すべてのテストが残りました',
      '見逃す確率が約4%',
    ]
    expect(written.filter((s) => !text.includes(s))).toEqual([])
    expect(records.scenes.plain[1].out!.trim().split('\n')).toHaveLength(8)
    expect(Math.round(0.9 ** 30 * 100)).toBe(4)
    // 本文に直接書いたハッシュ値はなく、記録から表示する。
    expect(text.replace(/git-scm\S+/g, '')).not.toMatch(/\b(?=[0-9a-f]*\d)[0-9a-f]{7}\b/)
  })

  it('記録に、マシンのパス、色コード、本物のメールアドレスが入っていない', () => {
    expect(raw).not.toMatch(/\/(home|tmp|Users)\/|\\u001b/)
    for (const [mail] of raw.matchAll(/[\w.]+@[\w.]+\.\w+/g)) expect(mail).toMatch(/@(example\.test|git\.example\.com)$/)
  })
})
