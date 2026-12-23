export interface RackExercise {
  lang: 'Ruby'
  exercise: 'rack'
  code: string
  host: string
}
export const rackPresets = [
  ['CheckHostを外側に置く', 'CheckHost.new(AddNumber.new(roster))'],
  ['AddNumberを外側に置く', 'AddNumber.new(CheckHost.new(roster))'],
  ['ミドルウェアを使わない', 'roster'],
] as const
export const rackHosts = ['events.test', 'other.test'] as const
export const rosterLine = 23

export function rackSource({ code, host }: Pick<RackExercise, 'code' | 'host'>) {
  return [
    'class CheckHost',
    '  def initialize(app)',
    '    @app = app',
    '  end',
    '',
    '  def call(env)',
    '    return [403, {}, ["開けません"]] if env["HTTP_HOST"] != "events.test"',
    '    @app.call(env)',
    '  end',
    'end',
    '',
    'class AddNumber',
    '  def initialize(app)',
    '    @app = app',
    '  end',
    '',
    '  def call(env)',
    '    status, headers, body = @app.call(env)',
    '    [status, headers.merge("x-request-id" => "req-1"), body]',
    '  end',
    'end',
    '',
    'roster = ->(env) { [200, {}, ["受付 / 名簿"]] }',
    'app = ' + code,
    'app.call({ "HTTP_HOST" => "' + host + '" })',
  ]
}

export function rackScript(input: RackExercise) {
  const code = input.code.replaceAll(' ', '')
  const nested = /^((?:(?:CheckHost|AddNumber)\.new\(){0,3})roster(\){0,3})$/.exec(code)
  if (!nested || nested[1].split('(').length !== nested[2].length + 1)
    throw Error(
      'roster を CheckHost.new( ) や AddNumber.new( ) の引数に渡す形で書いてください。3つまで重ねられます。閉じかっこの数も確認しましょう。',
    )
  if (!(rackHosts as readonly string[]).includes(input.host)) throw Error('ホスト名を選び直してください。')
  const lines = rackSource({ code, host: input.host })
  // 表示したコードはそのまま使い、最後の呼び出しだけをTracePointで記録する。
  return [
    ...lines.slice(0, -1),
    'calls = []',
    'trace = TracePoint.new(:call, :return, :b_call, :b_return) do |ev|',
    '  block = ev.event.start_with?("b_")',
    '  next if block ? ev.lineno != ' + rosterLine + ' : ev.method_id != :call',
    '  value = ev.event.end_with?("return") ? ev.return_value.first : ""',
    '  calls << [value == "" ? "enter" : "leave", block ? "roster" : ev.self.class.name, value].join("|")',
    'end',
    'status, headers, body = trace.enable { ' + lines.at(-1) + ' }',
    '[[status, headers.map { |pair| pair.join(": ") }.join(", "), body.join].join("|"), *calls].join("\\n")',
  ].join('\n')
}

export function rackResult(text: string) {
  const [result, ...events] = text.split('\n')
  const [status, headers, body] = result.split('|')
  return {
    status,
    headers,
    body,
    calls: events.map((e) => {
      const [at, name, value] = e.split('|')
      return { at, name, value }
    }),
  }
}
