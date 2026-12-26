import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '94',
  nav: '業務の言葉とモデルの境界',
  part: 'サービスの設計を見直す',
  title: '業務の言葉でモデルの境界を決める',
  intro:
    '「予約は何件ありますか」という質問に、受付担当は9件、会計担当は6件、解説員は7人と答えました。3人が使う値の多くは、1つの Reservation に保存しています。同じ言葉が何を指しているかを調べ、モデルを分ける場所と、分けない場所を決めます。',
  sections: ['言葉の意味', '一緒に変更する範囲', 'ドメインイベント', '途中で失敗した振り替え', '分けないほうがよい場合'],
  terms: [
    'ドメイン駆動設計 DDD ユビキタス言語 境界づけられたコンテキスト コンテキスト 用語集 glossary 同じ言葉 件数が違う holding_seat サブクエリ',
    '集約 アグリゲート トランザクションの範囲 update! バリデーション on context 必須 lock_version StaleObjectError touch accepts_nested_attributes_for autosave belongs_to 大きなモデル 肥大 Fat Model モデルの分割 カラムの追加 receipts attendances Userモデル',
    'ドメインイベント イベント駆動 受け取る側 サブスクライバー after_commit constantize find_or_create_by CQRS イベントソーシング 後から実行 アウトボックス RecordNotUnique ZeroDivisionError with_lock',
    '補償トランザクション Saga 取り消し 返金 進み具合 step ステートマシン 再開 途中で停止 仮予約 処理の順番 監視',
    '過剰な設計 層 レイヤー リポジトリパターン クリーンアーキテクチャ ヘキサゴナルアーキテクチャ レイヤードアーキテクチャ コマンド ハンドラー 値オブジェクト 標準の書き方 Railsらしい form_with 変更するファイルの数 YAGNI',
  ],
  sources: [
    ['Domain-Driven Design Reference', 'https://www.domainlanguage.com/ddd/reference/'],
    ['Martin Fowler　Ubiquitous Language', 'https://martinfowler.com/bliki/UbiquitousLanguage.html'],
    ['Martin Fowler　Bounded Context', 'https://martinfowler.com/bliki/BoundedContext.html'],
    ['Martin Fowler　DDD Aggregate', 'https://martinfowler.com/bliki/DDD_Aggregate.html'],
    ['Railsガイド　バリデーション', 'https://guides.rubyonrails.org/active_record_validations.html'],
    ['Railsガイド　コールバック', 'https://guides.rubyonrails.org/active_record_callbacks.html'],
    ['Robert C. Martin　The Clean Architecture', 'https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html'],
    ['Alistair Cockburn　Hexagonal Architecture', 'https://alistair.cockburn.us/hexagonal-architecture/'],
    ['Martin Fowler　Repository', 'https://martinfowler.com/eaaCatalog/repository.html'],
    ['Microsoft　CQRSパターン', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs'],
    ['Microsoft　イベントソーシングパターン', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing'],
    ['Microsoft　補償トランザクションパターン', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction'],
  ],
  review: ['35/3', '40/1', '41/1', '46/1', '51/1', '56/2', '58/0', '58/1', '82/3', '88/3'],
  environment:
    'Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、MySQL 8.4.13で実行した記録です。会話と参加者は架空のもので、ミナト決済の代わりに、請求と返金をファイルに保存するコードを使いました。アプリの停止は、プロセスを強制終了して再現しています。定員、開催日、解説員の登録は、記録のために用意したデータです。',
  glossary: [
    ['ユビキタス言語', '開発する人と業務を担当する人が一緒に決め、会話とコードの両方で同じ意味で使う言葉です。', '94/0'],
    ['境界づけられたコンテキスト', '1つの言葉を同じ意味で使える範囲です。', '94/0'],
    ['ドメイン駆動設計', '業務の言葉とルールをもとに、ソフトウェアを設計する考え方です。DDDとも呼びます。', '94/0'],
    ['集約', 'ルールを守るために、一緒に確認して保存するデータのまとまりです。', '94/1'],
    ['ドメインイベント', '業務で起きたことのうち、ほかの担当も知る必要のあるものです。', '94/2'],
    ['CQRS', '変更に使うモデルと表示に使うモデルを分ける方法です。', '94/2'],
    ['イベントソーシング', '起きたことをすべて保存し、順番に計算して今の状態を求める方法です。', '94/2'],
    ['クリーンアーキテクチャ', '業務のルールのコードを、フレームワーク、画面、データベースのコードに依存させない設計です。', '94/4'],
    ['補償トランザクション', 'コミットした処理を打ち消す変更を、新しく保存することです。', '94/3'],
  ],
  load: () => import('./WordBoundaries').then((m) => m.WordBoundaries),
}
