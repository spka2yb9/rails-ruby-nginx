# 非同期処理（ActiveJob・Sidekiq）

メールの送信が終わるまで利用者を待たせずに、先に画面を返したいことがあります。仕事を登録する Rails のコードと、後でそれを取り出して実行するプログラムを別々に追います。

- perform_later を呼ぶ側と、キューから取り出して perform を実行する側を区別できる

- 保存したレコードをジョブに渡すとき、DB への変更が確定する時点を考えられる

- 途中で失敗して同じ仕事が再実行されても、二重に更新しない方法を説明できる

- Sidekiq と Solid Queue の仕事の保存先を区別し、遅れや再試行の状況を調べられる

## 時間のかかる処理を応答の後に回す（why-async）

Web アプリケーションには、要求の処理の中で行うと時間のかかる仕事があります。メールの送信ではメールのサーバーに接続して内容を渡し終えるまで待ちます。決済や地図のような外部のサービスの API（ほかのプログラムがそのサービスの機能を使うための呼び出し方）を呼ぶと、相手の応答を待ちます。これらを要求の処理の中で行うと、その時間だけ利用者への応答が遅れます。Puma のスレッドもその間ふさがるので、同時に処理できるほかの要求も減ります（第39章「Puma が受け持つこと」）。

デモのアプリケーションに、メールの送信の代わりに2秒待つジョブ（job）を書きました。ジョブは後で実行する仕事を1つのクラスにまとめたものです（書き方は「ActiveJob のジョブの書き方」の節）。

app/jobs/notice18_job.rb（デモ）

このジョブを、その場で実行する perform_now と、キュー（実行を待つ仕事を順に並べておく置き場所。次の節）に入れるだけの perform_later で呼び、それぞれの呼び出しから戻るまでの時間を測りました。

bin/rails runner で実行したコードと出力（Rails 8.1.4.1・Sidekiq 8.1.7）

perform_now はジョブの perform をその場で実行するので、2秒待ってから戻りました。コントローラーのアクションの中で呼べば、応答もその分だけ遅れます。perform_later はジョブをキューに入れて 0.05 秒以内に戻りました。perform は、Sidekiq という別のプロセスが後で実行します（図 28-1）。呼び出した処理が終わるのを待ってから次へ進む方式を同期、終わるのを待たずに先へ進む方式を非同期（asynchronous）と呼びます。Rails のガイドは時間のかかる仕事を要求と応答のやり取りの外に出し、要求への応答を速く保つことを、バックグラウンドのジョブの目的としています。

非同期にすると、応答を返した時点では、メールはまだ送られていません。送信に失敗しても、利用者への応答はすでに成功として返っています。失敗したジョブをやり直す仕組みは「再試行と Dead」の節で扱います。

図 28-1 perform_now と perform_laterデモでの実測（bin/rails runner と Sidekiq のログの時刻）をもとにした模式図。

## キューとワーカー、Redis（queue-worker）

非同期の処理は仕事を受け付ける側と実行する側を分け、その間にキュー（queue）を置いて作ります。キューは先に入れたものから順に取り出す置き場所です。キューから仕事を取り出して実行する側をワーカー（worker）と呼びます。Ruby の Thread::Queue で、1つのプロセスの中にキューとワーカーを作りました。Thread::Queue の pop は、キューが空なら、次の値が入るまでスレッドを待たせます。

queue_worker.rb

実行結果（Ruby 4.0.9）

受付の側（メインスレッド）は3通のメールをキューに入れて、すぐに「応答を返した」まで進みました。ワーカーのスレッドはキューから入れた順に1通ずつ取り出し、1秒ずつかけて送りました。ただし、このキューはプロセスのメモリーの中にあります（第39章「プロセスとメモリー」）。プロセスが終われば、キューに残っていた仕事も消えます。Puma のワーカーのような別のプロセスからは、このキューに仕事を入れられません。そこで Rails のアプリケーションでは、キューをプロセスの外の Redis などに置きます。

Redis はデータをメモリーに置き、ネットワークを通じてほかのプログラムに読み書きさせるサーバーのプログラムです。データベースと同じように独立したプロセスとして動き、複数のプロセスから同じデータを読み書きできます。Redis のリストは値を順に並べて持つデータで、LPUSH で先頭に入れて RPOP で末尾から取り出すと、入れた順に取り出すキューになります。redis-cli（Redis にコマンドを送るプログラム）で試しました。1行ずつ別のプロセスとして実行しています。

redis-cli で Redis のリストを操作する（Redis 8.10.3）

LPUSH を実行した redis-cli のプロセスはすぐに終わりましたが、入れた値は Redis に残り、別のプロセスの LRANGE や RPOP から読めました。RPOP は、リストが空なら nil を返します。BRPOP は RPOP と同じく末尾から取り出しますが、リストが空なら、値が入るまで待ちます。

BRPOP で待つ（2つの端末で実行）

