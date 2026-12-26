import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '60',
  nav: 'CSVの出力',
  part: 'メール通知、決済、定期実行を組み込む',
  title: '大量の予約をファイルに出力する',
  intro:
    '昨年度の予約10万件を、主催者がダウンロードできるCSVにします。4件のサンプルで列と表計算ソフトの表示を確認し、件数を増やして時間とメモリを測りましょう。途中で止まった作成を再開する方法、ダウンロードするときの権限の確認、ファイルの削除まで決めます。',
  sections: ['CSVの出力', '表計算ソフトでの表示', 'メモリと待ち時間', 'ジョブでの作成', '途中からの再開', 'ダウンロードの権限'],
  terms: [
    'CSV generate_line エクスポート ダウンロード コンマ 改行 引用符 ダブルクォーテーション RFC 4180 列がずれる 列の追加 strftime send_data 1,048,576行 行数の上限 開けない',
    'Excel 表計算ソフト スプレッドシート 文字化け BOM CP932 Shift_JIS 先頭の0 電話番号 日付に変わる 指数表示 CSVインジェクション 数式 HYPERLINK タブ 無害化 xlsx 固定長 全銀 総合振込 SFTP トレーラレコード 合計 照合 銀行 外部連携 Encoding::UndefinedConversionError',
    'メモリ RSS 最初の1行 each find_each send_data send_stream ストリーミング ActionController::Live サブクエリ スレッド 途中で例外 200のまま 10万件 遅い',
    'ジョブ 進捗 作成中のまま Tempfile state written retry_on 強制終了 stalled updated_at S3 完成の通知 添付',
    '再開 やり直し find_in_batches start last_id 部分 compose create_and_upload! unattached with_lock discard_on デプロイ TERM KILL ActiveJob::Continuable 40分',
    '署名付きURL 期限付きURL presigned URL url expires_in signed_id 転送 担当を外れた 権限 リダイレクト allow_other_host purge 保存期間 削除 個人情報 バージョニング ライフサイクルルール 前のバージョン',
  ],
  sources: [
    ['RubyのCSVライブラリ', 'https://docs.ruby-lang.org/ja/latest/class/CSV.html'],
    ['RFC 4180　CSVの書き方', 'https://www.rfc-editor.org/rfc/rfc4180.txt'],
    ['ExcelでUTF-8のCSVを開く（Microsoft）', 'https://support.microsoft.com/ja-jp/office/8a935af5-3416-4edd-ba7e-3dfd2bc4a032'],
    ['Excelの行数と文字数の上限（Microsoft）', 'https://support.microsoft.com/ja-jp/office/1672b34d-7043-467e-8e27-269d656771c3'],
    ['先頭の0と大きな数の表示（Microsoft）', 'https://support.microsoft.com/ja-jp/office/1bf7b935-36e1-4985-842f-5dfa51f85fe7'],
    ['日付への自動変換（Microsoft、英語）', 'https://support.microsoft.com/en-us/office/stop-automatically-changing-numbers-to-dates-452bd2db-cc96-47d1-81e4-72cec11c4ed8'],
    ['HYPERLINK関数（Microsoft、英語）', 'https://support.microsoft.com/en-us/office/hyperlink-function-333c7ce6-c5ae-4164-9c47-7de9b76f577f'],
    ['CSVインジェクション（OWASP、英語）', 'https://community.owasp.org/attacks/CSV_Injection'],
    ['総合振込のファイルの形式（ゆうちょ銀行、PDF）', 'https://www.jp-bank.japanpost.jp/hojin/smart/bizdirect/pdf/dataform_sogo.pdf'],
    ['find_eachとfind_in_batches（Rails API）', 'https://api.rubyonrails.org/v8.1/classes/ActiveRecord/Batches.html'],
    ['send_data（Rails API）', 'https://api.rubyonrails.org/v8.1/classes/ActionController/DataStreaming.html'],
    ['send_streamとActionController::Live（Rails API）', 'https://api.rubyonrails.org/v8.1/classes/ActionController/Live.html'],
    ['ファイルの署名付きURLと結合（Rails API）', 'https://api.rubyonrails.org/v8.1/classes/ActiveStorage/Blob.html'],
    ['Active Storageの権限の確認（Railsガイド）', 'https://railsguides.jp/active_storage_overview.html'],
    ['S3のバージョニングとファイルの削除', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/DeletingObjectVersions.html'],
    ['ActiveJob::Continuation（Rails API）', 'https://api.rubyonrails.org/v8.1/classes/ActiveJob/Continuation.html'],
    ['Sidekiqの変更履歴（8.0.5でActiveJob::Continuationに対応）', 'https://github.com/sidekiq/sidekiq/blob/main/Changes.md'],
    ['S3の署名付きURL（AWS、英語）', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html'],
  ],
  review: ['48/0', '48/1', '50/3', '56/1', '59/3'],
  environment:
    'Ruby 3.4.8、Rails 8.1.2、MySQL 8.4.13、Sidekiq 7.3.10、Puma 7.2.0、csv 3.3.5で実行した記録です。予約10万件はプログラムで作りました。時間とメモリは、同じPCでPuma（ワーカーなし、スレッド5つ）とMySQLを動かして測りました。時間は書き方ごとに5回ダウンロードした中で最も短い値（サブクエリを使う書き方は1回、5人同時の場合は2回）、メモリは1回目の値です。先に1,000件をダウンロードし、最初の1回だけにかかる時間は含めていません。表計算ソフトの画面はMicrosoftの資料にある変換を再現したシミュレーションで、文字化けはUTF-8のデータをCP932として読んだ結果です。S3の代わりにローカルのディスクに保存し、署名付きURLへのリクエストにもRailsがレスポンスを返しました。デプロイの場合は、TERMの後にSidekiqがジョブを待つ時間を25秒から4秒に縮めています。担当の変更、10分後の再開、8日後のダウンロードは、データと日時を変えて再現しました。S3の動作は公式の資料によるもので、AWSでは実行していません。',
  glossary: [
    ['CSVインジェクション', 'CSVの値に数式を入れておき、表計算ソフトで開いた人のもとで計算させる攻撃です。', '60/1'],
    ['署名付きURL', '期限などの情報に署名を付けたURLです。書き換えると使えなくなりますが、URLを知っている人は誰でも開けます。', '60/5'],
  ],
  load: () => import('./Export').then((m) => m.Export),
}
