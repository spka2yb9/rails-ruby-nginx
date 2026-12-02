# Enumerable と例外処理

記事の一覧から条件に合うものを選び、変換し、集計するメソッドを Ruby 4.0.9 で動かします。同じ書き方が ActiveRecord::Relation ではどんな SQL になるかを MySQL で確かめ、処理できなかった場合に例外をどこで捕捉し、Rails でどのステータスコードを返すかを考えます。

- each を定義したクラスに Enumerable を include すると map や select が使える仕組みを説明できる

- 選択、変換、集計のメソッドを、戻り値と途中の値から使い分ける

- Relation で SQL を使って絞る場合と、配列にしてから Ruby で絞る場合の違いを SQL のログで確かめられる

- begin・rescue・else・ensure・retry の実行順と、例外クラスの階層をもとに捕捉する範囲を決める

- 独自の例外クラスを定義し、rescue_from で例外ごとのステータスコードを返せる

## each をもとに一覧を処理する（each）

記事の配列を画面に並べるとき、同じ表示処理を各記事に対して呼び出します。each にブロックを渡すと、配列が要素を順にブロックの引数へ渡します（ブロックと yield の仕組みは 第6章「ブロックと yield」）。第3章「真と偽を判定する」で見たとおり、Array#each はブロックの戻り値を集めず、レシーバの配列をそのまま返します。変換結果の一覧が必要な場合は map を使います。

each と map の戻り値（# => の後ろは p で表示した値）

downcase は小文字に変換した文字列を返します。例の map はその結果を新しい配列に集めるので、元の配列の文字列は変わりません。ただし map 自体がブロックの副作用を防ぐわけではありません。ブロックが文字列を直接書き換えれば元の配列が指す値も変化します。表示のための変換であれば、入力を書き換えない方法を選ぶと、その後の処理で元の題名を使えます。

Enumerable は each だけを前提にする

Enumerable は要素を順に取り出せるクラスに選択や変換のメソッドを提供するモジュールです。自作のクラスで使うには、include Enumerable を書き、要素を順にブロックへ渡す each を定義します。記事の題名の一覧を表すクラスで確かめます。each が何回値を渡したかを数えるため、@yielded を足しています。

enumerable.rb

実行結果（Ruby 4.0.9）

ArticleList に書いたメソッドは initialize と each だけですが、map、select、sort_by、min_by、include?、each_slice、to_a が使えました。&:downcase は各要素に downcase を呼ぶブロックの短い書き方です。ancestors の結果に Enumerable があり、ArticleList.instance_method(:map).owner は Enumerable を返しました。Enumerable の map はレシーバの each を呼び、渡された値をブロックで変換して配列に集めます（図 7-1）。

図 7-1 Enumerable#map が each を呼ぶ順enumerable.rb の list.map(&:downcase) を時間の順に並べた模式図。Enumerable の実際の実装は C で書かれていて、内部の呼び出しはこの図より細かい。

yielded の 27 は、7つのメソッドが合わせて each から27回値を受け取ったことを示します。include?("HTTP") は3つ目で見つけて止まるので3回、ほかの6つは4回ずつです。find も最初に条件に合った "Ruby" で止まり、1回でした。Enumerable のメソッドは必要な分だけ each を進めて止められます。

Array の map の owner は Array でした。Array、Hash、Range は Enumerable を include していますが、よく使うメソッドは各クラスが C で速く書き直しています。動作は Enumerable の同じ名前のメソッドと同じです。each_slice のように書き直していないメソッドは Enumerable のものが使われます。Enumerable のメソッドは Ruby 4.0.9 で61個あり、each を定義しないクラスで map を呼ぶと、Enumerable の中から呼んだ each がないため NoMethodError になりました。{ it } の it は、引数が1つのブロックで、その引数を名前を付けずに参照する書き方です（Ruby 3.4 以降）。

Hash の each では、hash.each { |key, value| ... } のように書くとキーと値を受け取れます。Hash の map や select も同じようにキーと値を受け取ります（select は Hash を、map は配列を返します）。

## ブロックを渡さない each と Enumerator（enumerator）

each や map をブロックなしで呼ぶと、エラーにはならず Enumerator というオブジェクトが返ります。Enumerator は「この列挙をこれから行う」という状態を表すオブジェクトで、後からブロックを渡したり、1つずつ取り出したりできます。

enumerator.rb

実行結果（Ruby 4.0.9）

next は要素を1つずつ取り出し、最後まで進んだ後に呼ぶと StopIteration が発生します。よく使うのは with_index です。map.with_index(1) は map のブロックに要素と1から始まる番号を渡すので、「1. Ruby」のような番号付きの一覧を作れます。select.with_index のように、ほかのメソッドにも番号を付けられます。

