import type { ChapterInfo } from '../../lesson'

const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'
const opensearch = 'https://docs.opensearch.org/latest/'

export const chapter: ChapterInfo = {
  id: '81',
  nav: '全文検索',
  part: '計測してパフォーマンスとコストを見直す',
  title: 'イベントを全文検索できるようにする',
  intro:
    '募集ページで「星」と検索しても、説明文に「月と土星」と書いた夜の天体観測会が見つかりません。イベントは過去の分も含めて5万件に増えました。MySQLの部分一致と全文検索を測って比べ、表記ゆれへの対応と、検索エンジンを追加するかどうかまで決めます。',
  sections: ['部分一致と全文検索', '検索語の渡し方', '表記ゆれ', '検索エンジンへの同期', '方法の選び方'],
  terms: [
    'LIKE 部分一致 前方一致 FULLTEXT 全文検索 転置インデックス ngram bigram MATCH AGAINST schema.rb structure.sql schema_format mysqldump LOCK=NONE EXPLAIN type range ALL',
    'ブールモード 自然言語モード BOOLEAN MODE ストップワード innodb_ft_enable_stopword ngram_token_size 1文字 検索語 演算子 use_transactional_tests 正規表現',
    '表記ゆれ 照合順序 collation utf8mb4_0900_ai_ci utf8mb4_ja_0900_as_cs utf8mb4_bin unicode_normalize NFKC 正規化 全角 半角 カタカナ ひらがな 濁点 同義語 シノニム search_text',
    'OpenSearch Elasticsearch 検索エンジン ドキュメント 同期 after_commit ジョブ lock_version version_type external 409 エイリアス 再インデックス reindex bulk refresh in_order_of 関連度',
    '件数 範囲 コスト Searchkick kuromoji 形態素解析 検索エンジンを入れない 判断 運用 メモリ',
  ],
  sources: [
    ['MySQLのngramパーサー', mysql + 'fulltext-search-ngram.html'],
    ['MySQLのブールモードの全文検索', mysql + 'fulltext-boolean.html'],
    ['InnoDBのFULLTEXTインデックス', mysql + 'innodb-fulltext-index.html'],
    ['MySQLのストップワード', mysql + 'fulltext-stopwords.html'],
    ['MySQLのオンラインDDLの一覧', mysql + 'innodb-online-ddl-operations.html'],
    ['MySQLの LIKE', mysql + 'string-comparison-functions.html'],
    ['MySQLのUnicodeの照合順序', mysql + 'charset-unicode-sets.html'],
    ['Rubyの unicode_normalize', 'https://docs.ruby-lang.org/en/3.4/String.html#method-i-unicode_normalize'],
    ['Railsのスキーマファイルの形式', 'https://guides.rubyonrails.org/active_record_migrations.html#types-of-schema-dumps'],
    ['OpenSearchのドキュメントの登録', opensearch + 'api-reference/document-apis/index-document/'],
    ['OpenSearchのエイリアス', opensearch + 'im-plugin/index-alias/'],
    ['OpenSearchの追加プラグイン', opensearch + 'install-and-configure/additional-plugins/index/'],
    ['kuromojiの単語の分け方', 'https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-kuromoji-tokenizer'],
    ['Searchkick', 'https://github.com/ankane/searchkick'],
  ],
  review: ['33/3', '41/1', '46/0', '56/1', '70/4', '80/0', '80/1'],
  environment:
    'イベントは架空のデータです。Ruby 3.4.8、Rails 8.1.2、MySQL 8.4、OpenSearch 3.10.1（1台、Javaのヒープ512MB）で実行しました。検索の時間は1回の測定で、20件を取得するSQLは5回実行した中央値、件数を数えるSQLは1回の値です。MySQLのデータはメモリ上に置いたので、ディスクから読む時間は含みません。件数を変えた比較の50万件は、5万件のイベントを10回保存したデータです。',
  glossary: [
    ['FULLTEXTインデックス', '文章を短い語に分け、それぞれの語がどの行にあるかを保存する、MySQLのインデックスです。MATCH と AGAINST で検索します。', '81/0'],
    ['転置インデックス', '語から、その語を含む行や文書を探せるようにしたデータです。全文検索で使います。', '81/0'],
    ['ngram', '文章を、連続するn文字ずつに分ける方法です。語の区切りがない日本語の全文検索で使われ、MySQLのデフォルトは2文字です。', '81/0'],
    ['ストップワード', '多くの文章に含まれるので、全文検索の対象から除く語です。MySQLのデフォルトには a や is などの英単語が登録されています。', '81/1'],
    ['ブールモード', 'MySQLの全文検索で、記号を使って「必ず含む」「どれかを含む」などの条件を組み合わせる検索の種類です。', '81/1'],
    ['文字の正規化', '全角と半角のように、複数の表記がある文字を1つの表記に変えることです。', '81/2'],
    ['同義語', '同じ意味で使われる別の語です。検索では入力された語の同義語も探す対象に加えることがあります。', '81/2'],
    ['全文検索エンジン', '文章の検索のために作られたデータベースです。OpenSearchやElasticsearchなどがあります。検索エンジンとも呼びます。', '81/3'],
    ['検索エンジンのドキュメント', '検索エンジンに登録する1件分のデータです。JSONの形で登録します。', '81/3'],
    ['検索エンジンのエイリアス', 'インデックスに付ける別名です。どのインデックスを指すかを変えられるので、検索を止めずに切り替えられます。', '81/3'],
    ['解析器', '検索のために、文章を語に分けたり、表記をそろえたりする処理です。アナライザーとも呼びます。', '81/4'],
  ],
  load: () => import('./Words').then((m) => m.Words),
}
