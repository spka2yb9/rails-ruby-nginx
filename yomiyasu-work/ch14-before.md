# 保存処理：バリデーションとコールバック

空のタイトルを保存しようとしたときと、正しい記事を保存したときでは、save の中で通る処理が変わります。入力の検証、SQL の実行、保存後の処理をログに沿って並べます。

- 検証に失敗したときの save の戻り値と save! の例外を読み分けられる

- モデルの一意性検証だけでは同時に入る同じ値を防ぎ切れない理由を説明できる

- 保存中に実行するコールバックと、DB への変更が確定してから行う処理を使い分けられる

## 保存する前に値を検証する（validation-basics）

Web アプリケーションでは、利用者がフォームに入力した値から記事などのレコードを作り、データベースに保存します。入力は空のことも、範囲外の数値のこともあります。デモの articles テーブルの title 列は空の文字列も NULL も受け付けるので、何も確かめずに保存すると、タイトルの無い記事ができます。

検証の規則が無い Article（デモでの実行結果。INSERT の列は一部を省略）

保存する前に値が正しいかを確かめること（検証）をバリデーション（validation）と呼びます。Rails ではモデルに validates で検証の規則を書きます。presence: true は値が空でないこと、numericality は値が数値であることを確かめる規則です。ほかに、長さ（length）、形式（format）、一意性（uniqueness）などの規則があります。デモの Article に次の2行を加えて試しました。

デモでの実行結果（INSERT の列は一部を省略）

valid? は規則を順に確かめ、問題が無ければ true を返します。見つかった問題は errors に属性ごとに記録され、full_messages は属性の名前を付けた文の配列を返します。タイトルも閲覧数も規則に合わない c では、2つの問題がまとめて記録されました。

save は保存の前に検証を行い、通らなければ SQL を1つも送らずに false を返します。persisted?（保存済みかどうか）も false のままです。save! は、同じ場合に ActiveRecord::RecordInvalid の例外を投げます。タイトルを入れ直すと検証に通り、INSERT が送られました（図 24-1）。

図 24-1 検証の結果と save上の実行結果をまとめた図。

コントローラーでは save の戻り値で処理を分けます。Rails のジェネレーター（ひな形のファイルを作るコマンド）で Article の scaffold_controller を作ると、create アクションとフォームのテンプレートは次のようになりました。

app/controllers/articles_controller.rb（生成されたファイルの create）

app/views/articles/_form.html.erb（生成されたファイルの先頭）

保存できれば記事のページへ移動し（redirect_to）、保存できなければ入力フォーム（new）を 422 Unprocessable Content の状態で表示し直します。フォームは article.errors の問題を1件ずつ full_message で並べるので、利用者はどの入力を直せばよいかが分かります。

バッチ処理やテストで save が false を返した理由を調べるときも、同じ errors を見ます。Rails コンソールで同じ値のレコードを作り、valid? と errors.full_messages を実行すると、どの属性がどの規則に合わなかったかが分かります。errors が空なのに save が false を返す場合は、検証ではなくコールバックが保存を中断しています（「保存の中断」の節）。

## 保存の前後に処理を足すコールバック（callback-basics）

保存するたびに必ず行いたい処理があります。たとえば、タイトルの前後の空白を取り除く、記事を作ったことをログに残す、コメントが付いたら記事を開いている画面に知らせる、などです。これらを保存するアクションごとに書くと、書き忘れる場所が出ます。Rails では保存の決まった時点で呼ぶメソッドをモデルに登録できます。このメソッドをコールバック（callback）と呼びます。

デモでの実行結果（INSERT・UPDATE の列は一部を省略）

before_validation に登録した strip_title は検証の前に呼ばれ、INSERT の値は空白を除いた「前後に空白」になりました。after_create に登録した log_created は INSERT の後に呼ばれ、MySQL が割り当てた id（10016）を使えています。update! でも strip_title は呼ばれましたが、送られたのは UPDATE で、after_create は呼ばれませんでした（図 24-2）。

図 24-2 コールバックが呼ばれた位置上の実行結果を図にしたもの。

コールバックの名前は before_（前）か after_（後）と、どの処理の前後かを組み合わせたものです。主なものを挙げます。

