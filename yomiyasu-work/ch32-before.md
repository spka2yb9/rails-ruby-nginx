# Capistrano でのアプリケーションの配備

サーバー上に新しいコードを置いても、動いている Puma は以前のコードで応答を続けます。Capistrano の配備ログを読み、ファイルの準備、参照先の切り替え、プロセスの再起動を順に確かめます。

- 配備先に毎回作るファイルと、リリースをまたいで使い続けるファイルを区別できる

- 配備ログから、どのサーバーで何が終わり、どの段階で失敗したかを見つけられる

- 前のコードへ切り戻すとき、稼働中のプロセスと DB に何が残るかを確認できる

## 配備で行う作業と Capistrano の役割（capistrano-deploy）

書いたコードを本番のサーバーに置き、動いているアプリケーションを新しいコードに切り替える作業を配備（デプロイ）と呼びます。この章では、ALB の後ろの仮想マシン（VM）で Nginx と Puma が動く構成（ロードバランサー配下の構成）に、記事アプリの新しいコードを Capistrano で配る手順を扱います。

手作業で配備するとき

記事一覧の表示を直したコードが Git に入ったとします。次は、利用者の要求を受けているサーバーにその変更を反映します。下の例では、手元の端末から ssh で配備先に接続します。2行目以降はそのサーバー上で実行するコマンドです。

この例では記事アプリを /srv/articles に置き、Linux でサービスの起動・停止を管理する systemd に Puma を登録しています。最後の systemctl restart で、新しいコードを読む Puma に入れ替わります。

手作業での配備の例（1台分）

この手順には次の問題があります。

git pull は、Puma が読み込んでいるディレクトリのファイルをその場で書き換えます。途中で bundle install が失敗すると、新しいコードと古い gem が混ざったディレクトリが残ります。

前のコードに戻すには、どのコミットだったかを調べて git checkout し、gem とアセットを作り直します。

台数分同じ操作を繰り返し、マイグレーションは1台だけ、Puma は1台ずつといった順序も担当者が覚えておくことになります。

いつ誰がどのコミットを配備したかが、サーバーに残りません。

Capistrano が行うこと

Capistrano は手元の PC や CI から SSH で各サーバーに接続し、決まったコマンドを決まった順に実行する Ruby のツールです。この章では2026年11月時点の最新版の Capistrano 3.20.1 を使います。手作業との違いは次の3点です。

配備のたびに releases/ の下にディレクトリを作り、そこにコードを展開します。このディレクトリをリリース（release）と呼びます。稼働中のディレクトリは書き換えず、準備が済んでから current というシンボリックリンクのリンク先を新しいリリースに替えます。

準備・公開・後片付けの段階を決まった順に進め、各段階の前後にプラグインや自作のタスクを加えられます。gem の導入、アセットの作成、マイグレーション、Puma の再起動は、プラグインのタスクとして加えます。

配備したコミットを revisions.log と各リリースの REVISION ファイルに記録し、deploy:rollback で current を前のリリースに戻せます。

Capistrano が行わないこと

Capistrano は用意済みのサーバーにアプリケーションを配る道具です。OS のパッケージ、Ruby 本体、Nginx の設定、systemd のユニットファイル、MySQL のクライアントライブラリ、deploy ユーザーと SSH の鍵は、Capistrano を動かす前に別の手段で用意します。 構築の手順を Ansible などの構成管理ツールや手順書に残しておけば、新しいサーバーにも同じ構成を作れます。Ruby のバージョンを上げるときも、新しい Ruby を各サーバーに入れる作業は Capistrano の外で行います（Ruby と gem をそろえる）。

作業 | 担当 |

OS・Ruby・Nginx・systemd のユニット・DB クライアントの導入 | 構成管理ツールや手順書（Capistrano の外） |

コードの取得と展開、共有ファイルへのリンク、current の切り替え、古いリリースの削除 | Capistrano 本体 |

gem の導入、アセットの作成、マイグレーション | capistrano-bundler・capistrano-rails |

Puma・Sidekiq の再起動 | capistrano3-puma・capistrano-sidekiq、または自作のタスク |

新しいリリースが正しく応答するかの確認 | 自作のタスク（本体とこれらのプラグインには無い） |

capistrano3-puma の puma:install のように systemd のユニットファイルを書き出すタスクもありますが、サーバーごとに一度だけ実行する準備の作業で、毎回の配備には含まれません。

## サーバー上のディレクトリ構成（release-layout）

配備先で /srv/articles/current を開くと、今回使う版のファイルが見えます。この current は別のディレクトリを指す名前（シンボリックリンク）です。配備では新しい版を別の場所に用意して、最後にこの名前が指す先を替えます。設定の deploy_to は、これらをまとめて置く場所で、この例では /srv/articles です。

この章の実行例は Docker の3台のコンテナで確かめたものです。cap を実行する ctl と、SSH で接続する配備先の app1・app2 を用意し、配備先に Ruby 4.0.9 と rbenv を入れて、Rails 8.1.4.1 の記事アプリ（DB は SQLite の最小構成）を配りました。設定ファイルは次の節で示します。下は配備を4回行った後の app1 です。

app1 の /srv/articles（ls -l の抜粋）

releases/ には配備ごとに1つリリースを作ります。名前は配備を始めた時刻（UTC）の年月日時分秒を並べた14桁です。keep_releases を3にしているので、4回のうち最も古い1つは削除されています。

ls -l の current -> …/20261120093914 は、current を通ってファイルを開くと、末尾が 093914 のリリースの中を読むという意味です。Nginx の root や Puma の作業ディレクトリには、current の下のパスを指定します。

repo/ は Git リポジトリのミラー（作業ツリーの無い bare リポジトリ）です。配備のたびに clone し直さずにここを更新し、git archive でリリースに展開します。

shared/ にはリリースをまたいで使うファイルとディレクトリを置き、各リリースからシンボリックリンクで参照します。

revisions.log は配備と切り戻しの履歴です。

図 45-1 配備先のディレクトリとリンク実行例の app1 で、さらに配備を重ねた後の状態をもとにした模式図。破線の矢印はシンボリックリンクや設定による参照を表す。

図45-1はリリースごとに作られるものと、配備しても残るものを分けて示すために置きました。左の current から出る破線が、稼働中のリリースへのリンクです。中央の releases/ は配備のたびに増え、右の shared/ は残ります。 新しいリリースの config/master.key や log は shared/ へのリンクで、gem は shared/bundle に入ります。