自作の each の先頭に return to_enum(:each) unless block_given? を書くと、ブロックなしで呼んだときに Enumerator を返せます。block_given? はブロックが渡されたかを返すメソッドです。この1行がないと、ブロックなしの each は yield の行で LocalJumpError になります。Rails の find_each もブロックなしで呼ぶと Enumerator を返すので、Article.find_each.with_index と書けます。

Enumerator.new を使うと、each を持つクラスを定義せずに列挙を作れます。ブロックの引数 y に << で渡した値が、1つずつ列挙されます。フィボナッチ数を作るこの例は loop で終わりなく値を渡し続けますが、take(10) は10個を受け取った時点で止めます。終わりのない列挙を select で絞るには、次の次の節で扱う lazy が必要です。

## 見つける、選ぶ、変換する（selection）

公開済みの記事を一覧にするときは、公開状態を条件にして select を使います。最初に見つかった記事だけを読むなら find、該当する記事があるかだけ調べるなら any? を使います。find と any? は、条件に合う要素が見つかれば、それ以降の要素を確認する必要がありません。すべてを要する処理で find を選ぶと、該当する記事が複数あっても1件しか返りません。

selection.rb（# => の後ろは p で表示した値）

この例では公開状態や閲覧数を必須と考えて fetch を使います。公開状態を欠いた記事を下書きとして扱う契約なら、fetch(:published, false) と書けば既定値が明確です。reject は select の逆で、条件に合わない要素を残します。partition は条件に合う要素と合わない要素の2つの配列を返すので、pub, draft = ... のように2つの変数で受け取れます（多重代入）。公開済みと下書きの両方を使う画面で select と reject を続けて呼ぶと配列を2回たどりますが、partition なら1回です。

欲しい結果 | メソッド | 該当する値がないとき |

該当する全要素 | select（filter） | [] |

該当しない全要素 | reject | [] |

該当する要素と、しない要素の組 | partition | [[], [全要素]] |

最初の該当要素 | find（detect） | 既定では nil |

該当する要素があるか | any? | false |

全要素の変換結果 | map（collect） | 空配列に対しては [] |

変換結果のうち nil と false 以外 | filter_map | [] |

図 7-2 同じコレクションを処理したときの戻り値空のときや該当する要素がないときの値も、呼び出し側が必要とする形に合わせる。

選択と変換の両方を filter_map にまとめることもできますが、戻り値が偽と判定される false や nil は結果から除かれます。上の例では閲覧数が10以下の記事でブロックが nil を返すので、その記事は結果に入りません。変換後の false に意味がある場合は、選択と変換を別々に行います。

select に渡すブロックは残すかどうかを表す値を返します。値そのものを返して選択と変換の両方を行うことはできません。例の select のブロックから article.fetch(:title) を返すと、題名が空文字列でも真と判定され、元の記事全体が残ります。条件を決める式と、結果に含めたい形式を作る式は、呼び出しているメソッドの役割を見て読み分けます。

## 複数の値から集計結果を作る（aggregation）

集計の例では記事を Struct で表します。Struct.new(:title, :category, :views, :published) は、4つの属性を持つ小さなクラスを作り、a.views のように属性を読めるようにします。

aggregate.rb

実行結果（Ruby 4.0.9）

sum(&:views) は各記事の閲覧数を合計します。sort_by はブロックが返した値の小さい順に並べた新しい配列を返し、大きい順にしたいときは例のように符号を反転させるか、並べた後に reverse します。max_by と min_by は、ブロックの値が最大や最小の要素を返します。

tally は同じ値が何回現れたかを数えた Hash を返し、group_by はブロックの値ごとに元の要素をまとめた Hash を返します。group_by の結果には各グループに属する元の要素が残ります。カテゴリごとの記事を後ろの処理でも扱うなら便利ですが、件数だけが必要なら、カテゴリの一覧を作って tally で数えられます。データを残す範囲を結果の用途から決めます。

reduce と each_with_object

reduce では前の要素までの結果と現在の要素から次の結果を作ります。順に実行すると、sum は初期値の 0 から 20、28、42 に変わり、最後のブロックの戻り値 73 が reduce の戻り値になりました。計算が進んだという事実は、その都度ブロックの戻り値として次の回に渡ります。初期値を指定しないと、空の配列に対する [].reduce(:+) は nil を返します。初期値を指定すると、入力が空の場合にも結果が定まります。

each_with_object は引数に渡したオブジェクトを各回のブロックに渡し、最後にそのオブジェクトを返します。ブロックの戻り値は使いません。カテゴリごとの閲覧数の合計を Hash に集める処理は、同じ1つの Hash を書き換え続けるので、ブロックの最後で Hash を返す式を書かずに済む each_with_object のほうが短く書けます（図 7-3）。

図 7-3 reduce と each_with_object の途中の値aggregate.rb の実行結果をもとにした図。each_with_object の Hash は、図では「キー: 値」の形に簡略化して書いている。

