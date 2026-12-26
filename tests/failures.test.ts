import { beforeAll, describe, expect, it } from 'vitest'
import records from '../examples/outcomes/records.json'
import { cleanups, describeTransfer, journal, outcomes, rescues, results } from '../src/labs/ruby/failures'
import { returns, shapeText, type Look } from '../src/labs/ruby/look'
import { play, playAll, printed, prose } from './ruby'

const text = prose('src/chapters/ruby/Failures.tsx')

describe('第35章　失敗を呼び出し元に伝える', () => {
  let told: Record<keyof typeof outcomes.scripts, Look>
  let caught: Record<keyof typeof rescues.scripts, Look>
  let cleaned: Record<keyof typeof cleanups.scripts, Look>
  let sorted: Record<keyof typeof results.scripts, Look>
  beforeAll(async () => {
    ;[told, caught, cleaned, sorted] = await Promise.all([playAll(outcomes), playAll(rescues), playAll(cleanups), playAll(results)])
  }, 90000)
  const steps = <K extends string>(set: { scripts: Record<K, { code: string }> }, looks: Record<K, Look>, key: K) =>
    journal(looks[key], set.scripts[key].code)

  it('失敗の伝え方で、止まる行と出力が変わる', () => {
    expect([told.false, told.ignored].map(printed)).toEqual([['満席です'], ['申し込みました', '["伊藤"]']])
    expect(returns(told.ignored.events).map((c) => [c.name, shapeText(c.value)])).toEqual([['reserve', 'false']])
    expect(outcomes.scripts.ignored.code.split('\n')[9]).toBe('reserve("青木 葵", 0)')
    expect(printed(told.nil)).toEqual(['名札を作ります'])
    expect(told.nil.error).toEqual({ name: 'NoMethodError', text: "undefined method '+' for nil", line: 4, from: 8 })
    expect(told.fetch.error).toEqual({ name: 'KeyError', text: 'key not found: 3', line: 3, from: 6 })
    expect(told.raise.error).toEqual({ name: 'RuntimeError', text: '満席です', line: 5, from: 9 })
    expect([told.fetch, told.raise].flatMap(printed)).toEqual([])
  })

  it('例外が発生した行と、受け取った rescue の行を並べる', () => {
    expect(printed(caught.broad)).toEqual(['満席です'])
    expect(steps(rescues, caught, 'broad')).toEqual([
      ['5行目', 'NoMethodError が発生'],
      ['10行目', 'rescue が NoMethodError を受け取る'],
    ])
    expect(caught.narrow.error).toMatchObject({ name: 'NoMethodError', line: 5, from: 9 })
    expect(steps(rescues, caught, 'narrow').at(-1)).toEqual(['', '受け取る rescue がないので終了'])
    expect(printed(caught.ancestors)).toEqual([
      '[Conflict, StandardError, Exception]',
      '[NoMethodError, NameError, StandardError, Exception]',
      '[Interrupt, SignalException, Exception]',
    ])
    expect(printed(caught.reason)).toEqual(['すでに予約しています'])
    expect(steps(rescues, caught, 'reason')[0]).toEqual(['11行目', 'Conflict が発生'])
    expect(printed(caught.cause)).toEqual(['会場の席数を読み取れません', 'ArgumentError', 'invalid value for Integer(): "３席"'])
    expect(steps(rescues, caught, 'cause').map(([line]) => line)).toEqual(['4行目', '5行目', '6行目', '11行目'])
    expect(printed(caught.retry)).toEqual(['1回目', '2回目', '3回目'])
    expect(caught.retry.error).toMatchObject({ name: 'IOError', line: 1, from: 7 })
    expect(steps(rescues, caught, 'retry').at(-2)).toEqual(['10行目', 'IOError をもう一度発生させる'])
  })

  it('後片付けの書き方で、表示する言語と順番が変わる', () => {
    expect(printed(cleaned.leak)).toEqual(['名簿を作れませんでした', 'Star Party'])
    expect(printed(cleaned.ensure)).toEqual(['名簿を作れませんでした', '夜の天体観測会'])
    expect(steps(cleanups, cleaned, 'ensure')).toEqual([
      ['2行目', '言語を英語に変える'],
      ['4行目', 'NoMethodError が発生'],
      ['7行目', '言語を日本語に変える'],
      ['12行目', 'rescue が NoMethodError を受け取る'],
    ])
    expect(cleaned.yield.out).toEqual([
      { line: 9, text: 'Star Party' },
      { line: 10, text: '夜の天体観測会' },
    ])
    expect(printed(cleaned.order)).toEqual(['席を確保しました', '記録しました', '成功', '席がありません', '記録しました', '失敗'])
  })

  it('case と in は、知らない理由を例外で知らせる', async () => {
    expect(sorted.booked.out).toEqual([{ line: 15, text: '予約番号は3です' }])
    expect(sorted.full.out).toEqual([{ line: 17, text: '満席です' }])
    expect(shapeText(sorted.full.vars.result)).toBe('Refused(reason: :full)')
    expect(printed(sorted.if)).toEqual(['すでに予約しています'])
    expect(sorted.in.error).toEqual({ name: 'NoMatchingPatternError', text: '#<data Refused reason=:closed>', line: 13 })
    // 本文で勧めた2行と、else を加えた場合
    const lines = results.scripts.in.code.split('\n')
    expect(lines.slice(18, 20)).toEqual(['  puts "すでに予約しています"', 'end'])
    const added = (...more: string[]) => play(results, lines.toSpliced(19, 0, ...more).join('\n'))
    expect(printed(await added('in Refused(reason: :closed)', '  puts "締め切りました"'))).toEqual(['締め切りました'])
    expect(printed(await added('else', '  puts "満席です"'))).toEqual(['満席です'])
  }, 30000)

  it('本文で触れた書き方も、説明のとおりになる', async () => {
    const run = async (code: string) => {
      const look = await play(outcomes, code)
      return look.error ? [...printed(look), look.error.name] : printed(look)
    }
    const conflict = rescues.scripts.reason.code.split('\n').slice(0, 7).join('\n')
    expect(await run(`${conflict}\nbegin\n  raise Conflict, :full\nrescue Conflict => e\n  p e.reason, e.message\nend`)).toEqual([
      ':full',
      '"受け付けられません（full）"',
    ])
    expect(await run('def f\n  raise "失敗"\nensure\n  return "成功"\nend\nputs f')).toEqual(['成功'])
    expect(await run('begin\n  raise SystemExit\nrescue Exception\n  puts "続ける"\nend\nputs "次の行"')).toEqual(['続ける', '次の行'])
    await expect(run('begin\n  raise SystemExit\nrescue\n  puts "続ける"\nend')).rejects.toThrow('SystemExit')
    expect(await run('p(case 5 when 1 then "a" end)')).toEqual(['nil'])
    expect(await run('puts "真" if Object.new')).toEqual(['真'])
    // 広すぎる rescue を探すコマンドの正規表現
    const wide = /rescue( *$| *=>| nil| StandardError| Exception)/
    expect(text).toContain('git grep -nE')
    expect(['rescue', 'rescue => e', 'x = f rescue nil', 'rescue StandardError => e', 'rescue Exception'].every((s) => wide.test(s))).toBe(true)
    expect(['rescue Conflict', 'rescue Conflict => e', 'rescue ActiveRecord::RecordNotFound'].some((s) => wide.test(s))).toBe(false)
  }, 60000)

  it('Railsの記録は、本文の説明に合う', () => {
    expect(records.rails).toBe('8.1.2')
    expect(records.methods.map(([, result]) => result)).toEqual([
      'nil',
      'ActiveRecord::RecordNotFound が発生する',
      'false',
      'ActiveRecord::RecordInvalid が発生する',
      'false',
      'ActiveRecord::RecordInvalid が発生する',
      '保存されていないオブジェクト（persisted? は false）',
      'ActiveRecord::RecordInvalid が発生する',
    ])
    const { with_false, with_rollback, with_error, check_first } = records.transfers
    expect([with_false, with_rollback, with_error, check_first].map((t) => [t.sql.at(-1), t.value, t.table])).toEqual([
      ['COMMIT', 'false', 'cancelled'],
      ['ROLLBACK', 'nil', 'confirmed'],
      ['ROLLBACK', 'Reservation::Conflict が発生', 'confirmed'],
      ['ROLLBACK', 'Reservation::Conflict が発生', 'confirmed'],
    ])
    expect(check_first.sql.some((s) => s.startsWith('UPDATE'))).toBe(false)
    expect(describeTransfer('with_false')).toBe('画面には「振り替えできませんでした」と表示されました。元の予約はキャンセル済みになりました。')
    expect(with_error.message).toBe('写真教室は満席です')
  })
})