コールバック | 呼ばれる時点 |

before_validation・after_validation | 検証の前・後 |

before_save・after_save | 新規作成と更新の両方で、INSERT・UPDATE の前・後 |

before_create・after_create | 新規作成の INSERT の前・後 |

before_update・after_update | 更新の UPDATE の前・後 |

after_commit | COMMIT の後 |

デモの Comment には after_create_commit -> { broadcast_append_to article, target: "comments" } が書かれています。after_create_commit は、新しいコメントの INSERT が COMMIT された後に呼ばれるコールバックです。この処理は記事を開いているブラウザーに新しいコメントを送ります。

検証とコールバックは、どちらも save の中で決まった順に実行されます。上の出力でも、log_created は INSERT の後、COMMIT の前に呼ばれていました。次の節からは、save を呼んだときに Rails の中で検証・コールバック・SQL がどの順に実行されるかを、Rails のコードと実測で確かめます。

## save が通るモジュール（call-chain）

「保存する前に値を検証する」と「保存の前後に処理を足すコールバック」の節で見たとおり、save を1回呼ぶと、検証、コールバック、SQL の送信が決まった順に実行されます。 INSERT の前後の BEGIN と COMMIT は、保存の変更をまとめて確定するトランザクションの SQL で、途中で失敗すれば ROLLBACK で取り消します（第20章「Transaction：まとめて確定し、まとめて取り消す」）。

Rails はこれらを1つの大きな save に書かず、機能ごとのモジュールに同じ名前の save を定義し、super でつないでいます。 super は ancestors（メソッドを探す順に並べたクラスとモジュールの一覧）で次にある、同じ名前のメソッドを呼びます（第5章「super は ancestors の次から探す」）。小さな例で確かめます。

super_chain.rb と実行結果（Ruby 4.0.9）

後から include した Transactions が ancestors の前のほうにあるので、先に呼ばれます。 Transactions の save が BEGIN を出して super を呼ぶと Validations の save が呼ばれ、そこからさらに super で Base の save が呼ばれます。Base から戻った後に COMMIT が出ました。 ActiveRecord の save も、同じ形でモジュールを順にたどります。

第21章「基本操作と使い分け」で、save は検証に失敗すると SQL を実行せずに false を返し、save! は例外を投げることを確かめました。この章では、その動作が Rails の中でどう作られているかを見ます。

save は1つのメソッドではなく、ActiveRecord::Base に include された複数のモジュールが同じ名前で定義し、super でつないでいます（第5章）。デモのアプリケーションで、Article の save などを super_method（super で次に呼ばれるメソッドを返す Ruby のメソッド）でたどりました。

この一覧は、第2章「メソッドの定義場所を調べる」の方法（super_method を nil になるまで繰り返し呼ぶ）で出したものです。各行は、そのメソッドを定義しているモジュールと、定義のあるファイルと行です。上の行のメソッドが super を呼ぶと、すぐ下の行のメソッドが実行されます。

次の図は上の一覧の3つのメソッドを左から列に並べたものです。左の列の Suppressor から下へ super をたどり、列の一番下の Persistence から、太い矢印で次の列の一番上へ移ります。

save から INSERT までの super の連鎖上の一覧を図にしたもの。モジュール名の ActiveRecord:: とファイルの行は省略している。太い枠はこの章でコードを引用して読むモジュール。更新のときは、中央の列の Persistence から _update_record の連鎖に進む（図では省略）。

一覧が save・create_or_update・_create_record の3つに分かれているのは、メソッドの名前が途中で変わるためです。save の一番下にある Persistence の save は create_or_update を呼び、create_or_update の一番下にある Persistence の定義は、新規作成なら _create_record、更新なら _update_record を呼びます。3つのメソッドのどれも、複数のモジュールが同じ名前で定義して super でつないでいます。各モジュールがこの連鎖の中でしていることは次のとおりです。

モジュール | この連鎖の中でしていること |

Suppressor | Article.suppress { … } のブロックの中で呼ばれたときだけ、保存せずに true を返す。それ以外は何もせずに super を呼ぶ |