2つを取り違えると、実行結果の後半の2つの誤りになります。each_with_object(0) で sum += a.views と書くと、ブロックの変数 sum に新しい Integer を代入するだけで、each_with_object が持っている 0 は変わらないため、戻り値は 0 でした。Integer は書き換えられないオブジェクトなので、数値の合計には sum か reduce を使います。逆に reduce() で Hash に代入する式をブロックの最後に書くと、代入式の値（閲覧数の Integer）が次の回の h になり、2回目に Integer の []= を呼んで NoMethodError になりました。

同じ仕事を sum や tally で表現できるときは、何を計算しているかがメソッド名から分かります。Float の合計では sum と reduce(:+) の結果が違うことがある点に注意します（第3章「数値：Integer・Float・BigDecimal」）。文字列をつなぐ sum には初期値の "" を渡します。

記事がすでに配列に入っているなら Ruby で集計できます。データベースにある全記事を件数だけ知るために読み込むと、各行を転送してオブジェクトを作る費用がかかります。データベースで表現できる条件や集計には where、group、count が使えます。この違いを「Relation と配列」の節で確かめます。

## 必要な分だけ処理する（lazy）

select や map は通常、列挙した要素をすべて評価して結果の配列を返します。たとえば無限に続く範囲へ普通の select を使うと、処理が終わりません。lazy を使うと、後ろの処理が要求した分だけ要素を評価する Enumerator::Lazy を作れます。大量の入力のうち先頭の数件だけが必要なときにも使えます。

lazy_trace.rb

実行結果（Ruby 4.0.9）

結果はどちらも [20, 40] ですが、ブロックが動いた順が違います。通常の書き方では、select が1から6まで全部を調べて [2, 4, 6] を作り、次に map が3回動いてから、first(2) が先頭の2件を取りました。lazy では1つの要素を select から map へ流し、2件そろった時点で止まりました（図 7-4）。lazy のメソッドは Enumerator::Lazy を返すだけで、first や to_a を呼んだときに初めて評価します。

図 7-4 通常の評価と lazy の評価の順lazy_trace.rb と lazy_count.rb の出力をもとにした図。

図 7-5 では、ブロックが1回動くごとに段階を進めます。通常の書き方と lazy で、どの要素がどの段階まで処理されたかを並べて確かめられます。

1回目

2回目

3回目

4回目

5回目

6回目

7回目

8回目

9回目

first(2)

どちらも select のブロックが要素1を調べます。1は奇数なので false を返します。

前の段階1 / 10次の段階

図 7-5 ブロックが1回ずつ動く順（段階送り）lazy_trace.rb の出力の順をもとにした概念モデルです。1段階はブロックの1回の実行で、かかる時間は表していません。lazy は要素ごとに処理を受け渡す手間がかかるため、同じ回数でも実際の時間は通常の書き方と同じにはなりません。

要素が多いと差が大きくなります。1から1,000,000までの範囲で select(&:even?)、map、first(10) を続け、ブロックが動いた回数を数えました（lazy_count.rb）。通常の書き方では select のブロックが 1,000,000 回、map のブロックが 500,000 回動き、500,000 要素の配列を2つ作りました。lazy では select が20回、map が10回でした。

一方、全要素を最後まで使う処理では lazy は速くなりません。同じ範囲で select、map、sum を続けて5回ずつ実行した中央値は、通常の書き方が 2,109 ms、lazy が 4,215 ms でした（Docker の ruby:4.0、Ruby 4.0.9、Core i7-1270P の4コアを割り当てた WSL2 上。ほかの処理も動いていて load average は約22だったので、絶対値ではなく比を参考にしてください）。lazy は要素ごとに処理を受け渡す分の手間がかかるためです。先頭の数件だけ使う場合や、終わりのない列挙を扱う場合に使います。

&:even? はそれぞれの要素へ even? を呼ぶ書き方です。入力をすでに全件読み込んでいる場合、lazy を付けても読み込み時の費用は戻りません。File.foreach のようにファイルから1行ずつ値を受け取る処理と組み合わせると、ファイル全体をメモリーに読まずに先頭の数件を探せます。SQL で対象を絞れる Relation の処理は、次の節で区別します。

## ActiveRecord::Relation と配列（relation）

この節では、Rails がデータベースに送った SQL を見比べます。データベースは記事などのデータを、行（記事1件）と列（題名、公開済みかどうか、閲覧数などの項目）からなる表に入れています。SQL はどの表のどの行と列を読むか、読んだ行をどう数えるかをデータベースに指示する言語です。この節の実行結果に出てくる SQL の書き方は次のとおりです。

SELECT 列 FROM 表：表から指定した列を読みます。列に * を書くと、すべての列を読みます。

WHERE 条件：条件に合う行だけを読みます。published = TRUE なら公開済みの行だけです。複数の条件を AND でつなぐと、すべての条件に合う行だけになります。