BRPOP は、別のプロセスが LPUSH するまで戻らず、値が入るとすぐに受け取りました。Sidekiq のワーカーはこの BRPOP で Redis のリストからジョブを取り出します。Puma のどのワーカーが入れたジョブも同じ Redis のリストに並び、Sidekiq のプロセスが取り出して実行します（図 28-2）。

図 28-2 キューとワーカーqueue_worker.rb の実行結果と、redis-cli での実測をもとにした模式図。

## ActiveJob のジョブの書き方（job-basics）

ActiveJob はジョブの書き方と投入の仕方を共通にする Rails の機能です。ジョブは app/jobs に置き、ApplicationJob を継承したクラスに perform メソッドを書きます。「時間のかかる処理を応答の後に回す」の節の Notice18Job では、次のように書きました（名前の 18 は、デモのアプリケーションでほかの章の例と区別するために付けたものです）。

queue_as :default はジョブを入れるキューの名前です。

perform に実行する処理を書きます。perform の引数が投入するときに渡す値です。ここでは記事の id を渡し、perform の中で Article.find で読み直しています（記事のオブジェクトそのものを渡す書き方は「引数のシリアライズと GlobalID」の節）。

投入するときは、クラスの perform_later に perform の引数を渡します。戻り値はジョブのオブジェクトで、job_id でジョブの ID を読めます。

前の節の2回の perform_later で、投入した側（runner）と実行した側（Sidekiq）のログには次の行が出ました。

投入した側と実行した側のログ（runner はログを画面にも出す設定を加えて実行。Sidekiq のログは時刻と ID の一部を省略）

Enqueued の行は、ジョブがキュー default に入ったことを示しています。Job ID は ActiveJob がジョブごとに付ける ID で、実行した側の Performing・Performed の行の Job ID と同じです。投入から約 0.02 秒後に実行が始まり、Sidekiq は2つのジョブを2つのスレッド（tid=5ht と tid=5gp）で同時に実行して、どちらも約2秒で終わりました。

実行する側が動いていないときは、ジョブはキューに残ります。デモの Sidekiq は default のキューだけを読むように起動しています。そこで、ジョブを basics18 という別のキューに入れてから、しばらくして basics18 を読む Sidekiq を起動しました。set(queue: "basics18") は、この1回の投入だけキューの名前を変える書き方です。

Sidekiq が読まないキューに入れてから、そのキューを読む Sidekiq を起動する（一部を省略）

投入から15秒後に起動した Sidekiq が、キューに残っていたジョブを取り出して実行しました。Rails のプロセスはジョブを Redis に入れた時点で仕事を終えていて、ジョブが実行されるかどうかは、Sidekiq のプロセスが動いているかで決まります。本番環境では Puma とは別に Sidekiq のプロセスを起動しておきます。

次の節からは、perform_later を呼んでから Sidekiq が perform を実行するまでの間を詳しく追います。ActiveJob がジョブを何に変換して Redis に入れるのか、Sidekiq がそれをどう取り出して実行するのかを、Redis の中身とログで確かめます。

## ジョブが投入されて実行されるまで（overview）

ここまでの3つの節で、perform_later がジョブを Redis のキューに入れてすぐに戻り、別のプロセスの Sidekiq が取り出して perform を実行することを見ました。 ActiveJob が決めているのはジョブの書き方と投入の仕方で、ジョブを実際にどこに保存し、どのプロセスが実行するかは、アダプターで切り替えます。 デモの開発環境は config.active_job.queue_adapter = :sidekiq で Sidekiq と Redis を使い、Rails 8 の新規のアプリケーションの本番環境は Solid Queue（「Solid Queue との違い」の節）を使います。

Rails のプロセスと Sidekiq のプロセスはメモリーが別なので、Ruby のオブジェクトをそのまま渡せません。そこでジョブを JSON という文字列にして Redis に入れます。 JSON は文字列・数値・配列・Hash などを決まった形式の文字列で表す書き方で、Ruby 以外の言語からも読めます。

ジョブを保存して実行する仕組みを、キューのバックエンドと呼びます。アダプターはActiveJob の共通API（perform・perform_later・retry_on など）から、バックエンドに合わせた呼び出しへ変換します。デモでは開発環境の設定に config.active_job.queue_adapter = :sidekiq を書き、Redis 8.10 と Sidekiq 8.1.7 を Docker で動かしました。

app/jobs/article_note_job.rb（デモ）

このジョブは Notice18Job と違い、記事の id ではなく記事のオブジェクトを受け取ります。note: と tags: はキーワード引数です。executions は ActiveJob がジョブごとに数えている実行の回数で、「再試行と Dead」の節で使います。

ArticleNoteJob.perform_later(article, note: "メモ", tags: [:urgent]) を呼ぶと、Rails のプロセスでは引数を JSON に変換して Redis に入れるところまでを行い、すぐに戻ります。実行は別のプロセス（Sidekiq）が受け持ちます（図 28-3）。

図 28-3 は左から右へ読みます。左の枠が投入する側の Rails のプロセス、中央が Redis、右の枠が実行する側の Sidekiq のプロセスです。左の枠の job.serialize は次の「引数のシリアライズと GlobalID」の節で扱います。アダプターと Wrapper、中央の queue:default と schedule、右の枠の Processor とポーラーは「Sidekiq の構成と Redis の中身」の節で、retry と dead は「再試行と Dead」の節で扱います。

