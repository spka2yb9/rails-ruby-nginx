# 仮想シェル (Lifo から取り込んだもの)

## 出どころ

- リポジトリ: https://github.com/lifo-sh/lifo の `packages/core/src`
- コミット: `114ec59`（npm の `@lifo-sh/core` 0.10.18 と同じもの）
- ライセンス: MIT（著作者 Sanket Sahu）。全文は同じディレクトリの `LICENSE`
- このプロジェクトへは、aws-learning の `src/cli/shell/lifo/` を写して持ってきた（以後は別々に保守する）

## ここで保守する

npm の `@lifo-sh/core`・`lifo-pkg-vi`・`lifo-pkg-less` はもう使わない。直すときはこのディレクトリのソースを直接直す（以前の `scripts/patch-lifo.mjs` による文字列の置換と、`lifoAdapter.ts` の実行時の書き換えはやめた）。上流の更新は取り込まない前提で、必要な修正はここで行う。外から触るのは `src/linux/lifoAdapter.ts`・`src/linux/lifoVfs.ts`・`src/linux/vendorEditors.ts`・`src/linux/jobs.ts`、`src/linux/commands/script.ts` だけにする。

## 取り込んだもの

| 場所 | 中身 | 上流との違い |
|---|---|---|
| `kernel/vfs/` | メモリ上のファイルシステムと `/dev` | 大きいファイルの分割保存、変更の通知、書き込める mount を外した。`chmod`、時計の差し替え、`/dev/fd/N`（プロセス置換）を足した。エラーの文を `No such file or directory` の形にした |
| `utils/` | パス、引数、MIME、エンコード、tar / zip、色、ワイルドカード | `glob.ts` は作り直した（`\` で逃がした文字、`[[:alpha:]]`、隠しファイル、書いた頭 `./` を残す）。`mime.ts` は知らない拡張子をテキストにした |
| `commands/` | コマンドの登録と、ファイル・テキスト・アーカイブ・システムのコマンド | ネットワーク系、Node 系、`pkg`、`systemctl`、`top`、`watch`、`sl`、`help`、`ps`、`kill`、`date`、`sleep`、`which` は持ってこない（`date` は `src/linux/commands/misc.ts`、`sleep`・`kill` は `src/linux/commands/procs.ts`、`which` は `src/linux/commands/files.ts`）。`awk`、`tr`、`xargs`、`printf`、`env`、`cp`、`mv`、`uname`、`whoami` は作り直した。`ls`、`wc`、`head`、`chmod` は直した |
| `editors/` | `vi`（`lifo-pkg-vi` 0.1.4 の配布コード） | 検索の順を vim に合わせた。端末のキーは `src/linux/vendorEditors.ts` が渡す |
| `shell/` | シェル本体 | 字句解析・構文解析・展開・実行・組み込みコマンドは作り直した（下を参照）。`pipe.ts` と `test-builtin.ts` は上流をもとに直した |

持ってこなかったもの: `node-compat`、`pkg`、`cloud`、`kernel/network`、`terminal`、`sandbox`（`Sandbox` の代わりに `shell/Shell.ts` で組み立てる）、Lifo の `Shell.ts` の行の編集・補完（端末 `src/terminal/TerminalController.ts` が持つ）、`browser-metro`、`ws`、`acorn` に依存する部分。

## シェル (`shell/`)

| ファイル | 中身 |
|---|---|
| `types.ts` | 字句と構文木 |
| `lexer.ts` | 字句解析。ヒアドキュメント、`$'...'`、`(( ))`、`<( )`、番号つきリダイレクト、閉じていない入力の検出 |
| `parser.ts` | 構文解析。サブシェル、`[[ ]]`、`for (( ))`、`function`、`time`、配列の代入、`case` の `;&`、エイリアス、`isIncomplete()`（端末が続きの行を読むかどうか） |
| `expander.ts` | 展開。ブレース、チルダ、変数（`${v:-x}` `${v#p}` `${v//a/b}` `${#v}` `${v:1:2}` `${v^^}` `${!v}` …）、コマンド置換、算術、IFS による分割、ワイルドカード |
| `arith.ts` | 算術式 |
| `state.ts` | 変数・配列・連想配列・位置パラメータ・関数・オプション。サブシェルは `clone()`、スクリプトは `child()`（export した変数だけ） |
| `interpreter.ts` | 実行。入出力をすべての節に渡す。パイプラインと `$( )` はサブシェル、`set -e / -u / -x / -o pipefail`、`trap EXIT / ERR`、スクリプトの実行（shebang、実行権）、`time`、Ctrl+C、SIGPIPE |
| `builtins.ts` | 組み込みコマンド |
| `test-builtin.ts` | `test` / `[` と `[[ ]]` |
| `pipe.ts` | パイプと、行単位で読める入力 |
| `Shell.ts` | 1 つのシェルの組み立て |

ジョブ制御（`jobs` / `fg` / `bg`）は `src/linux/commands/procs.ts` と `src/linux/jobs.ts` が足している。

bash との違いが分かっているもの: `select`、`shopt`、`exec` によるシェル自身のリダイレクト、関数の定義の表示（`type f`、`declare -f`）。