COUNT(*)・SUM(列)：行の数や列の値の合計を計算し、1つの数にして返します。

GROUP BY 列：列の値が同じ行を1つのグループにまとめ、グループごとに COUNT などを計算します。

ORDER BY 列・LIMIT n：行を列の値の順に並べ、先頭から n 行だけを返します。

実行結果の SQL では `articles`.`published` のように名前がバッククォートで囲まれています。これは MySQL の名前の書き方で、articles 表の published 列を表します。データベースが行を絞ったり数えたりした結果だけを Rails が受け取り、受け取った行1つごとにモデルのオブジェクトを1件作ります。SQL の文の書き方は 第17章 で、GROUP BY による集計は 第18章「GROUP BY：行をグループにまとめて集計する」 で詳しく扱います。

Rails の Article.where(published: true) が返す ActiveRecord::Relation も Enumerable を include していて、map や select を呼べます。ただし、同じ名前のメソッドでも SQL で絞るものと、行を全部読み込んでから Ruby で絞るものがあります。MySQL 8.4.13 に記事を6件（公開済み3件）入れ、Active Record 8.1.4.1 から実行された SQL と、作られたモデルの数を記録しました。SQL は sql.active_record、モデルの数は instantiation.active_record の通知を購読して数えています。

relation.rb（抜粋。接続、テーブルの作成、通知の購読は省略）

実行結果（Ruby 4.0.9、Rails 8.1.4.1、MySQL 8.4.13。SQL とモデルの数を各行の下に書いた）

where で作った Relation は loaded? が nil で、まだ SQL を実行していません。map を呼んだ時点で WHERE 付きの SQL が1回実行され、公開済みの3行からモデルが3件作られました。Relation の each や length は読み込んだレコードの配列に処理を任せるように定義されているため、最初に呼んだときに SQL を実行します。SQL をいつ実行するかは 第22章「Relation は SQL をすぐに実行しない」で詳しく扱います。

Article.all.select(&:published) は結果が同じ3件でも、SQL に WHERE がなく、全6行からモデルを6件作ってから Ruby で絞りました。Relation の select はブロックを渡すと Enumerable の select を呼び、引数で列名を渡すと SQL の SELECT 句を作ります。select(:id, :title) の行では SELECT 句が2列に変わっています。同じ名前でも、ブロックがあるかどうかで SQL と Ruby のどちらで処理するかが変わります（図 7-6）。

図 7-6 SQL で絞る場合と Ruby で絞る場合relation.rb の実行結果をもとにした図。モデルの数は instantiation.active_record の通知で数えた。

件数や合計でも同じ違いが出ます。count と sum(:views) は COUNT や SUM の SQL を実行し、モデルを作りません。length は全行を読み込んでから配列の長さを返し、sum(&:views) はブロックがあるので全行を読み込んで Ruby で足します。size は読み込み前なら COUNT の SQL を実行し、読み込み済みなら配列の長さを返します。カテゴリごとの件数も group(:category).count なら GROUP BY の SQL 1回で、all.group_by では全行のモデルを作りました。

欲しい結果 | SQL で処理する書き方（データベースが絞る・数える） | 全行を読んで Ruby で処理する書き方 |

公開済みの記事 | where(published: true)（モデル 3件） | all.select(&:published)（モデル 6件） |

題名の一覧 | pluck(:title)（モデル 0件） | map(&:title)（モデル 3件） |

件数 | count（COUNT の SQL） | length（全行を読む） |

合計 | sum(:views)（SUM の SQL） | sum(&:views)（全行を読む） |

カテゴリごとの件数 | group(:category).count（GROUP BY の SQL） | all.group_by(&:category)（モデル 6件） |

全件を順に処理 | find_each（バッチごとに SQL） | each（1回の SQL で全行） |

図 7-7 Relation で同じ結果を得る2つの書き方relation.rb の実行結果（Rails 8.1.4.1、MySQL 8.4.13）。モデルの数はこの6行のテーブルでの値。

最後の find_each(batch_size: 2) は、主キーの順に2行ずつ読み込みました。2回目の SQL には id > 3 が付いていて、1回目に読んだ最後の ID より後ろから続けています。each はすべての行を1回の SQL で読んでモデルを全部作るので、件数が多いとメモリーを多く使います。find_each は一度に作るモデルを batch_size（既定は1000）件までにします。バッチの大きさや並び順の決め方は 第26章「全件を処理するときのバッチ分割」で扱います。

判断の目安は、データベースで表現できる条件・並べ替え・集計は SQL で行い、Ruby のメソッドでしか書けない処理（文字列の加工、外部のデータとの突き合わせ）だけを Ruby で行うことです。行の内容が本当に必要かを区別し、必要な列や行を絞る方法は 取得する列や行を絞る節へ進みます。関連先を読み込むときに SQL が増える問題は 第23章「N+1 問題」で扱います。