図 28-3 投入から実行までSidekiq 8.1.7 の fetch.rb・processor.rb・scheduled.rb・job_retry.rb と、デモでの Redis の中身をもとにした模式図。

## 引数のシリアライズと GlobalID（serialize）

JSON で表せるのは、文字列・数値・true と false・null・配列・Hash（キーは文字列）だけです。Ruby の Symbol や Time のような値を JSON にして読み戻すと、別の型になります。

JSON にして読み戻す（Ruby 4.0.9 で実行）

読み戻すと、Hash のキーの Symbol（:note）と配列の中の Symbol（:urgent）は文字列になり、Time は時刻を書いた文字列になりました。 perform に Symbol や Time や記事のオブジェクトを渡しても、実行する側で元の型に戻せるように、ActiveJob は JSON にする前に型の情報を書き足します。 値を保存・転送できる形に変えることをシリアライズ、元に戻すことをデシリアライズと呼びます。

ジョブのクラス名や引数などを、保存・転送できるデータに変換することをシリアライズと呼びます。ActiveJob は次の Hash に変換して保存先の処理に渡します。

activejob/lib/active_job/core.rb（117〜132行目）

Hash のキーのうち、ログや調査で目にするものは次のとおりです。

job_class：ジョブのクラス名の文字列（"ArticleNoteJob"）です。実行する側は、この名前からクラスを探してジョブのオブジェクトを作り直します。キューにジョブが残っているうちにクラス名を変えると、実行する側は古い名前のクラスを見つけられず、ActiveJob::UnknownJobClassError になります。

job_id と queue_name：ログの Job ID と、queue_as で指定したキューの名前です。

arguments：perform_later に渡した引数です。serialize_arguments_if_needed が、JSON で表せる形に変換します。変換の結果はこの後で見ます。

executions：これまでに実行した回数です。投入した時点では 0 で、実行のたびに1増えます。

locale と timezone：投入した時点のロケール（表示に使う言語の設定）とタイムゾーンです。実行する側は、この2つに切り替えてから perform を呼びます。

enqueued_at：投入した時刻です。iso8601(9) は小数点以下9桁までの文字列にするので、「ActiveJob のジョブの書き方」の節のログの enqueued at 2026-11-16T07:07:53.437226107Z の形になります。

前の節の ArticleNoteJob.perform_later(article, note: "メモ", tags: [:urgent]) では、arguments は次のようになりました。配列の1つ目が article、2つ目がキーワード引数の Hash です。

ActiveRecord のオブジェクトは、属性ではなく GlobalID（gid://アプリケーション名/クラス名/id）だけが保存されます。実行するときに Article.find(1) で読み直すので、ジョブが実行される時点の最新のデータが使われます。Symbol・Date・Time・Duration などの JSON に無い型は _aj_serialized でクラス名を付けて保存し、キーワード引数は _aj_ruby2_keywords でキーワードだったことを記録します。

記事のオブジェクトを渡しても、投入した時点のタイトルや本文はジョブに保存されません。投入の後で記事が更新されると、ジョブは更新後の値を読みます。投入した時点の値を使いたいときは、perform_later(article, old_title: article.title) のように、その値を引数として渡します。

投入してから実行するまでの間にレコードが削除されると、読み直しに失敗します。デモで、記事を作って投入した直後に削除したところ、Sidekiq のログに次の例外が出ました。

Couldn't find Article with 'id'="10003" の部分は、実行する側が GlobalID から Article.find で読み直したときに、id が 10003 の行が無かったことを示しています。Notice18Job のように id を渡して perform の中で find するジョブでは、同じ場面で ActiveRecord::RecordNotFound になります。

この例外が起きたジョブは何度再試行しても成功しません。削除が起こりうるジョブでは、discard_on ActiveJob::DeserializationError でジョブを捨てるようにします。discard_on はジョブのクラスの中に書きます。rails new で作られる app/jobs/application_job.rb には、この行がコメントの形で入っています。

レコードが削除されていたらジョブを捨てる

同じ例外は、レコードが削除されたときのほかに、レコードを作った側がまだ COMMIT していないときにも起きます。その場合の原因と直し方は「トランザクションと投入の時刻」の節で扱います。

## Sidekiq の構成と Redis の中身（sidekiq）

Redis は値をキー（名前）ごとに保存します。この節に出てくる queue:default・schedule・retry は、Sidekiq が使うキーの名前です。 値の種類には「キューとワーカー、Redis」の節で使ったリストのほかに、ZSET（ソート済みセット）があります。ZSET は値ごとにスコアという数値を持ち、スコアの小さい順に並びます。

ZSET に入れて、スコアで取り出す（redis-cli。Redis 8.10.3）

スコアに実行する時刻を入れておけば、「今の時刻以下のもの」を取り出すだけで、実行の時刻が来たジョブがわかります。 時刻は UNIX 時刻（1970年1月1日 0時（UTC）からの秒数）で表します。1794812800 は 2026年11月16日 7時6分40秒（UTC）です。