Transactions | 内側をトランザクションの中で実行する |

Validations | 検証し、通らなければ内側を呼ばない |

Callbacks | before_save や after_create などのコールバックを、内側の前後で実行する |

Timestamp | created_at・updated_at に現在の時刻を入れる |

Dirty | 保存が終わった後で、属性の変更の記録（第21章「変更の追跡」）を保存済みの状態に切り替える |

Encryption::EncryptableRecord | 暗号化を宣言した属性を、INSERT する列に必ず含める |

Locking::Optimistic | 楽観的ロックの列（lock_version。第25章「楽観的ロック」）を、INSERT する列に必ず含める |

CounterCache | INSERT の後で、counter_cache を指定した関連の親の件数の列を1増やす（第23章「counter_cache と inverse_of」） |

Persistence | save から create_or_update を呼び、新規作成か更新かを判定して、INSERT か UPDATE を送る |

この節では、保存の順序を決めている Transactions・Validations・Callbacks・Persistence の4つを読みます。外側から順に見ていきます。Transactions の save は、内側をトランザクションの中で呼びます。次の引用では、内側（検証から INSERT まで）がどの行で実行されるかと、その戻り値が偽のときに何が起きるかを確かめます。

activerecord/lib/active_record/transactions.rb（383〜385行目、431〜448行目）

def save(**) は、括弧の中の2つのアスタリスクで、validate: false のようなキーワード引数を名前を付けずに受け取ります。引数を書かない super は、受け取った引数をそのまま次の save（Validations の定義）に渡します。{ super } はブロックなので、この行ではまだ実行されません。

with_transaction_returning_status の最初の2行（with_connection と with_pool_transaction_isolation_level）は、データベースへの接続を取り出し、トランザクションの分離レベルを指定する処理です。保存の順序には関係しません（接続と分離レベルは第25章）。

connection.transaction do … end が、ブロックの中をトランザクションとして実行します。

status = yield の yield が、save から渡されたブロック { super } を実行します。検証、コールバック、INSERT はすべてこの1行の中で実行され、その結果（true か false）が status に入ります。

最後の行の status が、このメソッドの戻り値です。save はそれをそのまま返します。

内側が false を返すと ActiveRecord::Rollback（トランザクションを取り消すための Rails の例外）を投げてトランザクションを取り消します。この例外は transaction メソッドの中で受け止められるので、save を呼んだ側には届きません。呼んだ側には、戻り値の false だけが返ります。add_to_transaction は、このレコードを現在のトランザクションに登録する処理で、COMMIT の後に after_commit（トランザクションのコールバック（transaction callbacks））を呼ぶために使われます。その内側の Validations と Persistence は次のとおりです。

activerecord/lib/active_record/validations.rb（47〜49行目）・persistence.rb（390〜394行目、923〜928行目）

検証に通らなければ、Persistence の save を呼ばずに false を返します。通れば create_or_update が新規なら _create_record、既存なら _update_record を呼びます。引用の中の次の4か所が、save の動作を決めています。

perform_validations(options) ? super : false は、perform_validations が真なら super（Persistence の save）を呼び、偽なら false を返します。perform_validations は valid? を呼ぶメソッドで、save(validate: false) と呼ばれたときだけ、検証せずに真を返します。

Persistence の save の rescue ActiveRecord::RecordInvalid は、create_or_update の中でこの例外が起きたときに false を返します。たとえば、コールバックの中で別のレコードを save! して、そのレコードが検証に通らなかった場合です。

new_record? は、まだ INSERT していないレコードで真になります。Article.new で作ったレコードは _create_record に、Article.find などで読み込んだレコードは _update_record に進みます。

result != false は、内側の結果を true か false に直す式です。_create_record は id を、_update_record は更新した行数を返すので、内側が false を返したとき以外は true になります。save が id ではなく true を返すのはこの行のためです。

Callbacks モジュールは、_create_record・_update_record と create_or_update をコールバックで包んでいます。

activerecord/lib/active_record/callbacks.rb（439〜449行目）