## 例外を捕捉して後片付けをする（exceptions）

ファイルが見つからなかったときや、JSON の構文を解釈できなかったとき、Ruby のメソッドは例外を起こすことがあります。例外は処理を続けられないことを知らせるオブジェクトで、種類ごとにクラスがあります。例外が起きると現在の処理を中断し、その例外を捕捉できる場所を呼び出し元へ向かって探します。begin と rescue を使うと、復旧方法が分かる例外を受け取れます。

まず、begin・rescue・else・ensure の各節がどの順に動くかを確かめます。メソッドの本体に直接 rescue を書くと、begin を書かなくてもメソッド全体が対象になります。

flow.rb

実行結果（Ruby 4.0.9）

"42" では begin の最後まで進み、else と ensure が動きました。メソッドの結果は begin の最後の式 value（42）ではなく、else の値 :ok です。else を書くと、例外が起きなかった場合の結果は else の最後の式になります。"abc" では Integer が ArgumentError を起こし、begin の残りを飛ばして rescue に移りました。nil では TypeError が起き、対応する rescue がないので ensure だけが動いてから、例外が呼び出し元に伝わりました（図 7-8）。

図 7-8 begin・rescue・else・ensure の実行経路flow.rb の3つの入力で、各節が実行されたかを表にした図。

ensure は正常終了、例外、途中の return のどれでも実行されますが、ensure の最後の式（:ignored）は結果になりません。ただし、ensure の中で return すると、前の処理が返そうとしていた結果や例外を覆い隠します。swallow は「保存に失敗」の RuntimeError を起こしたのに、呼び出し元には :from_ensure が返り、例外は消えました。後片付けの節は片付けの操作だけに絞ります。

例外の型で処理を分ける

parse_article.rb

実行結果（Ruby 4.0.9）

入力 | 起きること | 戻り値のキー |

JSON オブジェクト | 構文と形の検査を通る | article |

JSON 配列 | 構文は正しく、期待した形と異なる | error: :invalid_shape |

壊れた JSON | JSON::ParserError を捕捉する | error: :invalid_json |

図 7-9 構文とデータの形で異なる戻り値呼び出し元は戻り値から失敗の種類を判別できる。

rescue に例外の型を書かない場合は StandardError とそのサブクラスを捕捉します。上の例では JSON::ParserError だけに絞ります。そのため、定義の誤りによって想定していないメソッドを呼んだ場合などは、異常を呼び出し元に伝えられます。

同じ begin に複数の rescue を書くと、上から順に照合し、先に条件に当てはまった節だけを実行します。広い型の節を先に書くと、後ろで細かい型に分けた処理へ到達しません。捕捉した例外と同じものを呼び出し元へ伝え直すときは、rescue の中で引数なしの raise を使えます。調査のために情報を記録してから失敗を伝え直す、という動作を表せます。

raise と retry

retry.rb

実行結果（Ruby 4.0.9）

retry は rescue の中だけで使え、begin の先頭からやり直します。この例は1回目と2回目に失敗する処理を、待ち時間を 0.1 秒、0.2 秒と延ばしながら3回目まで試しました。回数の上限を書かないと、失敗が続く限り繰り返し続けます。上限に達したら引数なしの raise で同じ例外を呼び出し元に伝えます。attempts を begin の外で初期化しているのは、retry で begin の先頭に戻っても回数が消えないようにするためです。どの失敗を何回まで再試行してよいかは、副作用の有無で決まります（「どこで失敗を結果に変換するか」の節と 第30章「再試行できる条件と回数を決める」）。

flow.rb の各節に retry を足した形で、begin の中で起きることを選ぶと、どの節がどの順に動くかを図 7-10 で確かめられます。retry で begin の先頭に戻るときには ensure は動かず、ensure は begin 全体を抜けるときに1回だけ動きます。

begin の中で起きること

例外なしArgumentErrorTypeError（対応する rescue なし）TemporaryFailure が2回TemporaryFailure が3回

例外が起きないので begin の最後まで進み、else と ensure が動きます。結果は begin の最後の式ではなく、else の最後の式 :ok です。

図 7-10 例外の有無と種類で変わる経路（選ぶと通る節が光る）flow.rb の load_article に retry.rb の再試行を足した形の概念モデルです。経路は同じ形のメソッドを Ruby 4.0.9 で5つの場合について実行して確かめました。実際のコードでは再試行の前に待ち時間を入れ、例外を記録します。

raise は文字列だけを渡すと RuntimeError を、クラスだけを渡すとメッセージがクラス名の例外を、クラスとメッセージを渡すとそのクラスの例外を起こします。例の (式 rescue $!) は、起きた例外（$! に入る）を値として取り出すための書き方で、ここでは結果を表示するためだけに使っています。rescue の中で別の例外を起こすと、元の例外が cause に自動で入ります。外側では TemporaryFailure を受け取り、cause から元の ArgumentError とそのメッセージを読めました。例外を変換しても、調査に必要な元の情報は残ります。