この節では、perform_later が Redis のどのキーに何を入れ、Sidekiq のプロセスがそれをどう取り出して perform を呼ぶかを確かめます。ジョブが実行されないときや遅れて実行されるときに、Redis のどのキーを調べるかがここからわかります。

Sidekiq のアダプターは、ActiveJob のジョブを Sidekiq 自身のジョブ（Sidekiq::ActiveJob::Wrapper）に包んで投入します。このアダプターは Sidekiq の gem にあります。Rails 本体にも sidekiq のアダプターがありますが、8.1.4.1 では「Rails 8.2 で削除するので、Sidekiq 7.3.3 以上の gem のアダプターを使う」という非推奨の警告を出します。Sidekiq の gem を読み込むと、gem 側のアダプターが Rails のものを置き換えます。

次の引用で、Wrapper が実行のときに何を呼ぶかと、アダプターが投入のときに何を呼ぶかを確かめます。

sidekiq: lib/active_job/queue_adapters/sidekiq_adapter.rb（7〜18行目、63〜71行目から抜粋）

include Sidekiq::Job：このモジュールを include したクラスは Sidekiq のジョブになります（「ActiveJob 経由と Sidekiq の直接利用」の節）。Sidekiq から見ると、ActiveJob のジョブはどれも Wrapper という1つのクラスのジョブです。

perform(job_data)：Sidekiq がジョブを実行するときに呼ぶメソッドです。job_data は前の節の serialize の Hash で、jid は Sidekiq がジョブに付けた ID です。::ActiveJob::Base の先頭の :: は、Sidekiq::ActiveJob ではなく Rails の ActiveJob を指すための書き方です。execute は、Hash からジョブのオブジェクトを作り直して perform を呼びます。

enqueue(job)：perform_later が最後に呼ぶメソッドです。job は ActiveJob のジョブのオブジェクトです。Wrapper.set(options) で元のクラス（wrapped）とキューの名前（queue）を指定し、perform_async に serialize の Hash を渡します。perform_async は Sidekiq の投入のメソッドで、引数を JSON にして Redis に入れ、jid を返します。options[:profile] の行は、この流れには関係しません。

投入した直後に Redis を見ると、キーは2つで、リストの queue:default に次の JSON が入っていました。

queues は、Sidekiq がキューの名前を集めて入れておくキーです。JSON の class は Wrapper で、元のジョブのクラス名は wrapped に入っています。retry が true なのは、Sidekiq の再試行（次の節）が有効であることを示します。created_at と enqueued_at はミリ秒単位の UNIX 時刻で、1794391677710 は 2026年11月11日 10時7分57秒（UTC）です。

ActiveJob の Hash は args の1つ目の要素にそのまま入っています。jid は Sidekiq のジョブの ID で、ActiveJob 側では provider_job_id になります。set(wait: 1.hour) で投入すると、リストではなく ZSET の schedule に、実行時刻（UNIX 時刻）をスコアとして入りました。

Sidekiq のプロセスは、既定で5つのスレッド（Processor）を持ち、それぞれが Redis の BRPOP でキューから1件ずつ取り出します。BRPOP は、リストが空なら要素が入るまで待つ命令なので、ジョブが入るとすぐに取り出されます。取り出したジョブの実行は、例外のバックトレース（例外が起きるまでに呼ばれたメソッドとファイル名・行番号の一覧）で確かめられます（下から上へ呼ばれる順。一部を抜粋）。

FlakyJob は次の節で使う、例外を投げるデモのジョブです。下の行から順に読みます。一番下の processor.rb の行は、Sidekiq のスレッド（Processor）が取り出したジョブを実行している所です。その上の sidekiq_adapter.rb の14行目は、先ほど引用した Wrapper の perform の中の ::ActiveJob::Base.execute の行です。execution.rb の27行目から reloader.rb までの4行は、execute がジョブを Executor の中で実行している部分です。上の2行で ActiveJob の perform_now が FlakyJob の perform を呼び、flaky_job.rb の5行目で例外が起きました。業務でジョブの例外のバックトレースを読むときも、sidekiq と activejob の行より上にある app/jobs の行が、アプリケーションのコードで例外が起きた場所です。

ActiveJob::Base.execute は、ジョブを Reloader（Executor）の中で実行します。第14章「Executor の役割」で見たとおり、Executor はリクエストと同じように、クエリキャッシュ（同じ SQL の結果をその間だけ覚えておく機能）の有効化や接続の返却をジョブの前後で行います。Sidekiq の5つのスレッドは同時に ActiveRecord を使うので、Sidekiq のプロセスの database.yml の max_connections は、スレッドの数以上にします（第25章「接続プール」）。

待ち時間を指定したジョブは、スケジュールのポーラーが schedule の ZSET から時刻の来たものを探してキューに戻します。ポーラーの間隔は、既定では平均5秒（プロセスの数に応じて調整）です。デモでは、2秒後に実行するはずのジョブが、実際には約8秒後に実行されました。数秒の単位で正確な時刻に実行したい処理には向きません。

