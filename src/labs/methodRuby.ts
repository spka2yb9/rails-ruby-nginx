export type MethodExercise =
  | { lang: 'Ruby'; exercise: 'receiver'; code: string }
  | { lang: 'Ruby'; exercise: 'closure'; code: string; fixed: boolean }

export function methodSource(input: MethodExercise) {
  if (input.exercise === 'receiver') {
    return ['class Event', '  ' + input.code, '    "参加者名簿"', '  end', 'end', '', 'event = Event.new']
  }
  return [
    'class Event',
    'end',
    '',
    'prefix = "受付"',
    'label = -> { ' + (input.fixed ? '"受付"' : 'prefix') + ' + "名簿" }',
    'first = label.call',
    'prefix = ' + input.code,
    'second = label.call',
    '',
    'Event.define_method(:heading, &label)',
    'event = Event.new',
    'event.heading',
  ]
}

export function methodScript(input: MethodExercise) {
  const code = input.code.trim()
  const lines = methodSource({ ...input, code })
  if (input.exercise === 'receiver') {
    if (!/^def +(?:self\.)?heading$/.test(code))
      throw Error('def heading か def self.heading を入力してください。')
    return [
      ...lines,
      '[Event, event].map do |target|',
      '  available = target.respond_to?(:heading)',
      '  [target.class.name, available, available ? target.heading : "-", available ? target.method(:heading).owner.to_s : "-"].join("|")',
      'end.join("\\n")',
    ].join('\n')
  }
  if (!/^"[a-zA-Z0-9ぁ-んァ-ヶ一-龠ー（）・　 ]{1,10}"$/.test(code))
    throw Error('"本部" のように、10文字以内の文字列を半角の二重引用符で囲んで入力してください。')
  return [...lines.slice(0, -1), '[first, second, event.heading, label.class.name].join("\\n")'].join('\n')
}
