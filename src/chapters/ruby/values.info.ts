import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '34',
  nav: '値のクラス',
  part: '業務のルールをRubyで書く',
  title: '値を表すクラスを作る',
  intro:
    'イベントの開催時間を名簿に載せると、「開催時間 -2時間」と表示されました。開始時刻と終了時刻を逆に渡したことが原因です。2つの時刻をまとめるクラスを作り、渡し間違い、値の比べ方、時間帯の重なり、共有した値の書き換えを順に調べます。',
  sections: ['引数とデータのまとまり', '同じ値かどうか', '比較と範囲', '変更できない値', 'モデルで使う値'],
  terms: [
    'キーワード引数 位置引数 デフォルト値 必須 ArgumentError missing keyword Struct Data Data.define initialize super 値の渡し間違い wrong number of arguments',
    '== equal? eql? hash alias attr_reader is_a? uniq group_by ハッシュのキー 値オブジェクト Value Object 等価 同一',
    'Range .. ... overlap? cover? 半開区間 重なり <=> Comparable min sort 時間帯 期間 境界',
    'freeze FrozenError dup clone frozen_string_literal 定数 イミュータブル 不変 with 浅いコピー 共有 merge can\'t modify frozen String',
    'BETWEEN where 範囲 スコープ overlapping composed_of バリデーション comparison 値オブジェクト period',
  ],
  sources: [
    ['RubyのData', 'https://docs.ruby-lang.org/en/3.4/Data.html'],
    ['RubyのStruct', 'https://docs.ruby-lang.org/en/3.4/Struct.html'],
    ['Rubyのeql?とhash', 'https://docs.ruby-lang.org/en/3.4/Object.html#method-i-hash'],
    ['RubyのComparable', 'https://docs.ruby-lang.org/en/3.4/Comparable.html'],
    ['RubyのRange#overlap?', 'https://docs.ruby-lang.org/en/3.4/Range.html#method-i-overlap-3F'],
    ['frozen_string_literal', 'https://docs.ruby-lang.org/en/3.4/syntax/comments_rdoc.html'],
    ['Ruby 3.4の変更点', 'https://docs.ruby-lang.org/en/3.4/NEWS_md.html'],
    ['Railsのcomposed_of', 'https://api.rubyonrails.org/classes/ActiveRecord/Aggregations/ClassMethods.html'],
  ],
  review: ['7/0', '30/1', '33/1', '33/2'],
  environment:
    '「ブラウザで実行」の実習は、ブラウザの中で動くRuby 3.4.1で実行します。モデルの比較と検索は、Ruby 3.4.8、Rails 8.1.2、MySQL 8.4で実行した記録です。イベントは練習用のデータです。',
  glossary: [
    ['キーワード引数', '名前を付けて渡す引数です。順番が違っても名前で対応し、必須の引数を渡し忘れると例外が発生します。', '34/0'],
    ['Data', '名前の付いた値をまとめるクラスを作るRubyの機能です。作ったオブジェクトは変更できず、値が同じなら == がtrueになります。', '34/0'],
    ['値オブジェクト（Value Object）', '時間帯や金額のように、中の値が同じなら同じものとして扱い、作った後に変えないオブジェクトです。', '34/1'],
    ['Comparable', '<=> を定義したクラスに、<、>、==、between? などをまとめて追加するモジュールです。', '34/2'],
    ['freeze', 'オブジェクトを変更できない状態にするメソッドです。変更しようとすると FrozenError が発生します。', '34/3'],
  ],
  load: () => import('./Values').then((m) => m.Values),
}