## 再試行と Dead（retry）

例外が起きたジョブを、時間をおいてもう一度実行することを再試行と呼びます。外部のサービスが一時的に応答しなかっただけなら、数秒後にやり直せば成功することがあります。 一方で、記事が削除されたために起きた例外は、何度やり直しても成功しません。再試行を使い切っても成功しなかったジョブは、原因を調べられるように Dead という置き場所に残します。

この節の待ち時間には揺らぎ（jitter）が足されます。揺らぎは毎回変わる乱数の秒数で、同時に失敗したジョブでも、再実行の時刻がジョブごとにずれます。retry_on と discard_on は、ジョブのクラスの中に書いて、例外の種類ごとに再試行するか捨てるかを決めるメソッドです（このような書き方は第8章「クラスマクロとクラスのインスタンス変数」）。

ジョブが例外を投げると、Sidekiq はジョブを ZSET の retry に入れ、時刻が来たらキューに戻します。待ち時間は (再試行の回数の4乗 + 15) 秒に揺らぎを足したもので、既定の25回を使い切るまでに約3週間かかります。使い切ったジョブは dead に入り、6か月後か件数が10,000件を超えたときに消えます。

sidekiq: lib/sidekiq/job_retry.rb（202〜207行目、238行目）

ActiveJob にも retry_on があり、既定では3秒ずつ待って、最初の実行を含めて5回まで実行します（attempts は最初の実行を含む回数）。retry_on の再試行は、ActiveJob がジョブを新しく投入し直す（Sidekiq から見れば別のジョブになる）方式です。回数を使い切ると例外を投げ直すので、その後は Sidekiq の再試行が始まります。デモで、retry_on RuntimeError, wait: 2.seconds, attempts: 3 のジョブと、sidekiq_options retry: 1 のジョブを実行しました（ログを抜粋）。

RetryOnJob は ActiveJob の再試行で3回実行された後、Sidekiq の retry に入りました。ActiveJob の再試行は Hash の executions に回数を持ち、Sidekiq の再試行は retry_count に回数を持ちます。retry_on の回数を使い切った後も Sidekiq の再試行（既定 25 回、約3週間）が続くので、両方を使うと、実行の回数と期間がその分だけ増えます。どちらで回数を管理するかを決めておきます（図 28-4）。FlakyJob は、最初の失敗から約22秒後に再試行され、もう一度失敗して dead に入りました。

図 28-4 再試行の状態遷移activejob 8.1.4.1 の exceptions.rb と sidekiq 8.1.7 の job_retry.rb を読み、デモのログで確かめてまとめた模式図。

## ActiveJob 経由と Sidekiq の直接利用（direct）

include Sidekiq::Job を書いたクラスは、ActiveJob を通らずに Sidekiq のジョブになります。Redis に入る JSON は ActiveJob の Hash を含まない分だけ小さくなりますが、引数は JSON の型に限られます。Sidekiq 8 の既定では、それ以外の型を渡すと投入の時点で例外になります。

項目 | ActiveJob 経由 | Sidekiq::Job を直接 |

引数 | ActiveRecord（GlobalID）、Symbol、Time などを変換して保存 | JSON の型だけ（id を渡して perform の中で find する） |

再試行 | retry_on・discard_on と、Sidekiq の retry の二重 | sidekiq_options の retry・sidekiq_retry_in |

投入の時刻 | enqueue_after_transaction_commit を使える | そのまま即座に投入（自分で after_commit に書く） |

テスト | have_enqueued_job などの Active Job のマッチャー（第31章「ジョブとメールのテスト」） | Sidekiq::Testing（fake・inline） |

バックエンドの変更 | アダプターの設定だけで Solid Queue などに移せる | ジョブのクラスを書き直す |

Sidekiq の gem の説明によると、ActiveJob のクラスにも sidekiq_options retry: 3 のように Sidekiq の設定を書けます。デモの FlakyJob はこの書き方で retry を1にしました。

## トランザクションと投入の時刻（transaction）

トランザクションは複数の SQL をまとめて、全部を確定する（COMMIT）か全部を取り消す（ROLLBACK）かのどちらかにする仕組みです（第20章「Transaction：まとめて確定し、まとめて取り消す」）。 このデモの MySQL の設定では、COMMIT する前の変更は、その変更を行った接続から読めます。Sidekiq が別の接続で記事を探しても、まだ見つかりません。

また、Redis へのジョブの投入はデータベースのトランザクションとは別の処理なので、後で ROLLBACK しても、投入したジョブは取り消されません。記事が存在しないまま、ジョブだけが残ることになります。

デモでは1つのトランザクションで記事を2件作り、それぞれの記事を読むジョブを perform_later で登録しました。片方だけに「COMMIT の後で投入する」設定を付けています。 Rails 側で2秒待ってから記事を確定すると、Sidekiq 側では次の結果になりました。