どのコミットを配備したかは、revisions.log と各リリースの REVISION に残ります。git archive で展開したリリースには .git が無いので、リリースの中では git log を使えません。REVISION_TIME にはコミットの時刻が UNIX 時間（1970年からの秒数）で入ります。

配備の記録（app1、4回目の配備の後）

1行目の末尾が空なのは、1回目の配備で cap を実行したシェルに環境変数 USER が無かったためです。by の後には cap を実行した利用者の名前（既定では USER の値）が入ります。

## 導入と設定ファイル（capistrano-config）

Gemfile に加える

Capistrano とプラグインはアプリケーションの Gemfile に加えます。

Gemfile（追加する部分）

Capistrano は開発者の PC や CI で動かす道具で、本番の Rails プロセスは使いません。development グループに入れておけば、development と test を除いて実行する配備先の bundle install では入りません。require: false は開発環境で Rails を起動したときに Bundler.require でこれらの gem を読み込まないための指定です。cap コマンドは設定を Capfile から読み込みます。

cap install が作るファイル

bundle exec cap install の出力（ctl で実行）

config/deploy/staging.rb と production.rb はステージ（stage）のファイルです。ステージは本番やステージングのような配備先ごとの設定で、cap production deploy の production がその名前です。 cap は共通の config/deploy.rb を読んだ後に config/deploy/production.rb を読みます。作るステージは cap install STAGES=staging,production のように選べます。

Capfile

Capfile（実行例で使ったもの）

capistrano/scm/git はリポジトリの取得に Git を使うプラグインで、install_plugin でフックを登録します。assets と migrations は require "capistrano/rails" の1行でまとめて読み込むこともでき、この1行は capistrano/bundler も読み込みます。 最後の行が lib/capistrano/tasks の自作のタスクを読み込みます。

config/deploy.rb

config/deploy.rb（実行例で使ったもの）

lock には、この設定が想定する Capistrano のバージョンを書きます。合わないバージョンで実行すると止まります。set は変数に値を入れ、append は配列の変数に値を足します。 capistrano-rails が linked_dirs に public/assets を足すように、プラグインも同じ変数を使うので、配列は set で上書きせずに append で足します。

既定値にも注意します。deploy_to を書かないと /var/www/アプリケーション名、branch を書かないと master になるので、main で開発しているリポジトリでは branch を必ず設定します。keep_releases の既定値は5です。ほかの値は該当する節で説明します。

config/deploy/production.rb

config/deploy/production.rb（実行例で使ったもの）

ステージのファイルには、そのステージのサーバーと、ステージだけで変える値を書きます。config/deploy.rb と同じ set も書け、ステージの値が後から読まれます。

## サーバーとロール、SSH の接続（servers-roles）

server の roles に書くロール（role）は、タスクを実行するサーバーを選ぶための名前です。Capistrano の説明書は app と db を「プレースホルダー」と呼び、意味はプラグインを使ったときに決まると書いています。主なプラグインの既定値では、次のタスクがロールで実行先を選びます。

ロール | そのロールを使うタスク（既定値） |

web | capistrano-rails のアセットの作成（assets_roles）、capistrano3-puma の Puma の操作（puma_role） |

db | capistrano-rails のマイグレーション（migration_role）。実行するのは primary の1台だけ |

worker | capistrano-sidekiq の Sidekiq の操作（sidekiq_roles） |

app | 本体と上のプラグインの既定では使わない。自作のタスクでアプリのプロセスを操作するときに使うことが多い |

アセットは web の台でしか作られないので、Nginx と Puma を同じ台に置くこの章の構成では、各台に web と app の両方を付けます。

primary と no_release

db ロールはマイグレーションを実行する台を選ぶ名前で、MySQL が動くサーバーを指すものではありません。マイグレーションはリリースのディレクトリで rake db:migrate を実行するので、コードが配られる台に付けます。 次の例では説明のためにわざと MySQL のサーバー db1 にも db を付けています。

ロールの選び方を確かめるステージの例

同じステージで、ロールを選ぶメソッドの戻り値を表示した結果

roles(:db) は db を持つすべての台を返し、primary(:db) は primary: true を付けた台を、無ければ最初に書いた台を返します。no_release: true を付けた台は release_roles から除かれます。 コードの展開、リンク、current の切り替え、古いリリースの削除といった本体のタスクは release_roles を使うので、db1 にはリリースが作られません。

一方、capistrano-rails のマイグレーションは primary(:db) の1台で実行するので、この例のままではリリースの無い db1 が実行先になります。実際の設定では db1 を書かず、app1 だけに db を付けます。

タスクの中で実行先を選ぶ

タスクの中では on roles(:app) do … end のように、ブロックを実行する台を指定します。on は渡された台のそれぞれに SSH で接続し、既定では全台で同時にブロックを実行します。 cap に --roles=web や --hosts=app2 を付けるか環境変数 ROLES を設定すると、on が受け取った台のうち条件に合う台だけで実行します。

SSH の接続と Git の鍵

配備では2種類の SSH 接続を使います。

cap を実行する PC や CI から配備先への接続です。配備先の deploy ユーザーの ~/.ssh/authorized_keys に、配備する人や CI の公開鍵を1行ずつ登録し、ファイルの権限を0600、.ssh ディレクトリを0700にします。

配備先から Git のホストへの接続です。git:check の git ls-remote や repo/ の clone と更新は配備先で実行されるので、配備先がリポジトリを読める必要があります。

2つ目の接続には2つの方法があります。forward_agent: true で SSH のエージェント転送を使うと、配備する人の鍵で配備先から Git のホストに接続できます。ただし Capistrano の説明書は、管理者を信頼できないサーバーにはエージェントを転送しないよう書いています。 もう一つは、読み取り専用のデプロイキー（deploy key）をリポジトリに登録し、その秘密鍵を各配備先に置く方法です。CI から配備するときも、この方法なら CI の鍵を配備先へ転送せずに済みます。

次の図は、配備で使う2つの接続を、接続を始める側から相手への矢印で表したものです。上の段の①は端末から配備先へ、②は配備先から Git のホストへの接続です。下の段には、②で使う鍵を用意する2つの方法を並べました。

配備で使う2種類の SSH 接続模式図。実線の矢印は、接続を始める側から相手への向きを表す。②は配備先から始まる接続なので、太い青の矢印にした。破線は、配備先の deploy ユーザーの ~/.ssh に置くファイルを表す。