ファイルの中身を扱う処理では File.open にブロックを渡すと、ブロックを抜けるときに Ruby がファイルを閉じます。すでに資源を解放する API があるなら、それを使って取得と解放を対応させられます。個別に解放する必要がある資源だけを、処理の成功や失敗にかかわらず ensure で後片付けします。

## 例外クラスの階層と独自の例外（hierarchy）

例外のクラスは継承の木を作っていて、rescue 親クラス と書くとその子孫もまとめて捕捉します。rescue => e が既定で StandardError を捕捉する理由と、Exception を捕捉すると何が起きるかを、Ruby 4.0.9 で確かめました。

hierarchy.rb

実行結果（Ruby 4.0.9。終了ステータスは 0）

アプリのコードで起きる誤り（引数の誤り、キーがない、nil にメソッドを呼んだ、JSON の構文の誤り、タイムアウト）は、どれも StandardError の子孫でした。一方、exit で起きる SystemExit、Ctrl-C で起きる Interrupt、require の失敗で起きる LoadError は StandardError の外にあります（図 7-11）。rescue => e がこれらを捕捉しないので、exit 1 はプログラムを終了させられます。

図 7-11 例外クラスの階層（抜粋）hierarchy.rb の ancestors の結果と Exception.subclasses をもとに、主なクラスだけを抜き出した図。Active Record と Action Controller の例外は Rails 8.1.4.1 で確かめた。

rescue Exception => e と書くと、SystemExit も Interrupt も捕捉しました。exit 1 を呼んだのにプログラムが続き、終了ステータスは 0 でした。ジョブを止めるために送ったシグナルや、メモリー不足の例外まで捕捉して処理を続けてしまうので、アプリのコードでは Exception を捕捉しません。Rails の内部（第16章「例外がエラー応答になるまで」で読む rescue Exception => exception）は、捕捉した例外を記録や応答に使ったうえで、処理できないものを raise で伝え直しています。

独自の例外クラスを定義する

アプリの業務の失敗（カードが使えない、在庫が足りない）を表すには、StandardError を継承した独自の例外クラスを定義します。同じ領域の例外に共通の親クラスを作っておくと、呼び出し元は細かい種類を知らなくても、親クラスでまとめて捕捉できます。

custom_error.rb

実行結果（Ruby 4.0.9）

CardDeclined は、決済サービスが返した理由のコードを属性 code に持ちます。initialize の最後の super(message) で親クラスにメッセージを渡すと、e.message で読めます。例外に属性を持たせると、呼び出し元はメッセージの文字列を解析せずに、理由ごとに画面の表示を変えられます。do ... end のブロックの中にも rescue を直接書けます（Ruby 2.5 以降）。

rescue の順は細かい型（CardDeclined）を先に、親の型（Payments::Error）を後に書きます。GatewayTimeout は専用の節がないので、親クラスの Payments::Error の節で捕捉されました。新しい種類の失敗を Payments::Error の子として追加すれば、呼び出し元を変えなくても捕捉の範囲に入ります。設計上の意見として、例外クラスはメッセージを変えたいだけの理由では増やさず、呼び出し元が異なる対処をする失敗ごとに分けると、数を抑えられます。

## rescue 修飾子が隠す誤り（rescue-modifier）

式 rescue 代わりの値 の形で、文の後ろに rescue を書けます（rescue 修飾子）。短く書けますが、捕捉する例外の型を指定できず、常に StandardError とその子孫をすべて捕捉します。何が一緒に捕捉されるかを確かめます。

modifier.rb

実行結果（Ruby 4.0.9）

page_with_typo はメソッド名を Integr と打ち間違えていますが、"3" を渡しても例外にならず、1 を返しました。打ち間違いで起きる NoMethodError も StandardError の子孫なので、rescue 修飾子が捕捉して 1 に置き換えたためです。このメソッドはどんな入力にも 1 を返す誤ったコードのまま、テストで入力が不正な場合だけを確かめていれば見つかりません。settings_from(nil) も JSON の構文の誤りではなく nil を渡した呼び出し側の誤り（TypeError）を {} に置き換えました。

value = Integer("abc") rescue 0 は、代入の右辺だけでなく value = Integer("abc") 全体に rescue が掛かるように見えますが、結果は value に 0 が入りました。代入文に付けた rescue 修飾子は右辺の式に対して働くように解釈されます。

捕捉したい例外の型が決まっているなら、page_strict のように rescue ArgumentError, TypeError と型を並べて書きます。打ち間違いのような想定外の誤りは例外のまま伝わり、テストやエラーの記録で見つけられます。rescue 修飾子を使ってよいのは、失敗したときに代わりの値でよいことが確かで、捕捉の範囲が広くても問題にならない短い式（ログに出す補助的な情報の整形など）に限るのが本書の推奨です。