_run_save_callbacks は、第8章で見た ActiveSupport::Callbacks が define_model_callbacks :save から生成したメソッドです。_run_save_callbacks { super } は、before_save のコールバック、ブロック、after_save のコールバックの順に実行します。ブロックの中の super は Persistence の create_or_update です。そこから呼ばれる _create_record も Callbacks の定義が先に見つかるので、INSERT は before_create と after_create の間で送られます。before のコールバックが保存を中断したときは、_run_save_callbacks はブロックを実行せずに false を返します（「保存の中断」の節）。

ここまでをまとめると図 24-3 のようになります。外側の枠から内側へ、呼ばれる順に並べています。内側の処理が終わると、逆の順に外側へ戻ります。

図 24-3 save の入れ子新規作成の場合。Rails 8.1.4.1 の transactions.rb・validations.rb・callbacks.rb・persistence.rb を読んでまとめた模式図。Timestamp や Dirty などの層は省略している。

この入れ子から、業務のコードで起きる次の動作を説明できます。

before_save は Validations より内側にあるので、検証の後に呼ばれます。before_save で値を補っても、その値は検証に間に合いません。空のときに既定の値を入れるような処理は before_validation に書きます。

検証に通らなかったときは Validations より内側が呼ばれないので、before_save も after_save も実行されません。

after_save と after_create は Transactions の内側にあるので、呼ばれた時点ではまだ COMMIT されていません（「after_save と after_commit」の節）。

検証も Transactions の内側にあるので、検証が送る SELECT は save のトランザクションの中で実行されます（「一意性の検証と競合」の節）。

コールバックや INSERT の中で例外が起きると、バックトレース（例外が起きた時点で呼び出し中だったメソッドの一覧）には、persistence.rb、callbacks.rb、validations.rb、transactions.rb の save や create_or_update の行が内側から順に並びます。この並びは上の連鎖と同じです。調査では、その前後にあるアプリケーションの行（app/ で始まるパス）を探すと、例外を起こしたコールバックと、save を呼んだ場所が分かります。

## コールバックの実行順と SQL（callback-order）

「保存の前後に処理を足すコールバック」の節で見た before_ と after_ のほかに、around_ で始まるコールバックがあります。 around のコールバックは対象の処理を自分の中から呼ぶメソッドです。次の例では、yield の行で保存の処理が実行されるので、前と後の両方を1つのメソッドで扱えます。 yield を呼ばなければ、その先の処理には進みません。

around_save の書き方

保存には検証する段階、新規作成か更新かに応じてSQLを実行する段階、トランザクションを確定する段階があります。 after_saveは保存処理の後、after_commitはDBでの確定後です。 同じ「後」でも基準になる出来事が違うため、ログの順をこの段階に対応付けると、どの処理がまだ取り消され得るかを判断できます。

Article に保存に関わる主なコールバックを登録し、コールバックと SQL を実行順に同じ一覧に記録しました。around のコールバックはブロックを呼ぶ前と後に記録しています。

図 24-4 create! のコールバックと SQL上の実行結果を図にしたもの（Rails 8.1.4.1、MySQL 8.4.13）。

この結果から、次のことが分かります。

検証のコールバックが先に、save のコールバックがその後に、create（または update）のコールバックがさらに内側で実行されます。Rails ガイドに書かれた順と同じです 。

BEGIN が送られたのは INSERT の直前でした。Rails の上では save の最初にトランザクションを開始していますが、実際の BEGIN は最初の SQL を送るときまで遅らせています。検証が失敗した場合や、変更が無くて UPDATE しない場合は、BEGIN も送られません（第21章の2回目の save!）。

after_save は COMMIT の前、つまりトランザクションの中で実行され、after_commit は COMMIT の後に実行されます。

around_save（前）から around_save（後）までの間に、create のコールバックと INSERT が入っています。図 24-3 で、save のコールバックの層が create のコールバックの層を包んでいるのと同じ並びです。

コールバックに書いた処理が期待した時点で動いているかを調べるときは、開発環境のログ（log/development.log）で、その処理が出したログの行と BEGIN・INSERT・COMMIT の行の前後を見ます。処理の行が COMMIT より前にあれば、その処理はトランザクションの中で実行されています。

## バリデーション（validations）