Capistrano は SSHKit を通して Ruby の net-ssh で接続し、~/.ssh/config の設定も読み込みます。cap install が作る config/deploy.rb には、初めて接続する前にホスト鍵を手で確かめるための verify_host_key の設定例がコメントで入っています。 なお、Git のプラグインが配備先に置く git:wrapper のスクリプトは StrictHostKeyChecking=no を付けて ssh を呼ぶので、配備先から Git のホストへの接続ではホスト鍵を確かめません。

## 配備の流れとフック（deploy-flow）

cap production deploy を実行すると、Capistrano は deploy タスクを実行します。このタスクは8つのタスクを決まった順に呼ぶだけです。

lib/capistrano/tasks/framework.rake（Capistrano 3.20.1、抜粋）

framework.rake の8つのタスクは、どれも中身が空です。Capistrano のタスクは Rake のタスクなので、同じ名前のタスクを別のファイルでもう一度定義すると、後から定義した処理が続けて実行されます。deploy.rake はこの仕組みで、5つの段階に実際の処理を加えています。

lib/capistrano/tasks/deploy.rake（Capistrano 3.20.1、抜粋）

started・updated・published には本体の処理がありません。説明書はこれらを、自作のタスクを流れに加えるためのタスクと説明しています。

フックの登録

あるタスクの前後に別のタスクを実行させることをフック（hook）と呼びます。before "deploy:updated", "bundler:install" と書くと、deploy:updated の前に bundler:install が実行されます。after は元のタスクの処理が終わった後に実行させます。 Git のプラグインは新しいリリースのパスを決める deploy:new_release_path の後にコードの展開を加えています。

lib/capistrano/scm/git.rb（Capistrano 3.20.1、抜粋）

プラグインも同じ方法でタスクを加えます。capistrano-bundler と capistrano-rails は次のように登録しています。

capistrano-bundler 2.2.0 の hooks.cap と、capistrano-rails 1.7.0 の assets.rake・migrations.rake（抜粋）

capistrano-rbenv と capistrano-bundler は、ステージのタスク（production）の後に、コマンドの前置きを準備するタスクを加えます。capistrano3-puma は deploy:published の後に Puma の再起動を加え、capistrano-sidekiq は複数の段階に Sidekiq の操作を加えます。

図 45-2 配備の段階と、プラグインが加えるタスクCapistrano 3.20.1 と、capistrano-rbenv 2.2.0・capistrano-bundler 2.2.0・capistrano-rails 1.7.0・capistrano3-puma 8.1.0・capistrano-sidekiq 3.2.0 のソースをもとにまとめた図。

図45-2は本体の処理とプラグインの処理がどの段階で実行されるかを1枚で見るために置きました。左の列を上から読むと時間の順になり、中央の列が本体、右の列がプラグインの処理です。before: はその段階の前、after: は後に実行されます。 色を付けた publishing で current が新しいリリースを指し、それより上の処理は稼働中のリリースに手を加えずに新しいリリースを準備します。

current の切り替え

lib/capistrano/tasks/deploy.rake の deploy:symlink:release（Capistrano 3.20.1）

新しいリリースへのリンクを releases/current にいったん作り、それを /srv/articles に mv します。同じファイルシステムの中の mv はファイル名を付け替える操作（rename）なので、current が無い瞬間を作らずにリンク先が替わります。

実際の配備のログ

次はマイグレーションを1つ加えたコミットを配備したときの出力の抜粋です。段階ごとに経過時間とタスク名が出て、その下に配備先で実行したコマンドが番号付きで並びます。チェックマーク（✔）の行はコマンドを実行した台とかかった時間です（一部の ✔ の行を省きました）。

USER=dev bundle exec cap production deploy の出力（抜粋）

bundler:install は先に bundle check を実行し、必要な gem がそろっていれば bundle install を省きます。

アセットは web を持つ app1 と app2 の両方で作られ、マイグレーションは primary(:db) の app1 だけで実行されています。

conditionally_migrate を有効にすると、新しいリリースと current の db ディレクトリを diff -qr で比べ、違いがあるときだけ db:migrate を実行します。比べる範囲は db/migrate だけでなく、db ディレクトリ全体です。 マイグレーションを含まない前の配備では Skip `deploy:migrate` (nothing changed in db) と表示されて省かれました。

puma:phased_restart はこの実行例のために作った自作のタスクです（独自タスクの書き方）。

## linked_files・linked_dirs と shared の中身（shared-files）

リリースは配備のたびに新しく作られるので、そこに置いたファイルは次のリリースから見えません。リポジトリに入れないファイルや、リリースをまたいで残したいディレクトリは shared/ に置き、各リリースからリンクします。 リリースのディレクトリからの相対パスで、ファイルは linked_files、ディレクトリは linked_dirs に書きます。

パス | shared に置く理由 |

config/master.key（環境別なら config/credentials/production.key） | credentials を復号する鍵で、リポジトリに入れない |

log | ファイルに書くログを、リリースを替えても続けて残す |

storage | Active Storage のローカルのディスクの保存先。SQLite を使う場合はその DB ファイル |

tmp/pids・tmp/sockets・tmp/cache | PID ファイル、Puma の状態ファイルと制御用ソケット、キャッシュをリリースの間で引き継ぐ |

public/system | アップロードしたファイルを public/ の下に保存するアプリケーションの保存先 |

public/assets | capistrano-rails が自動で加える。切り替えの前に描画したページが参照する古いアセットも残す |

gem の置き場所 shared/bundle は linked_dirs ではなく、Bundler の設定 BUNDLE_PATH で指定します（Ruby と gem をそろえる）。

新しいリリースの中のリンク（app1、ls -l の抜粋）

リンクは updating の段階の deploy:symlink:shared が作ります。linked_dirs や linked_files に書いたパスがリポジトリにも入っていると、リリースの中のそのディレクトリやファイルは削除されてリンクに置き換わります。

deploy:check で確かめること

deploy:check は starting の段階で毎回実行され、単独でも実行できます。git ls-remote でリポジトリに接続できるかを確かめ、shared/・releases/・linked_dirs のディレクトリを作り、linked_files のファイルが shared/ にあるかを確かめます。 初めての配備の前に実行すると、置き忘れたファイルが分かります。

bundle exec cap production deploy:check の出力（master.key を置く前、抜粋）

deploy:check はディレクトリを作りますが、master.key のような秘密の値を含むファイルは作りません。各台の shared/config/master.key に権限0600で置く作業は、構成管理ツールや手作業で行います。実行例では scp で置いてから、もう一度 deploy:check を実行しました。