ArticleNoteJob は記事 10004 を見つけられず、引数を復元する段階で失敗しました。その時点では記事を作った側だけが変更を読めます（第20章「Isolation Level：ほかのトランザクションの変更の見え方」）。AfterCommitNoteJob は記事 10005 を読めています。2つの違いは、確定を待つ self.enqueue_after_transaction_commit = true を後者に指定したことです。

次の図は、上のログの時刻を横軸に並べたものです。上の段が Rails のプロセス、下の段が Sidekiq のプロセスで、破線の枠が COMMIT までの期間です。ArticleNoteJob は枠の中で実行され、AfterCommitNoteJob は COMMIT の後に実行されています。

COMMIT の前と後に実行されたジョブ上のログの時刻をもとにした図。縦の矢印は、Redis への投入から Sidekiq が取り出すまでをまとめて描いている。BEGIN の時刻はログに無いので、枠の左端は時刻を表さない。

activejob/lib/active_job/enqueue_after_transaction_commit.rb（25〜47行目から抜粋）

コードの2つの super は、どちらもキューへの投入処理を呼びます。Rails 8.1 の既定値 false では、末尾の else からその場で呼びます。true では super が after_all_transactions_commit のブロックの中にあります。トランザクションが開いていれば確定後に実行され、取り消されれば実行されません。開いているトランザクションがなければ、その場で実行されます。

設定はジョブのクラスごとに決められます。記事を新規作成したときだけ実行したい処理なら、記事の after_create_commit からジョブを登録する方法もあります（第24章「after_save と after_commit」）。

Rails 7.2 との違い

Rails 7.2 では、enqueue_after_transaction_commit は :never・:always・:default の3値で、load_defaults 7.2 にすると :default になります。:default はアダプターの enqueue_after_transaction_commit? に従い、Sidekiq のアダプターは true を返すので、7.2 では COMMIT の後に投入されていました。8.1 ではアプリケーション全体の設定と3値が削除され、アダプターの値も見なくなりました（activejob の 8.1.0 の CHANGELOG）。7.2 から 8.1 に上げると、明示していないジョブはトランザクションの中で即座に投入されるようになるので、ApplicationJob に self.enqueue_after_transaction_commit = true を書くかどうかを決めます。

## 再試行や停止に備える冪等性（idempotency）

同じ操作を何回行っても、1回行ったときと結果が同じになる性質を冪等（べきとう）と呼びます。 たとえば、記事の status を "published" にする更新は、2回実行しても結果は同じです。記事の送信回数の列に1を足す更新は、2回実行すると2増えます。メールの送信は2回実行すると2通届きます。 ジョブが2回実行されることがあるなら、後の2つのような処理には、2回目を防ぐ工夫が要ります。

この節の TERM と SIGKILL は、OS がプロセスに送る停止の合図（シグナル）です。TERM は後始末をしてから終わるよう求め、SIGKILL はその場で強制的に終わらせます（シグナルは第39章「クラスタモードの構成」）。

Sidekiq はワーカーが停止すると、途中まで処理したジョブを再実行することがあります。操作を繰り返しても1回実行したときと同じ結果になる設計は 第105章 で扱います。デモでは20秒かかるジョブの実行中に Sidekiq を停止（TERM、タイムアウト5秒）し、再び起動しました。

タイムアウトまでに終わらなかったジョブは、途中で打ち切られて Redis のキューに戻され（fetch.rb の bulk_requeue）、再起動後に最初から実行されました。デプロイのたびに起きうることです。一方、BRPOP は取り出した要素をリストから削除し、戻す処理は正常な停止のときにしか実行されません。そのため、プロセスが SIGKILL などで強制終了されると、実行中のジョブは Redis に戻らず失われます。

次の図は、実行中のジョブが停止の仕方でどうなるかを、左から右へ並べたものです。上の段はデモのログと同じ流れで、下の段は Sidekiq のタイムアウトより先に、コンテナやサービス管理側の停止猶予が切れた場合です。

停止の仕方と実行中のジョブこの節のデモのログと fetch.rb の bulk_requeue をもとにした模式図。タイムアウトまでにジョブが終わった場合は省略している。停止猶予は、コンテナやサービス管理側が強制終了するまでに待つ時間（「Sidekiq の停止・監視とキューの移行」の節）。

このため、ジョブは次のように書きます。

2回実行されても結果が同じになるようにする（冪等にする）。例：状態を確かめてから処理する、送信済みであることを同じトランザクションで記録する、一意の索引（同じ値の行を2つ入れられないようにする索引）で二重登録を防ぐ

外部の API への送信など、取り消せない処理は、ジョブを小さく分けて、送信の前後で状態を保存する

処理時間の長いジョブは、Sidekiq の停止のタイムアウト（既定 25 秒）と、デプロイの手順の待ち時間を合わせる

初回に例外が起きた位置

コミット前コミット後

初回の処理

公開イベント 42 の履歴を書き込む

例外が発生

コミット済みなので1行残る

再試行

同じイベント 42 の処理を最初から行う

実行するたびに履歴を追加2 行

イベント ID ごとに1行にする1 行