「保存する前に値を検証する」の節で見たとおり、validates は検証の規則を登録する宣言で、規則は valid? や save のときに確かめられます。 規則を書いた時点でレコードを調べるわけではありません。 この節では検証の中で SQL を実行する規則と、型変換の前の値を調べる規則を見ます。

belongs_to の存在の検証は、外部キーが指す相手の行が本当にあるかを、相手のテーブルを SELECT して確かめます（第23章「関連の基本的な使い方」）。 型変換はフォームから文字列で届いた値を、列の型に合わせて整数や日時に変えることです（第21章「列の型と型変換」）。

valid? は、検証のコールバック（validates で登録したもの）を実行し、errors が空かどうかを返します（validations.rb の 69〜73 行目）。デモでは validates :title, presence: true を加え、空のタイトルで save すると、before_validation と after_validation だけが実行されて false が返り、SQL は1つも送られませんでした。errors.full_messages は ["Title can't be blank"] でした。

検証の中には SQL を実行するものがあります。belongs_to は既定で相手の存在を検証し（belongs_to_required_by_default）、外部キーだけが設定されていると、相手を読み込んで確かめます。belongs_to_required_by_default は load_defaults 5.0 以降で true になる設定です。belongs_to :article, optional: true と書いた関連では、この検証は実行されません。

1行目は article_id が nil なので、SELECT を送らずに「Article must exist」になります。2行目は article_id が 1 なので、articles テーブルから id が 1 の行を SELECT し、見つかったので検証に通りました。3行目も同じ形の SELECT を送りますが（上の出力には載せていません）、id が 999999 の行が無いので、1行目と同じエラーになります。

コメントを大量に作る処理では、この確認の SELECT が1件ごとに実行されます。親のレコードを読み込んでから article.comments.build のように関連を通して作れば、読み込み済みの親が使われます。

validates :views_count, numericality: true のような数値の検証は、型変換の前の値（views_count_before_type_cast）を調べます。第21章で見たとおり、"abc" は Integer の型変換で 0 になりますが、検証では数値でないと判定されます。

## 入力の検証と固有の規則を書く（validation-design）

validates には空欄と数値の確認以外にも、よく使う条件が揃っています。たとえば length: { maximum: 120 } は長さ、format: { with: /\A[a-z0-9-]+\z/ } は文字の形式、inclusion: { in: %w[public private] } は候補への所属、comparison: { greater_than: :starts_at } は別の属性との比較です。allow_nil: true は nil、allow_blank: true は空文字なども含めた空の値のときにその検証を省きます。

公開済みの記事だけ本文が必須なら validates :body, presence: true, if: :published? と書けます。on: :create で作成時だけ、on: :publish のような独自の文脈では valid?(:publish) や save(context: :publish) でその検証を呼びます。どの保存経路でも守るべき条件は特定の画面や文脈に閉じ込めず、DB の制約（NOT NULL や一意の索引など）も組み合わせます。

同じレコードの複数属性を照合する例

validate（末尾に s が無い）は、検証のときに呼ぶメソッドを登録します。validates が属性と規則の種類を指定するのに対して、validate では規則をメソッドの中に自分で書きます。メソッドの中で errors.add(属性, 文) を呼ぶと問題が1件記録され、valid? は false になります。上の例では、公開日時（publish_at）と期限（expires_at）の両方に値があり、期限が公開日時以前のときだけ、expires_at に問題を記録します。何も記録しなければ、この規則には通ったことになります。

同じ属性の検証を複数モデルで使うときは ActiveModel::EachValidator を継承し、validate_each(record, attribute, value) に規則を書けます。規則が単一モデルに固有なら validate のメソッドに書くほうが、どこで使われるかを把握しやすくなります。

EachValidator を継承した検証と、その使い方（Rails ガイドの例をもとにした形）

validates に email: true と書くと、Rails はキーの名前から EmailValidator というクラスを探し、email 属性の値を validate_each に渡します。引数の record は検証中のレコード、attribute は属性の名前（:email）、value はその属性の値です。問題があれば、validate のメソッドと同じように record.errors.add で記録します。

## 一意性の検証と競合（uniqueness）

