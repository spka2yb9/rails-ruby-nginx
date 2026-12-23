export interface SearchExercise {
  lang: 'Ruby'
  exercise: 'search'
  code: string
  calls: '0' | '1' | '2'
  remember: boolean
}
export const searchPresets = [
  'search.where("event_id = 7")',
  'search.where("event_id = 7").where("status = \'confirmed\'")',
] as const

export function searchSource({ code, calls, remember }: Omit<SearchExercise, 'lang' | 'exercise'>) {
  return [
    'class Search',
    '  def initialize(conditions = [])',
    '    @conditions = conditions',
    '  end',
    '',
    '  def where(text)',
    '    Search.new(@conditions + [text])',
    '  end',
    '',
    '  def to_a',
    remember ? '    @names ||= run' : '    run',
    '  end',
    '',
    '  def run',
    '    SENT << "SELECT name FROM reservations WHERE " + @conditions.join(" AND ")',
    '    ["伊藤", "青木 葵"]',
    '  end',
    'end',
    '',
    'SENT = []',
    'search = Search.new',
    'list = ' + code,
    ...Array(Number(calls)).fill('list.to_a'),
  ]
}

export function searchScript(input: SearchExercise) {
  const code = input.code.trim()
  if (!/^search(?:\.where\("[a-z_]{1,20} = (?:\d{1,4}|'[a-z]{1,12}')"\)){1,3}$/.test(code))
    throw Error(
      `search.where("event_id = 7") のように書いてください。.where("status = 'confirmed'") を続けて、条件を3つまで指定できます。`,
    )
  if (!['0', '1', '2'].includes(input.calls)) throw Error('to_a を呼び出す回数を選び直してください。')
  return [...searchSource({ ...input, code }), '[list.class.name, *SENT].join("\\n")'].join('\n')
}
