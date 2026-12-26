import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e10',
  nav: '図書館の督促メール',
  part: 'メール通知、決済、定期実行を組み込む',
  title: '図書館の督促メールと配達の通知を直す',
  intro:
    '市立図書館から「返却期限を過ぎても督促が届いていない人がいる」と連絡がありました。督促を選ぶコードと、配送会社の通知を反映するコードを直し、定期実行の差分をレビューします。直したタスクをそのまま動かしてよいかも判断し、図書館に返信しましょう。最後に、貸し出し60万件をCSVにするジョブを、途中で止まって再開しても抜けや重複が出ないように直します。',
  sections: ['督促する貸し出し', '配送会社の通知', '定期実行の差分のレビュー', '直した後の最初の実行', '止まったCSV出力の再開'],
  terms: [
    '演習 練習 Ruby 督促 リマインド 段階 7日目 実行されなかった日 再実行 2通 履歴 冪等 filter_map Data include?',
    '演習 練習 Ruby Webhook 配送 配達中のまま 順序 重複 再送 occurred_at 時刻 未知の状態 条件付きUPDATE 署名',
    '演習 練習 レビュー cron crontab Rakeタスク deliver_now rescue 終了ステータス Date.today お知らせの停止 件名 ユニークインデックス',
    '演習 練習 記述 件数 影響 範囲 バウンス 返信 CSV 電話番号 個人情報 一覧 添付 段階的 過去のデータ',
    '演習 練習 Ruby 大量 60万件 CSV エクスポート ジョブ 途中 再開 続きから 抜け 重複 冪等 上書き ファイル名 S3 last_id 範囲 件数の照合',
  ],
  sources: [
    ['RubyのData', 'https://docs.ruby-lang.org/ja/latest/class/Data.html'],
    ['crontabの書き方と、コマンドを始める環境', 'https://manpages.ubuntu.com/manpages/noble/man5/crontab.5.html'],
    ['crontabコマンド', 'https://manpages.ubuntu.com/manpages/noble/man1/crontab.1.html'],
    ['Date.currentとタイムゾーン（Rails API）', 'https://api.rubyonrails.org/v8.1/classes/Date.html'],
    ['メールの送信（Railsガイド）', 'https://railsguides.jp/action_mailer_basics.html'],
    ['MySQLのNULLの比較', 'https://dev.mysql.com/doc/refman/8.4/en/working-with-null.html'],
    ['S3へのアップロードと、同じ名前のファイル', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/upload-objects.html'],
  ],
  review: ['54/5', '56/2', '58/3', '59/2', '59/3', '60/1', '60/3', '60/4', '60/5'],
  environment:
    '図書館の連絡、配送会社の資料、件数、差分は架空の事例です。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。',
  load: () => import('./E10').then((m) => m.Practice),
}