「同じメールアドレスがないかを調べる」と「同じメールアドレスを保存させない」は、同時に処理が進む場合には別の条件になります。 AとBがほぼ同時に存在確認を行い、どちらも「まだない」と判断した後、それぞれ保存することがあり得るためです。 順番に1件ずつ試したときに成功しても、この競合は検出できません。

索引は、列の値から行をすばやく探すために DB が作るデータです（第19章「インデックスは列の値の順に並べた別のデータ」）。 索引を作るときに一意（unique）を指定すると、DB は同じ値を持つ2行目の INSERT や UPDATE を拒否します。これを一意の索引と呼びます。 デモの authors テーブルの email 列に付いている index_authors_on_email が、一意の索引の例です。

モデルの一意性の検証は利用者へ検証エラーを返すために使えます。 同じ値の保存を確実に防ぐのは、DB 側の一意の索引です。 検証と保存の間にも別の処理が入れることが、アプリ側の確認だけでは一意性を保証できない理由です。

validates :email, uniqueness: true は、同じ値の行があるかを SELECT で調べます。

この確認と INSERT の間には時間の差があるので、同時に同じ値を保存すると、両方が確認に通ることがあります。同時の保存は、たとえば利用者が登録のボタンを続けて2回押し、同じ内容の要求が2つ届いたときに起こります。デモでは、検証の後に 0.3 秒待つコールバックを入れ、2つのスレッド（1つのプロセスの中で並行して進む処理の流れ。第39章「スレッドと同時に進む処理」）から同じメールアドレスで Author.create! を実行しました。

図 24-5 一意性の検証の競合上の実行結果を図にしたもの。ログはスレッドごとに並べ替えている。

1行目の「結果」は、2つのスレッドの create! の結果です。片方は成功し、もう片方は例外になりました。その下は各スレッドが送った SQL です。T1 も T2 も、BEGIN の次に検証の SELECT を送っています。検証は save のトランザクションの中で実行され（図 24-3）、この SELECT がそのトランザクションの最初の SQL だからです。どちらの SELECT も、相手の INSERT より前に実行されたので0件でした（図 24-5）。

両方のスレッドが検証に通り、2件目の INSERT は authors テーブルの一意の索引（index_authors_on_email）で止められました。Rails ガイドも、uniqueness の検証はデータベースに一意性の制約を作らないので、別々の接続から同じ値を保存できてしまうと説明し、一意の索引を作るよう求めています。索引があれば、重複は ActiveRecord::RecordNotUnique として検出できます。利用者に検証エラーとして見せたい場合は、この例外を rescue して errors に追加します。

RecordNotUnique を検証エラーと同じ表示にする書き方の例

save は検証の失敗では false を返しますが、一意の索引の違反は検証を通った後の INSERT で起きるので、false ではなく例外になります。errors.add(:email, :taken) は、uniqueness の検証が失敗したときと同じ「has already been taken」の問題を email に記録します。uniqueness の検証を書いたモデルで、本番のログに ActiveRecord::RecordNotUnique が出ているときは、まずこの競合を疑います。

## 保存の中断（halting）

before で始まるコールバックの中で throw :abort を実行すると、保存が中断されます（第8章）。デモでは、halt 属性が真なら中断する before_save を、記録用の around_save より後に登録しました。中断するコールバックは、たとえば次のように書きます。

条件に合うときに保存を中断する before_save の例

create のコールバックと INSERT は実行されず、SQL は1つも送られませんでした。save は false を返し、save! は ActiveRecord::RecordNotSaved を投げます。検証の失敗で save! が投げるのは ActiveRecord::RecordInvalid なので、例外のクラスで原因を区別できます。around_save の後半が実行されているのは、第8章で見た「around は、それより後に登録したコールバックと本体を包む」規則のとおりです。

次の図は上の出力を実行された順に上から並べ、around_save が包む範囲を外側の枠で示したものです。中断した before_save は内側の枠（yield の中）にあり、throw :abort の後、処理は太い矢印のとおり around_save（後）に戻ります。

throw :abort で中断した save上の出力をもとにした模式図。外側の枠は記録用の around_save、内側の枠はその yield で実行される範囲。破線の箱は実行されなかった処理。