## Rails の rescue_from と例外ごとのステータスコード（rails-rescue）

コントローラーのアクションで例外が起きたとき、その例外をどのステータスコードの応答にするかを決める方法は2つあります。1つは rescue_from で例外ごとの処理（ハンドラ）を登録し、応答を自分で作る方法です。もう1つは例外のクラス名とステータスコードの対応表 config.action_dispatch.rescue_responses に登録し、Rails のエラーページに任せる方法です。例外がコントローラーからミドルウェアへ伝わり、エラー応答になるまでの内部の処理は 第16章「例外がエラー応答になるまで」でソースを読んで確かめます。この節ではアプリのコードに何を書くかを扱います。

railties と actionpack 8.1.4.1 で1ファイルの Rails アプリを作り、Rack::MockRequest で要求を送りました。設定は production と同じく、詳しいエラー画面を出さない（consider_all_requests_local = false）ようにしています。

app.rb（抜粋。アプリの初期化と要求の送信は省略）

実行結果（Ruby 4.0.9、Rails 8.1.4.1）

要求 | 起きた例外 | 応答を作った場所 | ステータス |

GET /articles/999 | ActiveRecord::RecordNotFound | ApplicationController の rescue_from（not_found） | 404 |

POST /articles | ActionController::ParameterMissing | rescue_responses の既定の対応（bad_request） | 400 |

POST /orders/1 | Orders::OutOfStock | OrdersController の rescue_from のブロック | 409 |

PATCH /orders/1 | Orders::AlreadyShipped | config で追加した rescue_responses（conflict） | 409 |

GET /boom | RuntimeError | どちらにも登録がない | 500 |

GET /reversed/1 | ActiveRecord::RecordNotFound | 後に書いた rescue_from StandardError | 500 |

図 7-12 例外と、応答を作った場所app.rb の実行結果。本文なしの応答は public に該当するエラーページのファイルがないため。

rescue_from は、登録した例外が起きたときに with: のメソッドかブロックを呼び、そこで render した内容が応答になります。ApplicationController に書いた登録は、それを継承したすべてのコントローラーで有効です。POST /articles の ParameterMissing と PATCH /orders/1 の AlreadyShipped は rescue_from に登録していませんが、rescue_responses に対応があるので、それぞれ 400 と 409 になりました。rescue_responses には、Rails があらかじめ ParameterMissing を 400、RecordNotFound を 404、RecordInvalid を 422、StaleObjectError を 409 として登録しています。どちらにも登録がない RuntimeError は 500 です。

最後の行は RecordNotFound を起こしたのに 500 になりました。ReversedController は RecordNotFound の後に rescue_from StandardError を書いています。rescue_from は登録を配列の末尾に追加し、例外が起きたときは後から登録したものから順に照合します。RecordNotFound も StandardError の子孫なので、後に書いた StandardError のハンドラが先に一致しました。begin と rescue では上の節から照合するのと逆なので、rescue_from は広い型を先に、細かい型を後に書きます。

activesupport/lib/active_support/rescuable.rb（124〜133行目）

rescue_handlers.reverse_each.detect が、登録の配列を後ろから順にたどり、klass === exception（例外がそのクラスか子孫か）が真になった最初のハンドラを選ぶ部分です。一致するハンドラがないときは、例外の cause についても同じ照合をします（同じファイルの90〜103行目）。

Rails ガイドは、rescue_from に Exception や StandardError を指定すると Rails が例外を正しく処理できなくなるため、強い理由がなければ勧めないとしています。実際に ReversedController では、404 になるはずの RecordNotFound が 500 に変わりました。想定外の例外は rescue_from で応答に変えず、Rails のエラーページとエラーの記録に任せます。

どちらの方法を選ぶか

ステータスコードだけを決めればよく、本文は Rails のエラーページ（public/404.html など）でよい例外は、rescue_responses に登録します。応答の本文に理由のコードを入れたい API や、画面に戻してメッセージを表示したい場合は rescue_from で応答を作ります。どちらの場合も、ステータスコードは例外が何を意味するかで決めます。入力の誤りは 400 か 422、見つからないものは 404、現在の状態と競合する操作（在庫切れ、発送済み、楽観的ロックの衝突）は 409、権限がないなら 403 が目安です。予期しない誤りは 500 のままにして、ログとエラーの記録で調べられるようにします（第35章「例外とバックトレースを読む」）。

## どこで失敗を結果に変換するか（boundaries）

コントローラーが入力に誤りのある JSON を受け取ったときは、その入力を使えないことを要求元に伝えられます。一方、外部サービスが壊れた JSON を返したときの原因はクライアントの入力とは限りません。同じ型の例外でも、どこから届いたデータかによって、利用者へ返す説明や記録するログが変わります。JSON を解釈するメソッドが例外を判別し、応答を作るコントローラーがステータスを決めると、処理を分担できます。

