import records from '../../../examples/structured_log/records.json'

export const structuredLog = records
const notes = [
  '「満席」を含む行は6件です。ほかの経路のログは「定員オーバー」や refused: full と書いているので、数に入っていません。',
  'コントローラーの rescue_from で処理した例外を、Railsが出力した行です。どの経路の申し込みも含まれますが、この行にはイベントIDと経路がありません。',
  '受け付けなかった申し込み1件が、1行のJSONになっています。日時、起きたこと、リクエストID、イベントID、経路、理由の順に並んでいます。',
  '満席が11件、締め切り後が4件、予約済みが1件です。uniq -c は隣り合う同じ行をまとめて件数を付けます。',
  '満席の11件の内訳です。画面が6件、案内サイトのAPIが3件、主催者の代理登録が2件でした。',
  '締め切り後に届いた申し込みのうち、最初の1件のリクエストIDです。',
  `同じリクエストのRailsのログです。/events/6 の申し込みで、処理は${records.commands.at(-1)!.output.match(/in (\d+)ms/)![1]}ミリ秒で終わっています。`,
]
export const logCommands = records.commands.map((c, i) => ({ ...c, note: notes[i] }))
export const commandOf = (part: string) => records.commands.find((c) => c.cmd.includes(part))!