save! が RecordNotSaved を投げるのは、Persistence の save! が、create_or_update の戻り値が偽のときにこの例外を投げるためです。中断されると Callbacks の create_or_update が false を返すので、|| の右側が実行されます。

activerecord/lib/active_record/persistence.rb（423〜425行目）

save が false を返した理由を調べる

throw :abort は errors に何も記録しません。そのため、中断された save は false を返しますが、errors.full_messages は空の配列です。save が false を返したときは、次の順に確かめます。

errors の状態 | false になった理由 | 次に確かめること |

errors.full_messages に文がある | 検証に通らなかった | 文が示す属性の値と、その属性の validates の規則 |

errors が空 | before のコールバックが throw :abort を実行した | モデルと、モデルが include しているモジュールの中の throw :abort |

コールバックの中で、別のレコードの save! や create! が RecordInvalid を投げた（「save が通るモジュール」の節で読んだ Persistence の save の rescue） | 同じ値で save! を呼び、例外のメッセージとバックトレースを見る |

errors が空のときは、save を save! に変えて実行すると、例外のクラスで2つの理由を区別できます。before_save・before_create・before_update での中断なら RecordNotSaved、別のレコードの検証の失敗なら、そのレコードの RecordInvalid です。どのコールバックが登録されているかは、Rails コンソールで次の式を実行すると分かります。before_save に登録したメソッドの名前（ブロックで登録したものは Proc）を、登録した順に並べた配列が返ります。Rails や gem が登録したコールバックが含まれることもあります。

before_save に登録されているコールバックの一覧を取り出す式

_save_callbacks は、第8章「ActiveSupport::Callbacks の仕組み」で見た、コールバックのチェーンを返すクラスメソッドです。create のコールバックなら _create_callbacks、検証のコールバックなら _validation_callbacks を使います。

中断した理由を呼び出し側に伝えたいときは、throw :abort の前に errors.add で理由を記録します。errors.add だけでは保存は止まりません。before_save が呼ばれる時点では検証がすでに終わっていて、その後に errors を調べる処理が無いためです。

理由を errors に記録してから中断する書き方

## INSERT と UPDATE の中身（insert-update）

一番内側の Persistence の _create_record は次のとおりです。

activerecord/lib/active_record/persistence.rb（952〜975行目）

デモの INSERT には、値を代入していない列も含めてすべての列が入っていました。load_defaults 7.0（どのバージョンの Rails の既定の設定を使うかを決める config/application.rb の指定）以降は partial_inserts が false で、新規作成では列を絞らないためです（デモでも Article.partial_inserts? は false、partial_updates? は true）。MySQL は INSERT の RETURNING（INSERT した行の列の値を結果として返す SQL の指定）に対応していないので（Rails の MySQL アダプターでは MariaDB 10.5 以上だけが対応）、主キーの値は接続が返す最後の挿入 ID（AUTO_INCREMENT の列に MySQL が割り当てた値）から設定されます。created_at・updated_at は、Timestamp モジュールの _create_record がこの前に設定しています。UPDATE で変更した列だけが送られる仕組みは第21章で見たとおりです。

## 検証とコールバックを通らないメソッド（skip）

Rails ガイドは、コールバックを実行しないメソッドとして update_column・update_columns・update_all・insert_all・upsert_all・delete・delete_all・increment!・touch_all などを、検証を実行しないメソッドとして同様のものと save(validate: false) などを挙げています。デモでの SQL は次のとおりです。

update_column は updated_at も更新しません。update_all には、楽観的ロックの列（更新のたびに1増やして、同時の更新を見つけるための番号の列。第25章「楽観的ロック」）があるモデルでは、指定していなくても lock_version を1増やす処理が入っています（relation.rb の 619〜625 行目）。実際にデモでは、update_all の後に、それ以前に読み込んでいたレコードを update! すると ActiveRecord::StaleObjectError になりました。insert_all や delete_all はコールバックを通らないので、counter_cache の列（第23章）も更新されません。これらのメソッドは速い代わりに、モデルに書いた規則を通らないことを前提に使います。

## after_save と after_commit（after-commit）

