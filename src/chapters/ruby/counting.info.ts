import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '33',
  nav: '名簿の集計',
  part: '業務のルールをRubyで書く',
  title: '名簿をRubyで集計する',
  intro:
    '当日の受付担当から「参加者を3つの班に分け、双眼鏡を借りる人数も班ごとに出してほしい」と依頼されました。配列とハッシュの集計を1人ずつの動きで調べ、結果が間違う書き方と、SQLに任せる場合の判断も確認します。',
  sections: ['繰り返しと集計', '班分けと配列の変更', '探す回数', 'SQLかRubyか'],
  terms: [
    'each map select reject count sum tally group_by transform_values each_with_object Hash.new ブロックの戻り値 集計 NoMethodError nil',
    'each_slice in_groups partition sort_by Array.new 破壊的メソッド shift first uniq! 同じ配列 参照 重複',
    'include? Set to_set Hash index_by ハッシュ値 比較回数 計算量 O(n) オーダー lazy find first 遅延評価 パフォーマンス',
    'group count sum pluck tally GROUP BY 照合順序 collation 読み込み済み メモリ 転送量 ログ',
  ],
  sources: [
    ['RubyのEnumerable', 'https://docs.ruby-lang.org/en/3.4/Enumerable.html'],
    ['RubyのArray.new', 'https://docs.ruby-lang.org/en/3.4/Array.html#method-c-new'],
    ['RubyのSet', 'https://docs.ruby-lang.org/en/3.4/Set.html'],
    ['RubyのEnumerator::Lazy', 'https://docs.ruby-lang.org/en/3.4/Enumerator/Lazy.html'],
    ['Active Recordの集計', 'https://api.rubyonrails.org/classes/ActiveRecord/Calculations.html'],
    ['MySQLの照合順序', 'https://dev.mysql.com/doc/refman/8.4/en/charset-unicode-sets.html'],
  ],
  review: ['11/0', '29/0', '30/0', '32/0'],
  environment:
    '「ブラウザで実行」の実習は、ブラウザの中で動くRuby 3.4.1で実行します。集計の比較は、Ruby 3.4.8、Rails 8.1.2、MySQL 8.4で実行した記録です。名簿は練習用のデータです。',
  glossary: [
    ['破壊的メソッド', '呼び出したオブジェクトの中身を変えるメソッドです。同じオブジェクトを使うほかの処理にも影響します。', '33/1'],
    ['Set', '同じ値を重複して持たない集まりです。値が含まれるかどうかを、件数が増えても少ない回数で調べられます。', '33/2'],
    ['計算量', '件数が増えたときに、処理の回数がどのように増えるかを表したものです。件数に比例するならO(n)、件数の2乗に比例するならO(n²)と書きます。', '33/2'],
    ['ハッシュ値', '値をもとに計算した整数です。HashとSetは、この整数で要素の場所を決めます。', '33/2'],
    ['照合順序', 'データベースで、文字列を比べたり並べたりするときのルールです。大文字と小文字を区別するかどうかなどを決めます。', '33/3'],
  ],
  load: () => import('./Counting').then((m) => m.Counting),
}
