import { methodScript, type MethodExercise } from './methodRuby'
import { rackScript, type RackExercise } from './rackRuby'
import { searchScript, type SearchExercise } from './searchRuby'

// 決まった形の入力だけを受け付ける。コードを組み立てる前に、Workerでもチェックする。
export type RubyExercise =
  | MethodExercise
  | RackExercise
  | SearchExercise
  | { lang: 'Ruby'; exercise: 'fetch'; code: string; keys: 'integer' | 'string' }
  | { lang: 'Ruby'; exercise: 'title'; code: string; mixin: string }

export const baseTitle = 'super + "（受付用）"'
export const titleExample = { code: baseTitle, mixin: '' }

export function titleSource(mixin: string, code: string) {
  return [
    'class Page',
    '  def title',
    '    "名簿"',
    '  end',
    'end',
    '',
    ...(mixin.trim() ? ['module Count', '  def title', '    super + "（2人）"', '  end', 'end', ''] : []),
    'class Roster < Page',
    '  ' + mixin,
    '  def title',
    '    ' + code,
    '  end',
    'end',
    '',
    'page = Roster.new',
    'page.title',
  ]
}

export function rubyExercise(input: RubyExercise) {
  if (input.exercise === 'receiver' || input.exercise === 'closure') return methodScript(input)
  if (input.exercise === 'rack') return rackScript(input)
  if (input.exercise === 'search') return searchScript(input)
  const code = input.code.trim()
  if (input.exercise === 'fetch') {
    if (!/^(?:0|[1-9][0-9]{0,3}|"[0-9]{1,4}x?")$/.test(code))
      throw Error('2、"2"、"2x" のように、4桁以内の整数か、引用符で囲んだ番号を入力してください。')
    return [
      'number = ' + code,
      'index = { ' + (input.keys === 'integer' ? '2' : '"2"') + ' => "伊藤" }',
      'begin',
      '  result = index.fetch(number).inspect',
      'rescue KeyError => error',
      '  result = error.class.name + ": " + error.message.lines.first.chomp',
      'end',
      '[number.class.name, index.keys.first.class.name, result].join("\\n")',
    ].join('\n')
  }
  const mixin = input.mixin.trim()
  if (mixin && !/^(?:include|prepend) +Count$/.test(mixin))
    throw Error('include Count か prepend Count を入力してください。空欄にするとCountを外せます。')
  if (!/^(?:super|(?:super *\+ *)?"[a-zA-Z0-9ぁ-んァ-ヶ一-龠ー（）・　 ]{1,16}")$/.test(code))
    throw Error('super、"当日名簿"、super + "（受付用）" のいずれかの形で入力してください。文字列は16文字までです。')
  const source = titleSource(mixin, code)
  // 最後の page.title だけを記録する。行番号が画面のコードとずれないように、記録用のコードは後ろに加える。
  return [
    ...source.slice(0, -1),
    'calls = []',
    'trace = TracePoint.new(:call, :return) do |ev|',
    '  if ev.method_id == :title && ev.self.equal?(page)',
    '    value = ev.event == :return ? ev.return_value : ""',
    '    calls << [ev.event, ev.defined_class.name, ev.self.class.name, value].join("|")',
    '  end',
    'end',
    'result = trace.enable { page.title }',
    'defs = []',
    'm = page.method(:title)',
    'while m',
    '  defs << [m.owner.name, m.source_location[1]].join(":")',
    '  m = m.super_method',
    'end',
    '[result, defs.join(","), *calls].join("\\n")',
  ].join('\n')
}

export function titleResult(text: string) {
  const [result, chain, ...events] = text.split('\n')
  const definitions = chain.split(',').map((pair) => {
    const [owner, line] = pair.split(':')
    return { owner, line: Number(line) }
  })
  const calls = events.map((event) => {
    const [action, owner, receiver, value] = event.split('|')
    return { action, owner, receiver, value }
  })
  return { result, definitions, calls }
}