レコードを保存する場合、save は検証を通らなければ false を返し、save! は検証失敗を例外（ActiveRecord::RecordInvalid）として通知します。入力を修正してほしいフォームなら戻り値で分岐し、画面に検証エラーを表示できます。複数の保存をまとめた処理で一つでも失敗すると取り消すなら、失敗を例外としてトランザクションの外へ伝える書き方が使えます（第25章「トランザクションの開始と終了」）。データベースへの接続が途切れた失敗を入力エラーとして表示すると調査できないため、捕捉する型と範囲を確認します。

例外が起きた場合の分岐と資源の寿命を分けて考えると、入力エラーが増えたときにもファイルや接続が残り続ける事態を防げます。外部通信の失敗から復旧する条件は 外部 API の失敗の分類で扱います。

例外が発生した後に処理をやり直す場合は、どこまで変更したかも確認します。データベースの更新が取り消されても、すでに送信したメールまで取り消せるとは限りません。メールの送信を同じコードでやり直すなら、同じ通知を送ってよいか判断する仕組みが必要です。例外の型が一時的な失敗を表す場合でも、その操作を再試行してよいかは副作用の契約で決まります。

呼び出し元が対処できない失敗を既定値に置き換えると、処理全体が成功したように見えます。配送状況が欠けても注文の画面を表示できるなら、配送状況だけ取得できなかったことを画面へ伝えられます。注文を保存できなかった場合は利用者に成功を表示できません。どちらも例外になり得ますが、復旧後に提供できる機能の範囲が異なります。

## 判断基準とトレードオフ（tradeoffs）

この章の内容から、選択肢と判断の目安をまとめます。「判断の目安」は本書の推奨で、実行結果で確かめた事実は各節を参照してください。

場面 | 選択肢 | 判断の目安 |

一覧を変換する | map、each で別の配列に追加 | 結果の配列が欲しいなら map。each は表示や保存など副作用だけの処理に使う |

集計する | sum・tally・group_by、reduce、each_with_object | 専用のメソッドがあればそれを使う。数値の畳み込みは reduce、Hash や配列に集めるなら each_with_object |

先頭の数件だけ使う | 通常の書き方、lazy | 入力が大きいか終わりがないときだけ lazy。全件を使うなら通常の書き方のほうが速い |

DB の行を絞る・数える | Relation のメソッド（SQL）、配列にして Ruby のメソッド | SQL で書ける条件と集計は SQL で。ブロックを渡す select・sum や length は全行を読む |

全件を順に処理する | each、find_each | 件数が増えるテーブルでは find_each |

捕捉する例外の範囲 | 型を指定した rescue、rescue => e、rescue 修飾子、rescue Exception | 復旧方法が分かる型だけを指定する。rescue Exception はアプリのコードでは使わない |

業務の失敗を表す | 独自の例外、戻り値（false や結果のオブジェクト） | 呼び出し元がその場で分岐するなら戻り値、何段も上の呼び出し元で扱うなら例外 |

例外を HTTP の応答にする | rescue_from、rescue_responses | 本文を作るなら rescue_from、ステータスだけなら rescue_responses。StandardError は登録しない |

図 7-13 選択肢と判断の目安判断の目安は設計上の意見。

Enumerable のメソッドは配列でも Relation でも同じ名前で書けます。そのため、Ruby の配列で書いた処理をそのまま Relation に当てはめると、全行を読み込む SQL になっていることに気づきにくくなります。開発中は SQL のログを見て、WHERE や COUNT が付いているかを確かめます。例外も同じで、rescue の範囲を広げるほど画面はエラーを出さなくなりますが、誤りの原因はログから消えます。どちらも、Ruby の書き方の短さよりも、データベースとログに何が残るかを基準に選びます。

例外とエラーの記録

捕捉して応答に変えた例外は、Rails のエラーページまで届かないので、そのままでは記録されないことがあります。復旧したが調査したい失敗は、Rails.error.report などでエラーの記録に送ります。ログの読み方とバックトレースは 第35章「例外とバックトレースを読む」で扱います。

関連する章

値の種類、nil と false の判定、Float と BigDecimal：第3章

ブロック、yield、Proc と lambda：第6章「ブロックと yield」、第6章「Proc と lambda の違い」

Relation が SQL を実行する時点：第22章「Relation は SQL をすぐに実行しない」

関連先の読み込みと N+1：第23章「N+1 問題」

必要な列と行だけを読む方法、find_each のバッチ：第26章「必要な列と行だけを読み込む」、第26章「全件を処理するときのバッチ分割」

例外がエラー応答になるまでの内部の処理：第16章「例外がエラー応答になるまで」

外部 API の失敗の分類と再試行：第30章「失敗後に呼び出し側が取る動作を決める」、第30章「再試行できる条件と回数を決める」