環境変数 RAILS_MASTER_KEY があれば、Rails は鍵のファイルよりその値を優先します。bin/rails credentials:edit --environment production で作る環境別の credentials では、鍵が config/credentials/production.key になるので、linked_files にもそのパスを書きます（secret_key_base と credentials）。

shared は台ごとにある

shared/ は台ごとにあり、ほかの台とは共有されません。実行例の1回目の配備では、トップページで記事の件数を数えていたため、app2 だけが 500 を返し、ログに SELECT COUNT(*) FROM "articles" の失敗が出ました。 マイグレーションは app1 だけで実行されるので、app2 の shared/storage にある SQLite の DB には表が無かったためです。全台から接続する MySQL を使う本番の構成では、この問題は起きません。

アップロードしたファイルも同じで、app1 の shared/storage に保存した画像は app2 から読めません。複数台で同じファイルを読むには、Active Storage の保存先を S3 などのオブジェクトストレージにします（ファイルのアップロードと保存先）。 1台の構成でも、アップロード先を linked_dirs に入れ忘れると、新しいリリースからはそれまでのファイルが見えません。ファイルは古いリリースの中に残りますが、keep_releases を超えるとリリースごと削除されます。

shared/public/assets には、配備のたびに新しいアセットが足されます。set :keep_assets, 2 のように設定すると、配備のたびに assets:clean で古いアセットを消します。既定値は nil で、消しません。Nginx が current/public からアセットを配る設定は、静的ファイルの配信で扱いました。

## Ruby と gem をそろえる（ruby-gems）

rbenv で Ruby を選ぶ

SSHKit は、ログインシェルでも対話型でもない SSH のセッションでコマンドを実行します。そのため ~/.bashrc で PATH に足した rbenv の設定は読み込まれず、ruby や bundle が OS の別の Ruby を指すことがあります。capistrano-rbenv は Ruby に関わるコマンドの前に rbenv exec を付け、使う Ruby を環境変数で渡します。

lib/capistrano/tasks/rbenv.rake（capistrano-rbenv 2.2.0、抜粋）

rbenv の場所は、rbenv_type が :user なら $HOME/.rbenv、:system なら /usr/local/rbenv です。前置きが付くのは rbenv_map_bins の rake gem bundle ruby rails で、capistrano3-puma と capistrano-sidekiq が puma・pumactl・sidekiq を足します。実行例のログの $HOME/.rbenv/bin/rbenv exec bundle exec rake assets:precompile は、この前置きと capistrano-bundler の bundle exec が付いた形です。

rbenv:validate は rbenv_ruby の Ruby が配備先に入っているかを確かめ、入っていないバージョンを指定すると次のように止まります。

rbenv_ruby を入っていない 4.0.10 にして deploy:check を実行した結果

rbenv_ruby の値は環境変数 RBENV_VERSION として渡り、rbenv はリリースの .ruby-version よりこちらを優先します。rbenv_ruby を書かなければ、配備先の rbenv が .ruby-version などからバージョンを決めます。README は File.read('.ruby-version').strip で値を読む例を示していますが、読むのは cap を実行した手元のファイルで、配備するコミットのファイルではありません。手元と違うブランチを配備すると、2つの値がずれることがあります。

gem の置き場所

capistrano-bundler の bundler:config は新しいリリースの .bundle/config に Bundler の設定を書きます。実行例では次の設定が入りました。

/srv/articles/current/.bundle/config

gem は shared/bundle/ruby/4.0.0 のように、Ruby の ABI のバージョンごとのディレクトリに入り、リリースが替わっても同じディレクトリを使います。実行例の1回目の配備では bundle install --jobs 4 --quiet に app1 で約72秒、app2 で約73秒かかりました。

Ruby 4.0 に付属する Bundler 4.0.20 では、bundle_version を既定の2のままにすると bundle config --local deployment true の形で設定し、サブコマンドの無い bundle config は非推奨だという警告が出ました。set :bundle_version, 4 にすると bundle config set --local … の形になり、警告は出なくなりました。

Ruby を上げる配備の手順

Ruby のバージョンを上げるときは、Capistrano の外の作業と配備を次の順で進めます。Puma 側の切り替え方はRuby 更新時の Puma とトラフィックの切り替えで扱ったので、ここでは Capistrano のタスクとのつなぎ方を見ます。

新しい Ruby を構成管理ツールなどで全台に入れます。切り戻せるように古い Ruby は残します。入れ忘れた台があれば、配備の最初の rbenv:validate で止まります。

.ruby-version、Gemfile の ruby の指定、Gemfile.lock を新しい Ruby に合わせてコミットし、rbenv_ruby も同じ値にします。

配備すると、bundler:install が新しい ABI のディレクトリ（3.4 から 4.0 なら shared/bundle/ruby/4.0.0）にすべての gem を入れます。初回の配備と同じくらい時間がかかり、配備先の CPU も使います。アセットの作成とマイグレーションも新しい Ruby で実行されます。

Puma はマスターから起動し直します。phased restart で作られるワーカーは古い Ruby のマスターから fork されるので、古い Ruby のままです。古い Ruby 用の gem の置き場所に新しい Gemfile.lock の gem が無ければ、ワーカーの起動にも失敗します。 capistrano3-puma を使うなら、この配備だけ puma_phased_restart を無効にして systemctl restart を使い、ALB の配下なら1台ずつ外して起動し直します（複数台での実行と ALB）。

Sidekiq は capistrano-sidekiq が停止してから起動するので、新しい Ruby で動きます。起動後はログやアプリケーションの応答で、Ruby のバージョンを確かめます。

systemd のユニットが選ぶ Ruby

capistrano3-puma のユニットのテンプレートでは、ExecStart は rbenv exec bundle exec puma の形で書き出され、rbenv_ruby の値（RBENV_VERSION）は入りません。puma_service_unit_env_vars で指定しなければ、Puma の Ruby は作業ディレクトリ current の .ruby-version で決まります。 Capistrano のタスクと Puma で同じ Ruby を使うように、rbenv_ruby と .ruby-version は同じ値にします。

## Puma と Sidekiq の再起動を配備につなぐ（restart-services）

current を新しいリリースに替えても、起動済みの Puma と Sidekiq は古いコードで動き続けます。deploy.rake には deploy:restart という空のタスクがありますが、配備の流れからは呼ばれません。再起動はプラグインか自作のタスクで、deploy:published の後に加えます。

capistrano3-puma

capistrano3-puma 8.1.0 を使う設定

