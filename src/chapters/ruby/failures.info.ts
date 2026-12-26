import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '35',
  nav: '失敗の伝え方',
  part: '業務のルールをRubyで書く',
  title: '失敗を呼び出し元に伝える',
  intro:
    '写真教室の申し込みで、席が空いているのに「満席です」と表示されました。本当の原因はコードの書き間違いでした。戻り値、例外、後片付け、ロールバック、結果オブジェクトの順に試し、失敗とその理由を呼び出し元へ正しく伝える書き方を選びます。',
  sections: ['戻り値と例外', '例外の受け取り方', '後片付けとブロック', 'ロールバックと戻り値', '結果オブジェクト'],
  terms: [
    '戻り値 false nil 例外 raise RuntimeError KeyError fetch find find_by save save! create create! update! 戻り値の見落とし エラー処理',
    'rescue StandardError Exception Interrupt 例外クラス 継承 ancestors cause raise retry リトライ 握りつぶし NoMethodError begin e.message Caused by',
    'ensure 後片付け yield ブロック I18n.locale with_locale Time.use_zone File.open return 言語 ロケール スレッド',
    'トランザクション ロールバック コミット return false ActiveRecord::Rollback 戻り値 振り替え commit_transaction_on_non_local_return',
    '結果オブジェクト Result パターンマッチ case in NoMatchingPatternError Data else 例外との使い分け Closed Conflict',
  ],
  sources: [
    ['Rubyの例外処理', 'https://docs.ruby-lang.org/en/3.4/syntax/exceptions_rdoc.html'],
    ['RubyのException', 'https://docs.ruby-lang.org/en/3.4/Exception.html'],
    ['Kernel#raise', 'https://docs.ruby-lang.org/en/3.4/Kernel.html#method-i-raise'],
    ['Rubyのパターンマッチ', 'https://docs.ruby-lang.org/en/3.4/syntax/pattern_matching_rdoc.html'],
    ['Railsのtransaction', 'https://api.rubyonrails.org/classes/ActiveRecord/Transactions/ClassMethods.html'],
    [
      'Rails 7.1の設定（returnで抜けたとき）',
      'https://guides.rubyonrails.org/v7.1/configuring.html#config-active-record-commit-transaction-on-non-local-return',
    ],
    ['RailsガイドのI18n', 'https://guides.rubyonrails.org/i18n.html#managing-the-locale-across-requests'],
  ],
  review: ['5/1', '16/1', '27/2', '34/0'],
  environment:
    '「ブラウザで実行」の実習は、ブラウザの中で動くRuby 3.4.1で実行します。Railsのメソッドの戻り値と、予約の振り替えは、Ruby 3.4.8、Rails 8.1.2、MySQL 8.4で実行した記録です。予約は練習用のデータです。',
  glossary: [
    ['StandardError', 'クラスを書かない rescue が受け取る例外のクラスです。自分で定義する例外もこのクラスを継承します。', '35/1'],
    ['cause', '例外を受け取った後に別の例外を発生させたとき、元の例外を返すメソッドです。', '35/1'],
    ['ensure', '例外が発生してもしなくても、メソッドや begin の最後に実行する処理を書く構文です。', '35/2'],
    ['パターンマッチ', '値のクラスや中身を case と in で調べ、合ったパターンの処理へ進む書き方です。', '35/4'],
    ['結果オブジェクト', '成功したときの値か、失敗した理由を持ち、メソッドの戻り値として返すオブジェクトです。', '35/4'],
  ],
  load: () => import('./Failures').then((m) => m.Failures),
}
