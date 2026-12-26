import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e6',
  nav: '貸し会議室の請求',
  part: '業務のルールをRubyで書く',
  title: '貸し会議室の料金と請求を直す',
  intro:
    '駅前の貸し会議室のアプリで、請求書が表示されない、電話で受けた予約が入っていないといった不具合が見つかりました。集計、失敗の伝え方、プランごとの料金をRubyのコードで直し、割引を加える差分をレビューします。最後に、料金を変えた後の請求書の訂正に対応し、経理の担当者への確認も書きましょう。',
  sections: ['会社ごとの請求書', '電話予約の取り込み', 'プランごとの料金', '差分のレビュー', '料金の改定と訂正'],
  terms: [
    '演習 練習 Hash.new 配列の共有 group_by reject reject! 破壊的メソッド sort_by sum 集計 請求書',
    '演習 練習 rescue 例外 yield Integer exception: false ArgumentError TypeError CSV 取り込み 行番号 エラーメッセージ',
    '演習 練習 case when ポリモーフィズム Data fetch KeyError キャンセル料 料金 プラン 条件分岐',
    '演習 練習 コードレビュー 差分 freeze 定数 Float 小数 割引 sort_by! rescue 備考',
    '演習 練習 記述 料金の改定 値上げ 適用開始日 請求書の訂正 再発行 元の番号 差額 返金 with max_by 文字列の日付 影響範囲 経理 確認 メッセージ',
  ],
  sources: [
    ['RubyのHash.new', 'https://docs.ruby-lang.org/en/3.4/Hash.html#method-c-new'],
    ['group_by', 'https://docs.ruby-lang.org/en/3.4/Enumerable.html#method-i-group_by'],
    ['文字列を整数に変換するInteger', 'https://docs.ruby-lang.org/en/3.4/Kernel.html#method-i-Integer'],
    ['Rubyの例外', 'https://docs.ruby-lang.org/en/3.4/syntax/exceptions_rdoc.html'],
    ['RubyのData', 'https://docs.ruby-lang.org/en/3.4/Data.html'],
    ['max_by', 'https://docs.ruby-lang.org/en/3.4/Enumerable.html#method-i-max_by'],
    ['文字列の比べ方', 'https://docs.ruby-lang.org/en/3.4/String.html#method-i-3C-3D-3E'],
  ],
  review: ['33/0', '33/1', '34/2', '34/3', '35/0', '35/1', '36/0', '36/1'],
  environment:
    'テストは、ブラウザの中で動くRuby 3.4で実行します。RSpecは、同じ書き方で動く教材用の小さな実装です。貸し会議室のアプリ、料金、請求書、差分は架空の事例です。',
  load: () => import('./E6').then((m) => m.Practice),
}