初回に保存された件数は1行です。毎回追加すると再試行で2行になります。一意制約で同じ ID の重複を防ぎ、既存の行を処理済みとして扱えば1行です。

同じジョブを再試行したときに残る履歴記事公開の履歴を DB に書く模式図。再試行は最初から実行され、初回と同じイベント ID を使います。

同じ処理が2回実行されても結果を変えない書き方は、第81章 で原則として詳しく扱います。

## Solid Queue との違い（solid-queue）

Rails 8.0 から、新規のアプリケーションの本番環境の ActiveJob のアダプターは Solid Queue になりました。Solid Queue はジョブをデータベースのテーブルに保存します。README によると、主に次の3種類のプロセスで動きます（定期実行のジョブを扱う scheduler もあります）。

ワーカー：solid_queue_ready_executions テーブルから実行可能なジョブを取り出して実行する

ディスパッチャー：solid_queue_scheduled_executions から時刻の来たジョブを ready_executions に移す

スーパーバイザー：ワーカーとディスパッチャーを起動し、各プロセスが動作中であることを定期的に記録するハートビートを監視する

複数のワーカーが同じ行を取り合わないよう、取り出しには FOR UPDATE SKIP LOCKED を使います（第25章「悲観的ロック」）。このため、MySQL 8 以上、PostgreSQL 9.5 以上で最も性能が出るとされています。ワーカーはテーブルを一定の間隔（既定 0.1 秒）で読みにいきます。

項目 | Sidekiq（OSS 版） | Solid Queue |

保存先 | Redis | データベース（Rails 8 の既定では別のデータベース） |

取り出し | BRPOP（ジョブが入ると即座） | SELECT … FOR UPDATE SKIP LOCKED を一定間隔で |

自動の再試行 | あり（25回、retry・dead） | 無い。retry_on で指定し、失敗したジョブは solid_queue_failed_executions に残る |

実行中にプロセスが落ちたジョブ | 正常な停止なら Redis に戻す。強制終了では失われる（停止時の実測） | ハートビートが途絶えたプロセスのジョブを失敗として記録する |

Solid Queue をアプリケーションと同じデータベースに置くと、ジョブの投入がアプリケーションのトランザクションに含まれます。ただし、ガイドは、後でデータベースを分けたときにこの性質が消えることを理由に、enqueue_after_transaction_commit を使うよう勧めています。

## キューの分割・優先度・同時実行（queue-planning）

購入確認メールと夜間集計を同じキューで処理すると、長い集計ジョブが順番を占める場合があります。queue_as :mailers のように用途で分け、配備時にどのワーカーがどのキューを処理するかを設定します。MyJob.set(wait: 10.minutes).perform_later(...) や wait_until: は最初に実行可能になる時刻を指定します。混雑時の実行開始は、その時刻より後になります。優先度を設定する API と、実際の順序を決めるバックエンドの設定を合わせて確認します。

Sidekiq のキューを選ぶには、利用する環境の config.active_job.queue_adapter = :sidekiq と、投入側の Web・コンソールと実行側の Sidekiq が同じキュー用 Redis を使うことを確かめます。Sidekiq.configure_client と Sidekiq.configure_server に対応する接続設定を渡します。キャッシュ用 Redis と共用するなら、これらのデータの寿命と破棄方針が違うことも確認します（Redis の容量と削除方針）。

Sidekiq の config/sidekiq.yml では、並行に動くスレッド数（:concurrency）と処理するキューを設定できます。起動は bundle exec sidekiq -C config/sidekiq.yml です。キューの並び順を指定するモードでは先頭に仕事があり続けると後続を待たせ、重みを指定するモードでは選ばれる傾向を変えます。急ぐキューに別プロセスを割り当てれば、他のキューの負荷から分けられます。設定したスレッドが同時に DB や接続先を使うことを考え、Puma 用と合わせて接続数を見積もります（プロセスごとの接続数）。

Solid Queue は bin/jobs で起動できます。config/queue.yml のワーカーが取得するキューとプロセス・スレッド数、ディスパッチャーが予定時刻に達した仕事を配送する構成を見ます。queue_with_priority やジョブの limits_concurrency を使う場合は、ワーカーが処理するキューの順序と、同時実行を制限する単位も確かめます。DB バックエンドへ負荷が集まる構成では、アプリ用とキュー用の接続や DB の負荷を観測します。

## 定期実行と、実行予定の監視（recurring-jobs）

一回だけ未来に実行する予約と、毎日などの周期で新しい仕事を作る定期実行があります。Solid Queue では config/recurring.yml に環境、ジョブ、スケジュールを書けます。たとえば次は毎日午前2時に集計を投入する設定です。スケジューラーが動くプロセス、実行時刻のタイムゾーン、休日の扱いを配備先で確認します。

config/recurring.yml

バックエンドを切り替えるときは、同じ時刻に旧・新の両方から出さないよう定期投入の責任を移します。 Solid Queue は同じタスクと時刻の組の投入を DB の一意索引で制御します。投入と、実行される処理の冪等性は別の保証です。command: で定期作業を指定することもできますが、テストや再実行が必要なら独立したジョブクラスにできます。Rails の Mission Control – Jobs のような管理画面を使う場合も、投入予定時刻と実際の開始・終了を区別して、止まった場合を見つけられるようにします。集計などの手順は、同じ日付でやり直せる形にしておけます。

