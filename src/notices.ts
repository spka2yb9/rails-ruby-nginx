import type { LessonInfo, Term } from './lesson'

const guides = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'

export const noticesPart = 'メール通知と決済を組み込む'
export const notices: LessonInfo[] = [
  {
    id: '42',
    nav: '予約確認メール',
    part: noticesPart,
    title: '予約確認メールを送信する',
    intro:
      '完了画面を閉じてしまった伊藤さんから、「予約できていますか」と問い合わせがありました。予約番号と開催日時を記載した確認メールを送信します。送信した後に残る記録を順番に調べ、どこまで確認すれば「届いた」と言えるかを考えましょう。',
    sections: ['メールの作成', '日時・リンク・宛先', 'SMTPのレスポンス', '配信状況の調査'],
    terms: [
      'Action Mailer ActionMailer メーラー メール テンプレート HTML テキスト multipart マルチパート 件名 差出人 deliver_now ERB SMTPサーバー',
      'UTC 日本時間 タイムゾーン in_time_zone I18n l 曜日 default_url_options Missing host _url _path 宛先 BCC 個人情報 deliveries RSpec',
      'SMTP 250 451 550 ステータスコード 応答 Net::SMTPFatalError Net::SMTPServerBusy Net::ReadTimeout ECONNREFUSED raise_delivery_errors 500 Delivered mail ログレベル',
      '届かない バウンスメール 配信エラー 配送不能 迷惑メール 受信トレイ Message-ID ログ 送信用サーバー 配達 問い合わせ',
    ],
    sources: [
      ['Action Mailerの基礎', guides + 'action_mailer_basics.html'],
      ['ActionMailer::MessageDelivery', api + 'ActionMailer/MessageDelivery.html'],
      ['Action Mailerの設定', guides + 'configuring.html#configuring-action-mailer'],
      ['I18nの日時の書式', guides + 'i18n.html#adding-date-time-formats'],
      ['SMTPの仕様（RFC 5321）', 'https://www.rfc-editor.org/rfc/rfc5321.html'],
      ['RubyのNet::SMTPと例外', 'https://docs.ruby-lang.org/ja/latest/library/net=2fsmtp.html'],
    ],
    review: ['13/0', '14/0', '33/3', '36/3'],
    environment:
      'Rails 8.1.2、mail 2.9.0、MySQL 8.4.13で実行した記録です。SMTPサーバーと宛先のメールサーバーには、指定したレスポンスを返す教材用のプログラムを使いました。迷惑メールに振り分けられたという結果と本人の回答は、教材で設定したものです。Message-IDと日時は教材用の値に置き換えています。レスポンスを待つ時間は1秒に短縮しました。',
    checked: '2026年12月22日',
  },
  {
    id: '43',
    nav: 'バックグラウンドジョブ',
    part: noticesPart,
    title: 'メール送信をバックグラウンドジョブにする',
    intro:
      'SMTPサーバーのレスポンスが遅い日、申し込みの完了画面が表示されるまでに3秒以上かかりました。メールの送信を別のプロセスで実行し、完了画面を先に表示するように変更します。ワーカーを停止したり起動したりしながら、予約、ジョブ、メールの件数を見比べましょう。',
    sections: ['レスポンスの待ち時間', 'ワーカーとキュー', 'ジョブの引数', 'ジョブのRSpec'],
    terms: [
      'ジョブ バックグラウンドジョブ エンキュー Active Job ActiveJob perform_later deliver_later 非同期 遅い 待ち時間 完了画面 応答',
      'Sidekiq Redis 待ち行列 キュー ワーカー queue_as mailers default LLEN redis-cli systemd sidekiq.service 件数 たまる',
      '引数 予約番号 GlobalID DeserializationError RecordNotFound discard_on 古い名前 取り消し 個人情報',
      'RSpec have_enqueued_job perform_enqueued_jobs queue_adapter test テスト 登録漏れ rspec-rails',
    ],
    sources: [
      ['Active Jobの基礎', guides + 'active_job_basics.html'],
      ['perform_laterに渡せる引数', api + 'ActiveJob/Enqueuing/ClassMethods.html'],
      ['ジョブのテスト', guides + 'testing.html#testing-jobs'],
      ['Active JobでSidekiqを使う方法', 'https://github.com/sidekiq/sidekiq/wiki/Active-Job'],
      ['Sidekiqのジョブに渡す引数', 'https://github.com/sidekiq/sidekiq/wiki/Best-Practices'],
      ['Sidekiqのキューと設定', 'https://github.com/sidekiq/sidekiq/wiki/Advanced-Options'],
      ['systemdのサービスの設定 Type、Restart', 'https://man7.org/linux/man-pages/man5/systemd.service.5.html'],
      ['Redisのデータの永続化', 'https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/'],
      ['have_enqueued_jobマッチャー', 'https://rspec.info/features/8-0/rspec-rails/matchers/have-enqueued-job-matcher/'],
    ],
    review: ['20/0', '21/0', '28/2', '42/2'],
    environment:
      'Rails 8.1.2、Sidekiq 7.3.10、Redis 8.10.3、MySQL 8.4.13で実行した記録です。ワーカーは実際に別のプロセスとして起動し、SMTPサーバーには教材用のプログラムを使いました。レスポンスまでの時間は1秒未満を切り捨てています。systemdのユニットファイルは、記録を取るときには使っていません。',
    checked: '2026年12月22日',
  },
  {
    id: '44',
    nav: '通知の漏れ',
    part: noticesPart,
    title: '保存後に通知が漏れる原因を調べる',
    intro:
      '予約は確定しているのに、確認メールを送信した記録がありませんでした。予約のコミット、ジョブのエンキュー、メールの送信の間でプロセスを終了し、何が残るかを比べます。送信するメールの情報をデータベースに保存し、通知漏れを検索できるようにしましょう。',
    sections: ['エンキューのタイミング', 'プロセスの強制終了', 'アウトボックスパターン', '通知漏れの検索'],
    terms: [
      'enqueue_after_transaction_commit perform_later トランザクション COMMIT ROLLBACK RecordNotFound 存在しない予約 discard_on after_commit',
      '通知漏れ 抜け 重複 強制終了 シグナル KILL TERM SIGTERM kill -9 タイムアウト -t 25秒 ワーカー Puma 停止 2通',
      'アウトボックスパターン outbox メッセージ outbound_messages DispatchMessagesJob pending sent unknown failed update_all 送信予定 定期実行 cron Solid Queue',
      'LEFT JOIN IS NULL where.missing 通知漏れ 抜けた通知 照合 件数 滞留 再送 過去の予約',
    ],
    sources: [
      ['ジョブとトランザクション', guides + 'active_job_basics.html#transactional-integrity-on-jobs'],
      ['コミットの後にエンキューする設定', api + 'ActiveJob/Enqueuing.html'],
      ['Sidekiqが終了したときのジョブ', 'https://github.com/sidekiq/sidekiq/wiki/Reliability'],
      ['Sidekiqのシグナル', 'https://github.com/sidekiq/sidekiq/wiki/Signals'],
      ['Solid Queueのデータベースとトランザクション', 'https://github.com/rails/solid_queue'],
      ['関連する行のないレコードを検索するwhere.missing', api + 'ActiveRecord/QueryMethods/WhereChain.html#method-i-missing'],
    ],
    review: ['33/3', '35/0', '43/1', '43/2'],
    environment:
      'Rails 8.1.2、Sidekiq 7.3.10、Redis 8.10.3、MySQL 8.4.13で実行した記録です。予約の受付処理とワーカーを別のプロセスで実行し、決めたタイミングで強制終了しました。Sidekiqが実行中のジョブを待つ時間は4秒に短縮しています。「通知漏れの検索」の節だけは、教材用のテーブルをブラウザ内のSQLiteで検索します。',
    checked: '2026年12月22日',
  },
  {
    id: '45',
    nav: 'リトライと二重処理',
    part: noticesPart,
    title: 'リトライによる二重処理を防ぐ',
    intro:
      '「申し込めませんでした」と表示された伊藤さんの名前が、名簿にはありました。レスポンスが届かなかったとき、リクエストを送信した側では成功したかどうかが分かりません。接続が切れる位置とリトライの方法を変え、同じ申し込みを2回処理しない方法を調べます。',
    sections: ['タイムアウトと通信の切断', '冪等キー', 'リトライの間隔と回数', '結果不明の通知の再送'],
    terms: [
      'タイムアウト 時間切れ EOFError Net::ReadTimeout Net::OpenTimeout ECONNREFUSED 応答がない 成功したか分からない Net::HTTP POST GET',
      'Idempotency-Key 冪等キー 冪等性 べきとう request_keys fingerprint 二重予約 already_booked 422 409 ユニークインデックス RecordNotUnique UUID 保存期間',
      '再試行 リトライ retry_on polynomially_longer jitter ジッター バックオフ 指数バックオフ attempts 打ち切り 上限 Sidekiq 25回 一斉 集中 間隔 discard',
      '照会 問い合わせ provider_id unknown 再送 送り直し 手順 配信サービス 二重送信 担当者による確認',
    ],
    sources: [
      ['Idempotency-KeyヘッダーのIETFドラフト', 'https://datatracker.ietf.org/doc/html/draft-ietf-httpapi-idempotency-key-header'],
      ['冪等なHTTPメソッド', 'https://www.rfc-editor.org/rfc/rfc9110.html#name-idempotent-methods'],
      ['RubyのNet::HTTP', 'https://docs.ruby-lang.org/en/3.4/Net/HTTP.html'],
      ['Active Jobのretry_on', api + 'ActiveJob/Exceptions/ClassMethods.html#method-i-retry_on'],
      ['Sidekiqのエラー処理とリトライ', 'https://github.com/sidekiq/sidekiq/wiki/Error-Handling'],
      ['InnoDBでSQL文ごとに取得するロック', 'https://dev.mysql.com/doc/refman/8.4/en/innodb-locks-set.html'],
    ],
    review: ['32/1', '36/3', '39/0', '44/2'],
    environment:
      'Rails 8.1.2、Puma 7.2.0、MySQL 8.4.13で実行した記録です。案内サイト、配信サービス、接続を切断するプロキシには、教材用のプログラムを使いました。タイムアウトは1秒に設定しています。リトライの間隔は、時刻を進めて測定しました。「リトライの間隔と回数」の節の図は、20件のジョブを想定したシミュレーションです。',
    checked: '2026年12月22日',
  },
  {
    id: '46',
    nav: '決済サービスとの連携',
    part: noticesPart,
    title: '決済サービスと連携する',
    intro:
      '資料代500円を支払った伊藤さんに、満席のエラーが表示されました。予約と決済のステータスを別々に管理し、レスポンスが届かない場合、通知が2回届く場合、通知が逆の順序で届く場合を試します。最後に、2つのサービスの記録を照合して不整合を修正しましょう。',
    sections: ['仮予約', 'タイムアウト後の請求', 'Webhookの署名', 'Webhookの重複と順序', '照合と契約テスト'],
    terms: [
      '仮予約 held held_until holding_seat payments processing paid failed refund_pending ステータス 資料代 決済 カード トークン 在庫 取り置き 期限',
      'タイムアウト 二重請求 二重課金 Idempotency-Key 冪等キー unknown 照会 問い合わせ Net::ReadTimeout 結果待ち 記録が0件',
      'Webhook ウェブフック 署名 HMAC SHA256 secure_compare raw_post webhook-signature webhook-timestamp 401 なりすまし 改ざん リプレイ攻撃 タイミング攻撃 credentials シークレット 秘密の値',
      'payment_events provider_event_id create_or_find_by! 重複 順番 順序の逆転 遅れて届く 返金済み SyncPaymentJob 200 再送',
      '返金 refund 照合 Reconciliation 契約テスト スタブ 代役 shared_examples it_behaves_like stub_const テスト環境 仕様変更 不整合 不一致 食い違い',
    ],
    sources: [
      ['Webhookの署名と再送の仕様（Standard Webhooks）', 'https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md'],
      ['Webhookを利用するときのベストプラクティス（GitHub）', 'https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks'],
      ['タイミング攻撃を防ぐ文字列の比較', api + 'ActiveSupport/SecurityUtils.html'],
      ['create_or_find_byの動作と注意点', api + 'ActiveRecord/Relation.html#method-i-create_or_find_by'],
      ['credentialsによるシークレットの保存', guides + 'security.html#custom-credentials'],
      ['契約テストの解説（martinfowler.com）', 'https://martinfowler.com/bliki/ContractTest.html'],
      ['RSpecのshared examples', 'https://rspec.info/features/3-13/rspec-core/example-groups/shared-examples/'],
    ],
    review: ['36/2', '41/1', '44/2', '45/3'],
    environment:
      'Rails 8.1.2、Puma 7.2.0、MySQL 8.4.13、RSpec 3.13で実行した記録です。「ミナト決済」は架空のサービスで、レスポンスを返し、通知を送信する教材用のプログラムを使いました。タイムアウトは1秒に設定し、15分後や20分後の結果は時刻を進めて調べました。ジョブは、エンキューした直後に同じプロセスで実行しています。',
    checked: '2026年12月22日',
  },
]
export const noticesTerms: Term[] = [
  ['Action Mailer', 'メールを作成し、SMTPサーバーなどに送信するRailsの機能です。', '42/0'],
  ['SMTP', 'メールを送信するときに使うプロトコルです。サーバーはコマンドごとに、3桁のステータスコードを返します。', '42/0'],
  ['バウンスメール', 'メールを宛先に配信できなかったことを、差出人に通知するメールです。', '42/3'],
  ['ジョブ', '後で実行する処理の種類と引数をまとめたデータです。キューに保存し、別のプロセスが取り出して実行します。', '43/0'],
  ['Active Job', 'ジョブを定義し、エンキューして実行するためのRailsの機能です。ジョブを実行するソフトウェアは設定で選びます。', '43/0'],
  ['キュー', '先に追加したものから順に取り出すデータ構造です。実行前のジョブを保存するために使います。', '43/0'],
  ['Sidekiq', 'Rubyのジョブを実行するソフトウェアです。Redisに保存したキューからジョブを取り出します。', '43/1'],
  ['Redis', 'キーと値の組をメモリ上に保存して読み書きするサーバーです。Sidekiqはキューの保存に使います。', '43/1'],
  [
    'アウトボックスパターン',
    '送信するメッセージを業務データと同じトランザクションでデータベースに保存し、別の処理で後から送信する設計です。',
    '44/2',
  ],
  ['冪等性', '同じリクエストを何度処理しても、1回だけ処理したときと同じ結果になる性質です。', '45/1'],
  [
    'バックオフ',
    '失敗した処理をリトライするまでの間隔を、リトライのたびに延ばす方法です。同時に集中しないように、ジッターと呼ぶランダムな時間を加えます。',
    '45/2',
  ],
  ['仮予約', '支払いなどが終わるまで、席を期限付きで確保した状態です。期限を過ぎると、ほかの人が予約できます。', '46/0'],
  ['Webhook', '外部サービス側の変化を通知するために、登録しておいたURLに送信されるHTTPリクエストです。', '46/2'],
  ['署名', 'リクエストの本文とシークレットから計算した値です。送信元と、本文が改ざんされていないことを検証するために使います。', '46/2'],
  ['照合', '2つのサービスの記録を1件ずつ比べ、一致しないものを見つける作業です。', '46/4'],
  ['契約テスト', 'スタブと外部サービスの両方に同じテストを実行し、アプリで使う項目が同じかを確認する手法です。', '46/4'],
]