DBの変更はロールバックできますが、外部へ送ったメールをDBの操作で取り消すことはできません。 たとえば保存直後にメールを送り、その後に同じトランザクション内で失敗すると、DBには保存が残らず、メールだけ送信済みという状態になります。 保存後の外部処理を考えるときは、SQLの実行と変更の確定を区別します。

after_commitは、DBの変更が確定した後に処理を実行する時点です。 ただし、そこで行う外部処理自体の成功までDBが保証するわけではありません。 保存の確定を前提にできることと、外部処理の失敗をどう記録・再試行するかは、別に設計する必要があります。

下のコードでは、記事のタイトルを update! した後も、外側の transaction ブロックが続きます。ログの「ブロックの最後」を目印に、2つのコールバックがどこで呼ばれるかを追ってください。

図 24-6 外側のトランザクションと after_commit上の実行結果を図にしたもの。

after_save は UPDATE の直後、「ブロックの最後」より前にあります。ここで更新通知を送ると、ブロックの残りで例外が起きてタイトルが元に戻っても、通知は相手に届いてしまいます。after_commit はログの SQL COMMIT の後にあります。こちらから通知を送れば、記事の変更が取り消された場合には通知の処理も呼ばれません。ジョブで更新後の記事を読む場合の例は第28章「トランザクションと投入の時刻」にあります。

Rails 7.2 との違い

save の入れ子、コールバックの順、検証の仕組みは Rails 7.2.4 でも同じです。ActiveJob の enqueue_after_transaction_commit は、7.2 の load_defaults 7.2 ではアプリケーション全体の設定として :default が入ります。8.1 ではアプリケーション全体の設定が削除され、ジョブのクラスごとの設定（既定は false）になっています（activejob の CHANGELOG）。

## 永続化の近くに置く処理と公開のような業務操作（callback-boundaries）

保存のたびに必要な正規化なら、normalizes :email, with: ->(value) { value.strip.downcase } のような属性の宣言や、必要に応じて before_validation に置けます。公開や承認のように、実行者・許可・日時の意味を持つ操作には publish!(actor:) のようなメソッドを用意すると、呼び出し側から何が起こるかを読めます。複数モデルの更新をコールバックで連鎖させる構成では、直接保存する経路と一括 SQL の経路で作用がずれることにも注意します。

after_create_commit、after_update_commit、after_destroy_commit は確定した操作の種類を絞るために使えます。コミット後のジョブへ通知を移した場合も、確定とジョブ投入の間の失敗はあり得ます。通知の記録まで確実に残す設計は 外部決済・部分失敗・再実行の設計で扱います。

保存の検証を通さない操作にも違いがあります。touch はタイムスタンプを更新し、after_touch など対応するコールバックを通ります。increment! は数値列を DB で増やす操作で、通常の保存時の検証とコールバックを通りません。一括更新でカウンターやキャッシュの無効化がずれないかも、採用した経路で確認します。

## まとめ（summary）

validates で書いた規則は valid? と save で確かめられ、問題は errors に記録されます。検証に通らなければ save は SQL を送らずに false を返し、save! は RecordInvalid を投げます。

コールバックは保存の決まった時点で呼ばれるメソッドです。before_validation は検証の前、after_create は INSERT の後、after_commit は COMMIT の後に呼ばれます。

save は Transactions → Validations → Callbacks → Persistence の順の入れ子で、検証とコールバックはトランザクションの中で実行されます。BEGIN は最初の SQL の直前に送られます。

コールバックは、検証、save、create（update）の順に内側へ入り、after_save は COMMIT の前、after_commit は COMMIT の後に実行されます。

belongs_to の存在確認と uniqueness の検証は SELECT を実行します。uniqueness だけでは同時の保存で重複が起きるので、一意の索引が必要です。

before のコールバックの throw :abort で保存は中断され、save は false、save! は RecordNotSaved になります。

新規作成の INSERT にはすべての列が入り、UPDATE には変更した列だけが入ります。

update_column・update_all・insert_all などは検証とコールバックを通りません。update_all は lock_version を自動で増やします。

外部に影響する処理は after_commit に書きます。
