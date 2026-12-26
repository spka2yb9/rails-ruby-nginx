import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '36',
  nav: 'コードの書き直し',
  part: '業務のルールをRubyで書く',
  title: '読みにくいコードを書き直す',
  intro:
    '写真教室の受講料に「高校生以下は無料」という条件を加えると、早期に申し込んだ学生の金額まで変わりました。今の金額をテストに書き、条件分岐を表やクラスに分けます。画面に表示する処理もモデルから別のクラスに移します。続けて、書き間違いをRuboCopで、nil や文字列の渡し間違いをSteepで、公開する前に見つけます。',
  sections: ['条件分岐の整理', 'ポリモーフィズム', '委譲とデコレーター', 'RuboCop', '型の検査'],
  terms: [
    'if else elsif 入れ子 ネスト 条件分岐 早期リターン ガード節 テーブル ハッシュ fetch KeyError 端数 Float 小数 金額の計算 受講料 decimal BigDecimal precision scale float カラムの型 単価 お金',
    'case when ポリモーフィズム 多態性 Data 種類ごとのクラス ストラテジーパターン デザインパターン',
    '継承 コンポジション 委譲 delegate DelegationError allow_nil attr_accessor デコレーター デコレーターパターン SimpleDelegator プレゼンター Presenter Draper ActiveDecorator ViewComponent ヘルパー 表示用のクラス',
    'rubocop omakase rubocop.yml rubocop_todo.yml 自動修正 autocorrect Lint 静的解析 cop --auto-gen-config --no-exclude-limit --only rubocop:disable CI',
    'RBS Steep Sorbet 型 型検査 型チェック untyped nil Optional Steepfile implicitly_returns_nil! rbs prototype rbs collection sig srb',
  ],
  sources: [
    ['RubyのFloat', 'https://docs.ruby-lang.org/en/3.4/Float.html'],
    ['MySQLのDECIMAL', 'https://dev.mysql.com/doc/refman/8.4/en/fixed-point-types.html'],
    ['Railsのdelegate', 'https://api.rubyonrails.org/classes/Module.html'],
    ['RubyのSimpleDelegator', 'https://docs.ruby-lang.org/en/3.4/SimpleDelegator.html'],
    ['Draper', 'https://github.com/drapergem/draper'],
    ['ActiveDecorator', 'https://github.com/amatsuda/active_decorator'],
    ['ViewComponent', 'https://viewcomponent.org/'],
    ['RuboCopの自動修正', 'https://docs.rubocop.org/rubocop/usage/autocorrect.html'],
    ['.rubocop_todo.yml の作り方', 'https://docs.rubocop.org/rubocop/usage/auto_gen_config.html'],
    ['Rails 7.2のリリースノート', 'https://guides.rubyonrails.org/7_2_release_notes.html'],
    ['rubocop-rails-omakase', 'https://github.com/rails/rubocop-rails-omakase'],
    ['RBSの構文', 'https://github.com/ruby/rbs/blob/master/docs/syntax.md'],
    ['RBSでのDataの書き方', 'https://github.com/ruby/rbs/blob/master/docs/data_and_struct.md'],
    ['Steep', 'https://github.com/soutaro/steep'],
    ['Sorbetの実行時の検査', 'https://sorbet.org/docs/runtime'],
  ],
  review: ['5/2', '28/1', '34/0', '34/3', '35/4'],
  environment:
    '「ブラウザで実行」の実習は、ブラウザの中で動くRuby 3.4.1で実行します。実行記録は、Ruby 3.4.8、Rails 8.1.2の delegate、RuboCop 1.91.0、rubocop-rails-omakase 1.1.0、Steep 2.2.0、RBS 4.4.0で実行した結果です。単価はMySQL 8.4に保存しました。受講料は教材用の仮の値です。',
  glossary: [
    ['早期リターン（ガード節）', '条件に当てはまる場合をメソッドの最初で返し、残りの処理から除く書き方です。', '36/0'],
    ['BigDecimal', '小数を正確に計算するRubyのクラスです。Railsは scale を指定した decimal のカラムの値を、このクラスで読み込みます。', '36/0'],
    ['ポリモーフィズム', '同じ呼び出し方で、オブジェクトのクラスごとに違う処理が実行されることです。', '36/1'],
    ['委譲', 'ほかのオブジェクトのメソッドを呼び出して、処理を任せることです。Railsでは delegate で定義できます。', '36/2'],
    ['デコレーター', '元のオブジェクトを変えずに、外側のオブジェクトで処理を加える設計です。画面に表示する書式を、モデルから分けるときに使います。', '36/2'],
    ['RuboCop', 'Rubyのコードを読み、決めたルールに合わない行を指摘するツールです。一部の指摘は自動で修正できます。', '36/3'],
    ['RBS', 'メソッドの引数や戻り値のクラスを、Rubyのコードとは別のファイルに書くための言語です。', '36/4'],
    ['Steep', 'RBSとRubyのコードを比べ、合わない所を実行する前に指摘するツールです。', '36/4'],
  ],
  load: () => import('./Rewrite').then((m) => m.Rewrite),
}