## Sidekiq の停止・監視とキューの移行（job-operations）

ジョブワーカーを更新するときは、まず Sidekiq のプロセスに TSTP を送り、新しい仕事の取り出しを止めます。後で TERM で停止を要求し、処理中のジョブに終了の猶予を与えます。終了期限までに終わらない仕事は再実行されることがあるので、ジョブの更新を冪等にします。コンテナやサービス管理側の停止猶予を、Sidekiq の終了設定より先に使い切らないように揃えます。Web の Puma と、ジョブのワーカーの停止は別々に管理します（Ruby とプロセスの更新）。

Sidekiq Web は処理件数、キューの長さ、予定・再試行・失敗の集合を確認できる管理画面です。管理者用に認証・認可を付けます。件数と併せて、最も古いジョブがどれだけ待っているか、再試行が増えた時刻、特定の依存先のエラーがないかを見ます。失敗が解消してから再投入し、必要なら sidekiq_retries_exhausted や死んだジョブを扱うフックで通知できます。 death_handlers は全ジョブに共通の通知などに使えます。通知経路の故障も想定し、実行しなくなったジョブを監視します。

Sidekiq の再試行設定では、retry: false は失敗後に再試行せず、失敗を Dead にも積みません。retry: 0 なら再試行なしで Dead に移し、dead: false は再試行し尽くした仕事を Dead に保管しない指定です。失敗を後から直す必要がある処理では、どの設定で調査できる情報が残るかを確認します。強制終了やメモリー不足で停止すると、通常の取得方式では取り出した仕事がキューへ戻らない場合があります。クラス変数など複数スレッドで共有する状態に、ジョブごとの入力を置かないようにします。

古いコードでは Sidekiq::Worker という名称にも出会います。採用時は gem・契約ごとの機能を確認します。たとえば定期投入に sidekiq-cron、重複投入の抑止に sidekiq-unique-jobs があり、Sidekiq Pro の信頼性機能・Batches や Enterprise の一意ジョブ・頻度制限も選択肢です。キューで重複を制限する機能があっても、外部決済やメールなど実行先に重複が起きた場合の業務上の扱いを決めます。

Sidekiq と Solid Queue の間で Active Job のアダプターを替えても、保存済みのキューや予定済みのジョブは元のストアにあります。新版で新しいアダプターのワーカーと DB を用意し、新規投入先を切り替えて、旧ワーカーで残りを処理する順を検討します。予定・再試行・失敗ジョブをどう扱うかも決めます。直接 perform_async する箇所や Sidekiq 固有のオプション、定期投入を走らせる場所は別途見直します。切り戻すときも両方のキューに残る仕事を確認します。

Sidekiq の管理画面では、実行待ちの長さに加えて最古のジョブの待ち時間、Scheduled、Retry、Dead の増減を見ます。Ruby からも require "sidekiq/api" の後に Sidekiq::RetrySet.new.size などで調べられます。基本の取り出し方式と、有償版の super_fetch が用いる回復機構では、ワーカー異常終了後にジョブを回収できる条件が異なります。使っている版と設定に合わせて停止時の試験を行います。

## まとめ（summary）

perform_now はその場で実行し、perform_later はキューに入れてすぐに戻ります。時間のかかる処理を perform_later にすると、応答を待たせずに済みます。

キューは入れた順に取り出す置き場所で、ワーカーが取り出して実行します。キューを Redis に置くと、どのプロセスからも入れられ、入れたプロセスが終わっても残ります。

ジョブは ApplicationJob を継承したクラスに perform を書きます。実行する Sidekiq のプロセスが動いていなければ、ジョブはキューに残ります。

ActiveJob は引数を JSON に変換し、ActiveRecord のオブジェクトは GlobalID で保存します。実行時にレコードを読み直すので、削除されていれば DeserializationError になります。

Sidekiq のアダプターは ActiveJob の Hash を Wrapper のジョブに包み、Redis のリストに入れます。Sidekiq のスレッドが BRPOP で取り出し、Executor の中で perform を呼びます。

待ち時間付きのジョブと再試行は ZSET に入り、ポーラーが平均5秒ごとにキューへ戻します。

Sidekiq の再試行は25回（約3週間）で、使い切ると dead に入ります。retry_on と併用すると、retry_on の回数を使い切った後に Sidekiq の再試行が続きます。

トランザクションの中で投入したジョブは COMMIT 前に実行されることがあります。8.1 では enqueue_after_transaction_commit をジョブのクラスで指定します。

停止や再試行で同じジョブが再実行されるので、ジョブは冪等に書きます。

Solid Queue はデータベースと SKIP LOCKED を使い、自動の再試行はありません。

各ワーカーが読むキューとその順序を設定し、定期実行は投入予定と実際の開始・終了を確かめます。