capistrano3-puma の現行版は Puma を systemd のサービスとして操作します。最初に各台で cap production puma:install を一度実行し、ユニットファイルを書き出して有効にします。既定ではユーザー単位のユニットを ~/.config/systemd/user/ に置き、deploy ユーザーがログアウトしてもサービスが動き続けるように sudo loginctl enable-linger を実行します。set :puma_systemctl_user, :system にすると、/etc/systemd/system/ のユニットを sudo で操作します。ユニットの名前は articles_puma_production のように「アプリケーション名_puma_ステージ名」です。

書き出されるユニットは Type=notify で、WorkingDirectory が current、ExecReload が /bin/kill -USR1 $MAINPID です。Puma は SIGUSR1 を受けると phased restart を行います（Puma のコマンドと再起動方式）。 Puma の操作に使うロールは既定で web です。

lib/capistrano/tasks/systemd.rake（capistrano3-puma 8.1.0、抜粋）

Capistrano::Puma::Systemd は deploy:published の後に puma:smart_restart を登録します。puma_phased_restart が有効なら puma:reload で systemctl reload（phased restart）を、無効なら puma:restart で systemctl restart（停止して起動）を実行します。 既定値は無いので、何も書かなければ systemctl restart です。puma:reload は、サービスが動いていなければ restart に切り替えます。

systemctl restart は Puma を止めてから起動し直す操作です。ソケットアクティベーション（systemd が待ち受けのソケットを開いておき、起動した Puma に渡す構成）がなければ、Puma が止まった時点で待ち受けが閉じます。新しい Puma が Rails を読み込み終えて待ち受けを始めるまで、Nginx からの接続は拒否され、Nginx は利用者に 502 Bad Gateway を返します。Nginx 1.30.6 と Puma 8.0.2 のコンテナで確かめました。Rails の読み込みの代わりに起動時に4秒待つ Rack アプリを使い、Nginx 経由で 0.25 秒ごとに要求を送りながら Puma を止めて起動し直すと、止めてから新しい Puma が待ち受けを始めるまでの約4秒に送った 17 件が 502 になりました。このとき Nginx のエラーログに残ったのは connect() failed (111: Connection refused) です。

502 を避ける方法は2つあります。1つは puma_phased_restart を有効にして phased restart を使う方法です。旧ワーカーが要求を受けている間に、新しいワーカーを1つずつ起動します。ワーカー2つのクラスタ（preload_app! false）に同じ要求を送りながら SIGUSR1 を送ると、44 件すべてが 200 で、どれも 0.01 秒以内に返りました。 もう1つは systemd のソケット（puma.socket）を使う方法です。capistrano3-puma では set :puma_enable_socket_service, true にすると（既定は false）、puma:install がソケットのユニットも書き出します。待ち受けは systemd が開いたままにするので、systemctl restart の間に届いた接続はカーネルの待ち行列で待ち、新しい Puma が起動してから処理されます。systemd の代わりに Ruby のプロセスに待ち受けを持たせ、Puma に同じ方法（環境変数 LISTEN_FDS）で渡して試すと、502 は出ませんでした。起動中に届いた要求は最長 4.52 秒待ってから 200 になりました。起動にかかる時間は、Nginx が応答を待つ proxy_read_timeout（既定 60 秒）より短くしておきます。再起動の方式の違いは第39章「Puma のコマンドと再起動方式」にあります。

phased restart を使えるのは、preload_app! を無効にし、prune_bundler を設定した、ワーカーが2つ以上のクラスタの構成です。Puma 本体を更新するときや Ruby を上げるときは restart を使います。どちらの場合も、Puma が起動しただけでは、アプリケーションが正しく応答するかは分からないので、応答の確認は自作のタスクで加えます。

自作のタスクで systemctl を呼ぶ

プラグインを使わず、構成管理ツールで作った puma.service を自作のタスクで操作することもできます。次の例は app の台で1台ずつ systemctl reload を実行します。

lib/capistrano/tasks/puma.rake（systemd を使う構成の例）

Capistrano 本体の既定のタスクは sudo を使いません。sudo を使う場合は、deploy ユーザーがパスワードなしで実行できるコマンドを、sudoers で systemctl reload puma.service などに限ります。説明書もパスワードなしの sudo を安易に許可しないよう書いています。この例と前の capistrano3-puma の設定は、systemd の無いこの章の Docker の環境では動かしていません。

Sidekiq の停止と起動の順序

lib/capistrano/tasks/sidekiq.rake（capistrano-sidekiq 3.2.0、抜粋）

capistrano-sidekiq 3.2.0 も Sidekiq を systemd のサービスとして操作し、worker ロールの台で実行します。capistrano3-puma と capistrano-sidekiq を加えた設定で cap production deploy --dry-run を実行すると、次のコマンドが並びました。--dry-run は実行するコマンドを表示するだけで、配備先では実行しません。

2つのプラグインを加えた cap production deploy --dry-run の出力（抜粋）

Sidekiq は TSTP を受けると新しいジョブの取り出しをやめ、処理中のジョブは続けます。TERM を受けると起動時の -t の時間（既定は25秒）のうちに終了し、終わらなかったジョブは Redis に戻されて、後で再び実行されます（Sidekiq の停止・監視とキューの移行）。capistrano-sidekiq の順序から、次のことが分かります。

starting の直後から新しいジョブを取り出さないので、gem の導入、アセットの作成、マイグレーションの間はジョブが Redis にたまります。

sidekiq:stop から sidekiq:start までは Sidekiq のプロセスがありません。この間に積まれたジョブは、新しいコードの Sidekiq が処理します。

古いコードの Web が積んだジョブを新しいコードのワーカーが処理し、phased restart の間は新旧の Web が同時にジョブを積みます。ジョブのクラス名や引数を変えるときは、新旧どちらのコードでも処理できる形にします（列名を変えるときは複数回の変更に分ける）。

停止の期限を過ぎたジョブは再実行されるので、何度実行しても結果が変わらないように書きます（第28章「再試行や停止に備える冪等性」）。

配備が失敗すると deploy:failed の後に sidekiq:restart が実行され、その時点の current のコードで Sidekiq が起動します。

## 独自タスクの書き方（custom-tasks）

自作のタスクは lib/capistrano/tasks/*.rake に Rake の書き方で置きます。タスクの中で on に実行先を渡し、ブロックの中で SSHKit のメソッドを使ってコマンドを組み立てます。 次の例は、公開後に各台の Puma が current の REVISION と同じコミットを返すようになったかを確かめるタスクです。実行例のトップページはリリースの名前とコミットの先頭7文字を release=… revision=… の形で返すようにしてあります。

lib/capistrano/tasks/verify.rake（実行例で使ったもの）

配備の出力（このタスクの部分）

capture はコマンドの標準出力を文字列で返し、raise で例外を出すと配備はそこで止まります。desc を付けたタスクは cap -T の一覧に出ます。SSHKit の主なメソッドは次のとおりです。

メソッド | 何をするか |

execute(:cmd, 引数…) | コマンドを実行する。終了ステータスが0以外なら例外を出す |

test(…) | コマンドを実行し、成功したかを true・false で返す。例外は出さない |

capture(…) | コマンドの標準出力を返す。前後の空白は取り除く |

within(パス) { … } | ブロックの中のコマンドの前に cd パス && を付ける。ディレクトリが無ければ例外を出す |

with(rails_env: "production") { … } | 環境変数を設定してコマンドを実行する |

as(:user) { … } | sudo -u で別の利用者として実行する |

upload!・download! | ファイルを転送する |

within・with・as と rbenv や bundler の前置きが付くのは、execute などの最初の引数をシンボルで渡したときだけです。execute "bundle exec rake db:migrate" のように空白を含む1つの文字列で渡すと、SSHKit はその文字列をそのまま実行します。次は実行例の log/capistrano.log に残った記録です。

log/capistrano.log（抜粋）

1行目は後で示す puma.rake の execute :bundle の記録です。within current_path が cd に、with rails_env: が RAILS_ENV の export に、bundle が capistrano-rbenv の前置き付きのコマンドになっています。2行目は verify.rake の curl で、前置きの無いコマンドは /usr/bin/env curl になります。

次の図は、1行目のコマンドを前から順に区切って縦に並べたものです。右の列を上からつなげると1行目になります。左の列は、それぞれの部分を作ったコードや設定です。

capistrano.log の1行目と、各部分を作ったコード上の capistrano.log の1行目と、puma.rake・rbenv.rake のコードをもとにした図。灰色の箱は puma.rake に書いた部分、橙の箱は capistrano-rbenv の rbenv:map_bins が設定した部分。括弧 ( ) を省き、puma.state までのパスを … で短くした。

ほかのタスクを呼ぶ

タスクの中から別のタスクを実行するには invoke "deploy:check" と書きます。1回の cap の実行の中では同じタスクは1回しか実行されず、2回目の invoke は警告を出して実行を省きます。もう一度実行させるには invoke! を使います。before や after の1つ目に渡すタスクは、その行を読み込む時点で定義済みである必要があります。2つ目に渡すタスクは実行の時点で探され、見つからなければ例外になります。

何度実行しても同じ結果になるタスク

配備は、失敗した後に同じ内容でやり直すことがあります。途中まで処理が進んだ台でもう一度実行しても困らないように、タスクを書きます。本体のタスクも mkdir -p でディレクトリを作り、リンクがすでにあれば作り直さないようにしています。 次の例は実行例で Puma を操作するために作ったタスクです。この環境には systemd が無いので、Puma が動いていなければ起動し、動いていれば pumactl phased-restart を送ります。

lib/capistrano/tasks/puma.rake（実行例で使ったもの）

Puma の制御用ソケットがあるかを test で確かめ、結果によってコマンドを変えています。1回目の配備では Puma を起動し、2回目以降は phased restart を送りました。この Puma は config/puma.rb で directory を /srv/articles/current にし、状態ファイルと制御用ソケットを shared/tmp/pids に置いています（Puma のコマンドと再起動方式）。

## 実行時の操作と確認（operations）

よく使う cap のコマンド

cap -T は desc の付いたタスクを一覧します。実行例の設定では deploy:*・git:*・bundler:*・doctor:* と自作の puma:phased_restart が並びました。-p（--print-config-variables）を付けて配備すると、始める前に設定の変数をすべて表示します。

--dry-run で確かめられること

--dry-run を指定すると、SSHKit の遠隔実行を担当するバックエンドが Printer に変わります。Printer は接続せずにコマンドを表示し、正常に表示できた test には true、capture には空文字列を返します。その値で分岐するタスクは実際の配備と異なる経路を通ることがあります。タスクを定義した Ruby コード自体は動くため、SSHKit を経由しないファイル操作などはタスクごとに確認します。

cap production deploy --dry-run の出力（抜粋）

REVISION に書く値は capture で得るので空になり、bundle check は test なので成功した扱いです。verify_release は、最初の版では --dry-run のときも curl を15回繰り返し、空の応答に REVISION が含まれないので例外を出して止まりました。そこで先頭に next if dry_run? を加えています。

doctor と配備するコミットの指定

cap production doctor:servers と doctor:gems の出力

doctor はこのほかに、設定の変数の値と Ruby の環境も表示します。配備がうまくいかないときは、まずここでロールと gem のバージョンを確かめます。

Git のプラグインは branch の値を git archive と git rev-list にそのまま渡します。repo/ はすべてのブランチとタグを持つミラーなので、branch にはタグやコミットのハッシュも指定できます。実行例では set :branch, ENV.fetch("BRANCH", "main") にしておき、BRANCH=12cef3c で配備しました。revisions.log には次の行が残りました。

ログと同時実行

画面の出力は要約で、実行したコマンドの全文と出力は手元の log/capistrano.log に残ります。配備が失敗すると、画面に ** DEPLOY FAILED と、このログの最後の20行が出ます。

Capistrano 3.20.1 の deploy には、同時に始まった別の配備を止める処理がありません。2人が同時に配備すると、current の切り替えや Puma の再起動が交互に起きます。配備は CI の決まったジョブか決まった作業用のサーバーから実行します。GitHub Actions なら、concurrency で同じグループのジョブを同時に1つに限れます。

## 複数台での実行と ALB（multi-host）

on は既定では渡された台のすべてで同時にブロックを実行し、全台が終わるまで次へ進みません。本体のタスクはほとんどがこの既定のまま書かれているので、各段階は全台で同時に進み、publishing の current の切り替えも全台でほぼ同時に起きます。 実行の仕方は in: で選べます。

指定 | 動き |

in: :parallel（既定） | 全台で同時に実行する。台数の上限は無い |

in: :sequence, wait: 5 | 1台ずつ実行し、台と台の間で wait 秒（既定は2秒）待つ。途中の台で例外が出ると、残りの台では実行しない |

in: :groups, limit: 2, wait: 5 | limit 台（既定は2台）ずつ同時に実行し、組と組の間で待つ |

Git のプラグインは in: :groups と git_max_concurrent_connections（既定は10）で、Git のホストに同時に接続する台数を抑えています。

段階ごとのフックでは止められない例

実行例では、Puma を1台ずつ入れ替える puma:phased_restart の後に、応答を確かめる deploy:verify_release をフックしていました。トップページで例外を出すコミットを配備すると、次のようになりました。

例外を出すコミットを配備したときの出力（抜粋）

pumactl phased-restart は、Puma にシグナルを送った時点で成功を返します。2つのタスクは別々の on なので、app1 と app2 の両方で Puma を入れ替えてから確認が始まりました。確認は app1 で失敗して止まりましたが、このとき app1 も app2 もトップページに 500 を返していました。 再起動と確認を1台ずつ組にして実行するには、両方を同じ on … in: :sequence のブロックに書きます。

次の図は、2つの書き方で処理が進む順を左右に並べたものです。どちらも左の列が app1、右の列が app2 で、丸数字の順に実行されます。破線の枠が1つの on のブロックです。

再起動と確認を別々の on に書く場合と、同じ on に書く場合左は上の実行例の出力をもとにした図、右は本文の説明をもとにした模式図。どちらも in: :sequence で1台ずつ処理し、例外が出ると残りの台には進まない。台と台の間の wait は省略した。

ALB から1台ずつ外して再起動する

ALB の配下では、再起動する台を先に ALB の転送先から外し、処理中のリクエストが終わるのを待ってから Puma を起動し直します。phased restart を使えない Ruby の更新などで、この手順を使います（ヘルスチェック（/up）、Ruby 更新時の Puma とトラフィックの切り替え）。次のタスクは cap を実行する端末から AWS CLI で ALB を操作する例です。ALB の無い Docker の環境では動かしていません。

lib/capistrano/tasks/rolling.rake（AWS CLI で ALB を操作する例）

server に書いた instance_id のような独自の値は host.properties.fetch(:instance_id) で読めます。run_locally のブロックは、配備先ではなく cap を実行している端末でコマンドを実行します。この2点は実行例のコンテナで ALB を操作しないタスクを作って確かめました。aws elbv2 wait target-deregistered は15秒ごとに状態を問い合わせて登録解除が終わるまで待ち、40回確かめても終わらなければ終了ステータス255で終わるので、そこで配備が止まります。target-in-service も同じ間隔で、正常と判定されるまで待ちます。

図 45-3 ALB の配下で1台ずつ再起動するrolling.rake の処理の順序を表した模式図。in: :sequence で1台ずつ処理し、台の間で wait の秒数だけ待つ。

図45-3は1台の中の4つの手順と、台から台へ進む順序を分けて示すために置きました。横に並んだ①から④が1台の中の手順で、②の再起動はその台が利用者のリクエストを受けていない間に行います。app1 の④が終わると、矢印に沿って app2 の①へ進みます。 途中で例外が出るとその台は ALB から外れたまま残り、残りの台には進まないので、原因を調べてから手で ALB に戻すか、前のリリースに切り戻します。

capistrano3-puma と組み合わせるときは、install_plugin Capistrano::Puma::Systemd, load_hooks: false のようにフックを読み込まない指定をして、puma:smart_restart が全台で同時に実行されないようにします。

## 失敗したときの状態と切り戻し（capistrano-rollback）

配備の途中でタスクが失敗すると、Capistrano はそこで止まり、後の段階のタスクは実行しません。deploy の実行中なら、止まる前に deploy:failed を呼びます。サーバーに何が残るかは、失敗した段階で変わります。

公開の前に失敗したとき

実行例で、例外を出すマイグレーションを含むコミットを配備しました。deploy:migrating の rake が終了ステータス1を返し、配備は止まりました。

失敗した後の app1

current は前のリリースを指したままで、Puma も前のリリースで応答し続けました。新しいリリース 20261120094013 は releases/ に残り、revisions.log には何も足されていません（最後の行は、その前に行った切り戻しの記録です）。 ただし、DB の変更は残ることがあります。MySQL では DDL がトランザクションで取り消されないので、複数の変更を含むマイグレーションが途中で失敗すると、それまでの変更は適用されたまま残ります（第46章「失敗したら定義・データ・コードを分けて確認する」）。

公開の後に失敗したとき

前の節の例外を出すリリースは、publishing の後の確認で止まりました。このとき current は新しいリリースを指し、Puma もそのコードを読み込んで 500 を返していました。この配備も revisions.log には記録されません。 記録は最後の finished の段階で書くので、revisions.log の最後の行が current のリリースとは限りません。

図 45-4 失敗した段階と切り戻しの後の状態実行例の app1 での実測をもとにした模式図。094115 が前のリリース、094134 が例外を出す新しいリリース。

図45-4 の左と中央は、どちらも配備が失敗した状態です。左では current は以前の版を指したまま、中央ではすでに新しい版を指しています。エラーの行を見た後は、各サーバーで current のリンク先と、実際に応答している Puma の版を照合します。

右の例で切り戻したのは、コードの参照先と再起動したプロセスです。配備の途中で DB に追加した列は残ります。以前のコードでその DB を読み書きできるかは、別に確かめます。

deploy:rollback が行うこと

framework.rake の rollback と、deploy.rake の rollback_release_path・cleanup_rollback（Capistrano 3.20.1、抜粋）

deploy:rollback は updating・updated の代わりに reverting・reverted を、finishing の代わりに finishing_rollback を実行します。reverting で戻る先を決め、publishing で current を替え、finishing_rollback で最も新しいリリースを tar.gz にまとめて削除します。公開の後に失敗した状態から切り戻したときの出力が次です。

bundle exec cap production deploy:rollback の出力（抜粋）

戻る先は releases/ を更新時刻の新しい順に並べた2番目で、current の1つ前とは限りません。公開の前に失敗した状態で切り戻すと、2番目は current 自身なので、current は変わらず、失敗したリリースだけが tar.gz になって削除されました。 戻る先を選ぶには ROLLBACK_RELEASE=20261120093900 のようにリリースの名前を渡します。

public/assets は全リリースで共有しているので、マニフェスト（アセットの論理名とハッシュ付きのファイル名の対応表）は最後に作ったリリースのものになっています。切り戻しでは各リリースに保存した assets_manifest_backup からマニフェストを書き戻します。

bundler:install は deploy:reverted の前にも実行され、戻る先の Gemfile.lock の gem がそろっているかを確かめます。

deploy:published にフックした Puma の再起動と確認は、切り戻しでも実行されます。capistrano-sidekiq は deploy:reverted の後に Sidekiq を停止し、deploy:published の後に起動します。

DB は戻らない

Capistrano の説明書は、capistrano-rails は切り戻しでアセットを直すが、マイグレーションには何もしないと書いています。実行例でも、列 body を加えたリリースから前のリリースへ戻した後、DB は次の状態でした。

切り戻した後に current で bin/rails runner を実行した結果

1行目が articles の列、2行目が適用済みのマイグレーションの最新のバージョンです。コードは body を使わないリリースに戻りましたが、列とマイグレーションの記録は残っています。切り戻した先のリリースが今の DB で動くように、DB の変更は新旧どちらのコードでも動く段階に分けておきます（列名を変えるときは複数回の変更に分ける）。マイグレーションも戻す必要があるときは、切り戻しとは別に、影響を確かめてから行います（バックアップと復元）。

説明書は、切り戻すより問題のコミットを取り消すコミットを配備し直すほうがよい場合が多いとも書いています。deploy:failed に自動の切り戻しを加えることもできますが、十分に試さないと危険だという注意があります。切り戻しの手順は必要になる前に試しておきます。

keep_releases と cleanup

finishing の deploy:cleanup は、名前が14桁の数字のリリースを数え、新しいものから keep_releases 個を残して残りを削除します。current のリリースは古くても削除しません。公開の前に失敗したリリースも数に入り、残す枠を1つ使います。 実行例のログの Keeping 3 of 4 deployed releases は、4つのうち3つを残したという表示です。

切り戻せるのは残っているリリースまでです。リリースごとにアプリケーションのコードが入るので、残す数を増やすとディスクを使います（gem とアセットは shared/ にあり、リリースごとには増えません）。切り戻しで作った rolled-back-release-….tar.gz は deploy_to の直下に置かれ、deploy:cleanup では消えません。 実行例でも2つ残ったので、ディスクの残りを見て削除します。

## Kamal でコンテナを配備する（container-deploy）

Kamal はアプリケーションと Ruby などの実行環境をコンテナイメージにまとめ、サーバーへ配備するツールです。Rails 8 の初期設定と Thruster の役割は、Kamal と Thruster の位置付けで確認できます。

Kamal の設定は config/deploy.yml から確認できます。 servers で Web とジョブなどの役割を分け、image と registry でイメージの配布先、proxy で接続先や TLS を設定します。accessories は DB などアプリとは別のライフサイクルを持つコンテナの設定です。秘密情報の参照は .kamal/secrets などに配置し、実値を公開用設定ファイルへ書きません。

サーバーを構成する kamal setup の後は kamal deploy で更新を行えます。kamal-proxy は新しい Web コンテナがヘルスチェックに合格してから受け付け先を切り替え、旧コンテナに残った通信の終了を待ちます。アプリ側は /up などの確認経路を実際の設定で応答させます。デプロイ先で TLS を終端する位置、Rails の force_ssl・assume_ssl、DB の接続先、静的ファイルをどこから配るかも構成に合わせます（ヘルスチェック、静的ファイルの配信）。

Rails 8 の Solid Queue・Solid Cache・Solid Cable は、ジョブ・キャッシュ・WebSocket の配信にリレーショナル DB を使う構成を選べます。動かすサービスは減らせますが、DB の接続・I/O・容量が必要になります。キュー用やキャッシュ用の DB を分けるか、既存の Redis とジョブ基盤を残すかは、実際の負荷と運用に合わせます。

リリースを順番に確かめる

CI でテストしたリビジョンから同じイメージを作り、まずステージングで DB 変更・主要画面・ジョブを確認します。Kamal では行き先を分け、kamal deploy -d staging のように指定できます。本番は同時リリースを直列にし、起動ログ、主要なリクエスト、エラー率を見て先へ進みます。異常があれば kamal rollback <version> などでアプリを前の版に戻すことを検討し、戻す版が今の DB を使えることを確認します。DB やファイルの復元は配備とは別の作業です。（バックアップと復元）。

次の図は Capistrano と Kamal で新しいバージョンを使い始める操作と、アプリケーションを戻す操作を並べたものです。どちらでも、アプリケーションを戻したときに DB の変更は戻りません。

Capistrano配るものreleases/ のリリースディレクトリ新版を使うcurrent を新版へ向け、再起動で Puma に新版を読み込ませるアプリを戻すcurrent を旧版へ戻し、再起動で Puma に旧版を読み込ませる

Kamal配るものアプリと実行環境を含むコンテナイメージ新版を使うヘルスチェックに通った新版コンテナへ転送するアプリを戻す以前の版のイメージへ切り戻す

配備で切り替えるものと切り戻すもの本文の VM 配備とコンテナ配備の比較。アプリを戻したあとも、戻した版が現在の DB スキーマで動くことを確認します。

## まとめ（summary）

Capistrano は用意済みのサーバーに SSH で接続し、決まった順にコマンドを実行してアプリケーションを配ります。Ruby 本体、Nginx、systemd のユニットなどは構成管理ツールや手順書で用意します。

配備先には releases/・current・shared/・repo/・revisions.log ができます。新しいリリースを準備してから current のリンク先を替え、リリースをまたいで使うファイルは linked_files・linked_dirs で shared/ にリンクします。

ロールはタスクの実行先を選ぶ名前で、アセットは web、マイグレーションは primary(:db) の1台、Sidekiq は worker で実行されます。db はリリースのある台に付けます。

配備は starting から finished までの8段階で進み、current は publishing で替わります。gem・アセット・マイグレーションは updated の前後に、Puma と Sidekiq の起動は published の後にフックされます。

Ruby を上げる配備では全台に新しい Ruby を先に入れ、rbenv_ruby と .ruby-version をそろえ、Puma はマスターから起動し直します。gem は shared/bundle の ABI のバージョンごとのディレクトリに入り直します。

自作のタスクは on と SSHKit の execute・test・capture で書き、コマンドはシンボルで渡し、再実行しても同じ結果になるようにします。ALB の配下では外す・再起動・確認・戻すを同じ in: :sequence のブロックで1台ずつ行います。

公開の前の失敗では current は前のリリースのまま、公開の後の失敗では新しいリリースを指します。deploy:rollback は current・Puma・アセットのマニフェストを戻しますが、DB は戻しません。
