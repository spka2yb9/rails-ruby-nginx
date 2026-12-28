import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  checks,
  ids,
  outputOf,
  records,
  type Conflict,
  type OnError,
  type Push,
  type Start,
  type Undo,
  type Work,
} from '../../labs/git/merge'
import { PatchView } from '../windows/parts'
import { BisectLab, BranchLab, ConflictLab, HistoryLab, open, PushLab, UndoLab, type View } from './MergeLab'
import orderSpec from '../../../examples/merge/roster_order_spec.rb?raw'

const { scenes } = records
/** エディターで開いた一覧。リベースの出力のうち、最初の空行までに記録している。 */
const plan = outputOf(scenes.fixup[3]).split('\n\n')[0]
const combined = scenes.combined[4].files![0].lines.join('\n')

export function Merge({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [start, setStart] = useState<View<Start>>({ scene: 'ff', at: 0 })
  const [conflict, setConflict] = useState<View<Conflict>>({ scene: 'ours', at: 1 })
  const [work, setWork] = useState<View<Work>>(open('take_merge'))
  const [push, setPush] = useState<View<Push>>({ scene: 'force', at: 1 })
  const [undo, setUndo] = useState<View<Undo>>(open('revert'))
  const [hunt, setHunt] = useState<View<OnError>>({ scene: 'plain', at: 0 })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <BranchLab view={start} select={setStart} />
        ) : tab === 1 ? (
          <ConflictLab view={conflict} select={setConflict} />
        ) : tab === 2 ? (
          <HistoryLab view={work} select={setWork} />
        ) : tab === 3 ? (
          <PushLab view={push} select={setPush} />
        ) : tab === 4 ? (
          <UndoLab view={undo} select={setUndo} />
        ) : (
          <BisectLab view={hunt} select={setHunt} />
        )}
      </Panel>
      <Reading id="19" tab={tab}>
        <>
          <h2>2人が同じメソッドを同時に変更する</h2>
          <p>
            第18章でレビューした2つの変更は、締め切りの担当者と名簿の担当者がそれぞれ元の条件に戻しました。続けて主催者から、名簿の画面にある「印刷」ボタンについて2つの相談がありました。
          </p>
          <p>
            1つは締め切りの18時より前でも印刷できることです。印刷した後に名前の変更やキャンセルがあると、古い名簿を配ってしまいます。もう1つは全員がキャンセルしたイベントでも空の名簿を印刷できることです。
          </p>
          <p>
            締め切りの担当者は18時まで印刷ボタンを隠す変更を、名簿の担当者は予約中の人がいなければ隠す変更を、同時に進めることになりました。2人が変更するのは、どちらも次のメソッドです。
          </p>
          <CodeBlock lang="rb" title="app/models/event.rb" code={extractRegion(checks.printable.join('\n'))} />
          <p>
            <code>any?</code> は1件でもあれば <code>true</code>{' '}
            を返すメソッドです。今は時刻も予約のステータスも調べないので、キャンセル済みの予約しかなくても{' '}
            <code>true</code> になります。
          </p>
          <h3>コミットをたどって履歴を表示する</h3>
          <p>
            実習の図では、1つの丸が1つのコミットです。コミットには、そのときの全ファイルの内容、作者、日時、メッセージに加えて、1つ前のコミットがどれかも記録されています。1つ前のコミットを親コミットと呼び、図では矢印で結んでいます。Gitは親コミットを順にたどって履歴を表示します。
          </p>
          <p>
            <code>{ids.button}</code>{' '}
            のような文字はコミットを区別するハッシュ値の先頭の7文字です。ハッシュ値はファイルの内容、親コミット、作者、日時、メッセージから計算します。どれか1つでも違えば、別のハッシュ値になります。
          </p>
          <h3>ブランチはコミットを指す名前</h3>
          <p>
            締め切りの担当者は変更を始める前に <code>git switch -c print-deadline</code> を実行しました。
          </p>
          {show('ブランチを作った直後を表示', () => setStart({ scene: 'ff', at: 2 }))}
          <p>
            コミットは増えず、<code>main</code> と同じコミットに <code>print-deadline</code>{' '}
            という名前が付きました。ブランチは1つのコミットを指す名前です。<code>-c</code>{' '}
            を付けると、新しいブランチを作ってそのブランチに移ります。すでにあるブランチに移るときは <code>-c</code>{' '}
            を付けません。
          </p>
          <p>
            図の「HEAD → print-deadline」は、今のブランチが <code>print-deadline</code>{' '}
            であることを表します。HEADはどのブランチで作業しているかの記録です。
          </p>
          {show('コミットした直後を表示', () => setStart({ scene: 'ff', at: 4 }))}
          <p>
            コミットすると、HEADの指すブランチだけが新しいコミットへ進みます。<code>main</code>{' '}
            は元のコミットを指したままなので、作業の途中の変更が <code>main</code> に入ることはありません。
          </p>
          <p>
            <code>git commit -am</code> は <code>-a</code> と <code>-m</code>{' '}
            の2つのオプションをまとめた書き方です。<code>-a</code> は変更したファイルをステージしてからコミットし、
            <code>-m</code> は続く文字列をメッセージにします。新しく作ったファイルは <code>-a</code>{' '}
            の対象にならないので、先に <code>git add ファイル名</code> でステージします。
          </p>
          <p>
            締め切りの担当者が書いた条件は <code>!open_for_changes? && reservations.any?</code> です。<code>!</code> は{' '}
            <code>true</code> と <code>false</code> を逆にし、<code>&&</code> は左右が両方とも <code>true</code>{' '}
            のときだけ <code>true</code>{' '}
            になります。変更を受け付けない18時以降で、予約が1件以上あるときに印刷ボタンを表示します。
          </p>
          <h3>mainが進んだかどうかでマージの結果が変わる</h3>
          <p>
            別のブランチの変更を今のブランチに取り込むことをマージと呼びます。締め切りの担当者は{' '}
            <code>git switch main</code> で <code>main</code> に移ってから <code>git merge print-deadline</code>{' '}
            を実行しました。
          </p>
          {show('mainが進んでいない場合のマージを表示', () => setStart(open('ff')))}
          <p>
            <code>Fast-forward</code> と表示され、コミットは増えませんでした。ブランチを作った後に <code>main</code>{' '}
            へコミットが入っていなければ、<code>main</code> を <code>print-deadline</code>{' '}
            と同じコミットへ進めるだけで変更を取り込めます。これをfast-forwardと呼びます。
          </p>
          {show('mainに別の変更が入った場合のマージを表示', () => setStart(open('moved')))}
          <p>
            こちらの <code>main</code> には先にマージしたREADMEの変更があります。<code>main</code> を{' '}
            <code>print-deadline</code>{' '}
            のコミットへ進めるだけでは、READMEの変更が入りません。そこでGitは2つの変更を合わせた内容で、親を2つ持つコミットを作ります。これをマージコミットと呼びます。
          </p>
          <p>
            <code>--no-ff</code> を付けると、<code>main</code>{' '}
            が進んでいなくてもマージコミットを作ります。どのコミットが1つの作業に含まれるかが履歴に残り、マージコミットを指定すれば作業全体をまとめて取り消せます。
          </p>
          <p>
            GitHubには、ブランチの変更をレビューしてからマージするプルリクエストという機能があります。デフォルトの「Merge
            pull request」ボタンでも、<code>--no-ff</code> を付けたときと同じマージコミットが作られます。
          </p>
          <h3>コミットする前に今のブランチを確認する</h3>
          <p>作業の途中では次の2つのコマンドで今の状態を確認します。</p>
          <CodeBlock
            lang="sh"
            title="今のブランチと、すべてのブランチの履歴を確認する"
            code={'git status\ngit log --oneline --graph --all -10'}
          />
          <p>
            <code>git status</code> の1行目に、今のブランチの名前が表示されます。<code>git log</code>{' '}
            は今のブランチからたどれるコミットだけを表示するので、ほかのブランチも見るときは <code>--all</code>{' '}
            を付けます。<code>--graph</code> は枝分かれとマージを線で表示し、<code>-10</code>{' '}
            は新しい順に10個だけ表示する指定です。
          </p>
          <p>
            <code>main</code> で編集を始めていたと気づいたら、コミットする前に <code>git switch -c</code>{' '}
            で新しいブランチを作ります。編集した内容はそのまま残るので、作業を続けられます。
          </p>
        </>
        <>
          <h2>2人の目的を満たすように直す</h2>
          <p>
            締め切りの担当者の変更が先に <code>main</code> に入りました。名簿の担当者は <code>print-confirmed</code>{' '}
            ブランチで、同じ行の <code>reservations.any?</code> を <code>reservations.confirmed.any?</code>{' '}
            に変えています。予約中の人が1人もいなければ印刷ボタンを表示しないためです。
          </p>
          <p>
            名簿の担当者は自分のブランチで <code>git merge main</code> を実行し、<code>main</code>{' '}
            の変更を取り込みます。自分のブランチで2人の変更を合わせ、テストしてからレビューに出せば、直している途中のコードが{' '}
            <code>main</code> に入りません。
          </p>
          <h3>コンフリクトマーカーを読む</h3>
          <p>
            実習の出力には <code>CONFLICT</code>{' '}
            とあり、マージが途中で止まっています。同じ行が2つのブランチで違う内容に変わっていて、どちらを残すかをGitが決められないためです。この状態をコンフリクトと呼びます。
          </p>
          <p>
            Gitは両方の内容をファイルに書き込み、前後と間に記号の行を入れます。<code>{'<<<<<<< HEAD'}</code> から{' '}
            <code>=======</code> までが今のブランチの行、<code>=======</code> から <code>{'>>>>>>> main'}</code>{' '}
            までが <code>main</code> の行です。この3つの記号の行をコンフリクトマーカーと呼びます。
          </p>
          <p>
            テストのファイルも2人が変更していますが、テストを追加した場所が離れているので自動で1つにまとまりました。コンフリクトになるのは、2人が同じ行か隣り合った行を違う内容に変えた場合です。片方が削除したファイルをもう片方が変更していた場合も、コンフリクトになります。
          </p>
          <h3>相手の変更の目的を調べる</h3>
          <p>
            直す前に、相手がその行を変えた理由を調べます。<code>git log --merge --oneline</code>{' '}
            は、コンフリクトしたファイルを変更したコミットだけを両方のブランチから表示します。
          </p>
          <CodeBlock
            lang="txt"
            title="git log --merge --oneline の結果"
            code={outputOf(scenes.ours[3])}
          />
          <p>
            1行目が自分のコミット、2行目が <code>main</code> に入ったコミットです。
            <code>git show {ids.after_deadline}</code>{' '}
            を実行すると、メッセージの全文と差分を読めます。18時まで隠す条件と、予約中の人がいなければ隠す条件は、どちらも主催者の依頼です。メッセージを読んでも理由が分からなければ、変更した人に聞きます。
          </p>
          <h3>直し方ごとにテストの結果を比べる</h3>
          <p>
            2人は自分が追加した条件のテストも1件ずつ書いています。テストを実行する <code>bundle exec rspec</code>{' '}
            で、合わせた後のコードを確認します。出力の <code>.</code> は成功したテスト、<code>F</code>{' '}
            は失敗したテストを表します。
          </p>
          {show('自分の変更だけを残した結果を表示', () => setConflict(open('ours')))}
          <p>
            締め切りの担当者のテストが失敗しました。18時より前でも印刷ボタンが表示されます。逆に <code>main</code>{' '}
            の変更だけを残すと、名簿の担当者のテストが失敗します。
          </p>
          {show('両方の行を残した結果を表示', () => setConflict(open('both')))}
          <p>
            2行とも残しても、<code>main</code>{' '}
            の変更だけを残した場合と同じテストが失敗しました。Rubyのメソッドは最後に実行した式の値を返すので、上の行の結果は使われません。エディターの「両方の変更を取り込む」ボタンも2つの行を並べるだけです。
          </p>
          {show('2つの条件を組み合わせた結果を表示', () => setConflict(open('combined')))}
          <CodeBlock lang="rb" title="app/models/event.rb" code={extractRegion(combined)} />
          <p>
            2人の条件を <code>&&</code> でつなぐと、4件すべてのテストが成功しました。
          </p>
          <h3>テストが成功してからマージを終える</h3>
          <p>
            ファイルを直したら <code>git add</code> でステージし、<code>git commit</code>{' '}
            でマージコミットを作ります。Gitは直した内容が動くかどうかを調べません。実習では、テストが失敗する直し方でもコミットできました。コンフリクトマーカーを消し忘れていても、エラーになりません。
          </p>
          <CodeBlock
            lang="sh"
            title="ステージする前に、マーカーの消し忘れとテストを確認する"
            code={'git diff --check\nbundle exec rspec'}
          />
          <p>
            <code>git diff --check</code> は残っているマーカーの行を <code>leftover conflict marker</code>{' '}
            と表示します。何も表示されず、テストも成功したらコミットします。メッセージはGitが用意した「Merge branch
            'main' into print-confirmed」のままで構いません。片方の条件をなくした場合は、その理由を書き足します。
          </p>
          <p>
            直し方が分からなくなったら、<code>git merge --abort</code>{' '}
            でマージを始める前の状態に戻せます。ただし、コミットしていない変更がある状態で始めると、元に戻せない場合があります。作業中の変更は先にコミットしておきます。
          </p>
          <h3>db/schema.rbとGemfile.lockをコマンドで作り直す</h3>
          <p>
            2人がそれぞれのブランチでマイグレーションを追加すると、<code>db/schema.rb</code>{' '}
            がコンフリクトします。第6章で見た <code>version</code> の番号がブランチごとに違うためです。
          </p>
          <CodeBlock lang="txt" title="コンフリクトした db/schema.rb（抜粋）" code={checks.schema.conflict} />
          <p>
            マイグレーションを適用すれば自動で書き出されるファイルなので、行を手で直しません。<code>main</code>{' '}
            の内容に置き換えてから、もう一度書き出します。
          </p>
          <CodeBlock
            lang="sh"
            title="db/schema.rb を書き出し直す"
            code={'git checkout main -- db/schema.rb\nbin/rails db:migrate\ngit diff main -- db/schema.rb'}
          />
          <p>
            <code>git checkout main -- ファイル名</code> はそのファイルだけを <code>main</code>{' '}
            の内容に置き換えます。続けて <code>bin/rails db:migrate</code> を実行すると、<code>main</code>{' '}
            に追加されたマイグレーションが適用され、2人が追加したカラムを含むファイルに変わります。
          </p>
          <p>
            <code>git diff main -- db/schema.rb</code> で表示された違いが、自分が追加したカラムと <code>version</code>{' '}
            の行だけならステージします。ほかのカラムも変わっていれば、別のブランチで適用したマイグレーションがデータベースに残っていないかを調べます。
          </p>
          <p>
            <code>Gemfile.lock</code> も同じように <code>main</code> の内容に置き換え、<code>bundle install</code>{' '}
            で作り直します。自分のブランチの内容を使うと、<code>main</code>{' '}
            で更新したgemが古いバージョンに戻ることがあります。<code>Gemfile</code>{' '}
            もコンフリクトしていれば先に直します。
          </p>
          <h3>コンフリクトしなくても動かないことがある</h3>
          <p>
            印刷ボタンの変更が <code>main</code>{' '}
            に入った後、2人は次の作業を始めました。締め切りの担当者は判定メソッドの名前を{' '}
            <code>open_for_changes?</code> から <code>accepting_changes?</code>{' '}
            に変えます。名簿の担当者は予約の画面に「名前を変更」ボタンを表示する条件を <code>reservation.rb</code>{' '}
            に追加し、先に <code>main</code> へ入れました。
          </p>
          {show('別のファイルを変更した場合を表示', () => setConflict(open('renamed')))}
          <p>
            変更したファイルが違うので、コンフリクトせずにマージできました。ところが、追加された{' '}
            <code>changeable?</code>{' '}
            は変更前の名前でメソッドを呼び出しています。マージする前はどちらのブランチでもテストがすべて成功していたのに、合わせた後は{' '}
            <code>NoMethodError</code>{' '}
            になりました。Gitが比べるのは行の文字だけで、メソッドの呼び出しまでは調べないためです。
          </p>
          <p>
            そのため、テストは2人の変更を合わせたコードで実行します。レビューが終わっていても最新の <code>main</code>{' '}
            を取り込み、CIがもう一度成功してからマージします。GitHubには、最新の <code>main</code>{' '}
            を取り込んでいないブランチをマージできないようにする設定があります。
          </p>
          <p>
            テストのない呼び出しはCIでも見つかりません。メソッドの名前を変えるときは <code>main</code>{' '}
            を取り込んだ後に <code>git grep 'open_for_changes?'</code>{' '}
            を実行し、古い名前がどこにも残っていないことを確認します。
          </p>
          <Decision
            label="送料の条件がコンフリクトした通販サイト"
            hint="通販サイトの送料を計算するメソッドでコンフリクトが発生しました。自分の変更は「5,000円以上の注文は送料無料」、mainの変更は「離島への注文は1,000円を加算」です。離島への6,000円の注文はどちらのテストにもありません。どう直しますか。"
            options={[
              [
                '2つの条件をつなぎ、両方のテストを成功させる',
                '先に送料無料を判定すれば0円、先に加算を判定すれば1,000円になります。どちらの順番でもテストは成功するので、間違った金額のまま公開されるおそれがあります。',
                false,
              ],
              [
                '離島への6,000円の注文の送料を、依頼した人に確認する',
                '2つの条件が重なる注文の金額は、コードを読んでも決められません。確認した金額をテストに追加してから、コンフリクトを解消します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>コミットを作り直してからレビューに出す</h2>
          <p>
            前の節では、締め切りの担当者が <code>rename</code> ブランチで <code>git merge main</code> を実行し、
            <code>NoMethodError</code>{' '}
            を見つけました。マージで取り込むとマージコミットが1つ増え、自分のコミットは変わりません。最新の{' '}
            <code>main</code> を取り込む方法はもう1つあります。
          </p>
          {show('git rebaseで取り込んだ結果を表示', () => setWork(open('take_rebase')))}
          <p>
            <code>git rebase main</code> は自分のコミットの変更を、最新の <code>main</code>{' '}
            の後に1つずつ適用し直します。この操作をリベースと呼びます。親コミットが変わるので、変更の内容が同じでもハッシュ値は{' '}
            <code>{ids.renamed}</code> から <code>{ids.rebased}</code>{' '}
            に変わりました。元のコミットはどのブランチからもたどれなくなります。
          </p>
          <p>
            締め切りの担当者はリベースで取り込み直すことにしました。マージコミットはまだpushしていないので、
            <code>git reset --hard ORIG_HEAD</code> でマージする前のコミットに戻してから <code>git rebase main</code>{' '}
            を実行します。<code>ORIG_HEAD</code> はマージの直前に <code>rename</code> が指していたコミットです。
            <code>--hard</code> はコミットしていない変更も消すので、先に <code>git status</code>{' '}
            で調べます。<code>git reset</code> の詳しい動作は「取り消しと復旧」の節で扱います。
          </p>
          <p>
            リベースの途中でもコンフリクトは発生します。最新の <code>main</code>{' '}
            に自分のコミットを適用している最中なので、マージのときとは逆に <code>HEAD</code> 側の行が{' '}
            <code>main</code> の内容です。直してステージしたら <code>git rebase --continue</code>、やめるときは{' '}
            <code>git rebase --abort</code> を実行します。
          </p>
          <h3>共有リポジトリとコミットを送受信する</h3>
          <p>
            コミットとブランチを保存している場所をリポジトリと呼びます。ここまでに変えたのは、自分のパソコンにあるローカルリポジトリです。チームで使う共有リポジトリはGitHubなどに置きます。
          </p>
          <p>
            <code>git push</code> は自分のコミットを共有リポジトリに送り、<code>git fetch</code>{' '}
            はほかの人のコミットを取得します。新しいブランチを最初に送るときだけ、
            <code>git push -u origin rename</code> のように送り先を指定します。<code>origin</code>{' '}
            は共有リポジトリに付けた名前です。
          </p>
          <p>
            図の <code>origin/main</code> は最後に通信したときに共有リポジトリの <code>main</code>{' '}
            が指していたコミットの記録です。リモート追跡ブランチと呼びます。ほかの人がpushしても、
            <code>git fetch</code> などで通信するまで変わりません。<code>rename</code> をpushすると、
            <code>origin/rename</code> も増えます。
          </p>
          <h3>後から見つかった修正を元のコミットにまとめる</h3>
          <p>
            <code>changeable?</code> を追加した名簿の担当者にも見てもらうために、締め切りの担当者は{' '}
            <code>rename</code> をpushしました。その後で <code>changeable?</code>{' '}
            の中の呼び出しを新しい名前に直します。別のコミットのままだと、名前を変えただけの1つ目のコミットではテストが失敗します。そこで、2つの変更を1つのコミットにまとめます。
          </p>
          {show('修正をまとめた結果を表示', () => setWork(open('fixup')))}
          <p>
            <code>git commit -a --fixup {ids.rebased}</code> は、後で <code>{ids.rebased}</code>{' '}
            にまとめるためのコミットを作ります。メッセージの先頭には <code>fixup!</code> が付きます。続けて{' '}
            <code>git rebase -i --autosquash main</code>{' '}
            を実行すると、作り直すコミットの一覧がエディターで開きます。
          </p>
          <CodeBlock lang="txt" title="エディターに表示された一覧（説明のコメントは省略）" code={plan} />
          <p>
            行の先頭はコミットの扱いです。<code>pick</code> はコミットをそのまま適用し、<code>fixup</code>{' '}
            は1つ上のコミットにまとめます。<code>--autosquash</code> を付けたので、<code>fixup!</code>{' '}
            のコミットがまとめる相手のすぐ下に並んでいます。保存してエディターを閉じると、リベースが始まります。
          </p>
          <p>
            まとめた後のコミットでは、5件すべてのテストが成功しました。どのコミットでもテストが成功するようにしておくと、後で変更を取り消すときも、原因のコミットを探すときも、コミットを1つずつ扱えます。
          </p>
          <p>
            作り直したコミットを、すでにpushした <code>rename</code>{' '}
            にもう一度pushすると、今度は拒否されます。理由と対処は次の節で扱います。
          </p>
          <Decision
            label="レビューに出す前のコミット"
            hint="図書館のアプリで、本を返す期限を2日延ばしました。ブランチには「期限を延ばす」「期限を計算するメソッドの名前を変える」「期限のテストの日付を直す」の3つのコミットがあります。レビューに出す前に、どうまとめますか。"
            options={[
              [
                '3つを1つのコミットにまとめる',
                '動作が変わった行と、名前だけが変わった行が同じ差分に混ざります。後で期限の変更だけを取り消したいときも、メソッドの名前まで元に戻ります。',
                false,
              ],
              [
                'テストの修正は「期限を延ばす」にまとめ、名前の変更は別のコミットに残す',
                'レビュアーは、動作を変える差分と、動作を変えない差分を分けて読めます。どちらのコミットでもテストが成功することを確認してからレビューに出します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>まとめ直したコミットのpushが拒否された</h2>
          <p>
            締め切りの担当者がコミットをまとめている間に、名簿の担当者は変更ボタンのテストを追加し、同じ{' '}
            <code>rename</code>{' '}
            へpushしていました。実習は、締め切りの担当者がまとめ直したコミットをpushし、拒否された直後です。図には2人のローカルリポジトリと共有リポジトリのコミットが並んでいます。
          </p>
          <p>
            <code>git push</code> は共有リポジトリのブランチをfast-forwardで進められる場合だけ更新します。まとめ直したコミットへ共有リポジトリの{' '}
            <code>rename</code> を移すと、名簿の担当者のコミットをたどれなくなります。そのため拒否されました。
          </p>
          <p>
            出力には <code>git pull</code> で取り込むように書かれています。<code>git pull</code> は{' '}
            <code>git fetch</code>{' '}
            と今のブランチへの取り込みを続けて行うコマンドです。ローカルと共有リポジトリの <code>rename</code>{' '}
            にそれぞれ相手にないコミットがあると、デフォルトでは取り込む方法の指定を求めるエラーで止まります。
          </p>
          <CodeBlock
            lang="txt"
            title="git pull の結果（最後の行）"
            code={checks.pull.plain.split('\n').at(-1)!}
          />
          <p>
            <code>--rebase</code> を付けるとリベースで、<code>--no-rebase</code>{' '}
            を付けるとマージで取り込みます。新しいコミットを追加しただけなら、<code>git pull --rebase</code>{' '}
            を実行し、テストしてからもう一度pushします。
          </p>
          <p>
            今回はpush済みのコミットをまとめ直しています。どちらの方法で取り込んでも、まとめる前のコミットが履歴に戻ります。
          </p>
          <h3>--forceで同僚のコミットが外れる</h3>
          <p>
            <code>--force</code> を付けると、共有リポジトリの状態を確認せずに書き換えます。
          </p>
          {show('--forceでpushした結果を表示', () => setPush(open('force')))}
          <p>
            名簿の担当者のコミットは共有リポジトリのどのブランチからもたどれなくなりました。それでもCIは成功しています。外れたのはテストを追加したコミットなので、残りの5件だけを実行したからです。CIの結果を見ても、コミットがなくなったことには気づけません。
          </p>
          {show('名簿の担当者がpullした結果を表示', () => setPush({ scene: 'force', at: 4 }))}
          <p>
            名簿の担当者が <code>git pull --rebase</code> を実行すると、ローカルの <code>rename</code>{' '}
            からも自分のコミットが外れました。一度共有リポジトリに入ったコミットは自分だけのコミットとして扱われず、適用し直されなかったためです。
          </p>
          <p>
            外れたコミットはすぐには削除されません。pushの出力にある{' '}
            <code>
              {ids.colleague}...{ids.squashed}
            </code>{' '}
            の左側が、書き換える前に <code>rename</code>{' '}
            が指していたコミットです。名簿の担当者は <code>git cherry-pick {ids.colleague}</code>{' '}
            を実行し、もう一度pushしました。
          </p>
          {show('外れたコミットを戻した結果を表示', () => setPush({ scene: 'force', at: 7 }))}
          <p>
            <code>git cherry-pick</code>{' '}
            は指定したコミットの変更を、今のブランチに新しいコミットとして追加します。名簿の担当者のコミットが共有リポジトリの{' '}
            <code>rename</code> に戻り、CIも6件のテストを実行しました。
          </p>
          <h3>--force-with-leaseで防げる場合と防げない場合</h3>
          <p>
            コミットを作り直した後のpushでは、<code>--force</code> の代わりに <code>--force-with-lease</code>{' '}
            を使います。
          </p>
          {show('--force-with-leaseでpushした結果を表示', () => setPush(open('lease')))}
          <p>
            <code>--force-with-lease</code> は、共有リポジトリの <code>rename</code> が自分の <code>origin/rename</code>{' '}
            と同じコミットを指す場合だけ書き換えます。最後に通信した後でほかの人がpushしていれば、2つが違うので拒否されます。
          </p>
          {show('fetchしてからpushした結果を表示', () => setPush(open('fetched')))}
          <p>
            先に <code>git fetch</code> を実行すると、今度は拒否されずに書き換わりました。
            <code>origin/rename</code>{' '}
            が新しいコミットへ進み、共有リポジトリと同じになったからです。取得したコミットを自分のブランチに取り込んだかどうかは調べていません。エディターの設定などで自動的にfetchしているときも、同じ結果になります。
          </p>
          <p>
            <code>--force-if-includes</code> も一緒に付けると、<code>origin/rename</code>{' '}
            のコミットを自分のブランチに取り込んだことがあるかも調べます。実習でも、この確認で1回拒否されています。ほかの人がpushしていなければ、2つのオプションを付けたpushは成功します。一度{' '}
            <code>git config --global push.useForceIfIncludes true</code> を実行しておけば、次からは{' '}
            <code>--force-with-lease</code> だけで両方を調べます。
          </p>
          <h3>書き換える前に相手のコミットを確認する</h3>
          <p>履歴を書き換えるときは、共有リポジトリにだけあるコミットを先に確認します。</p>
          <CodeBlock
            lang="sh"
            title="共有リポジトリにだけあるコミットを表示する"
            code={'git fetch\ngit log --oneline rename..origin/rename'}
          />
          <p>
            <code>A..B</code>{' '}
            は、BからたどれてAからはたどれないコミットを表します。表示されたのがまとめる前の自分のコミットだけなら、書き換えてもほかの人のコミットは外れません。ほかの人のコミットがあれば、先に自分のブランチへ取り込みます。
          </p>
          {show('取り込んでからpushした結果を表示', () => setPush(open('take')))}
          <p>
            <code>git cherry-pick origin/rename</code>{' '}
            で名簿の担当者のコミットを取り込んでからpushすると、6件すべてのテストが残りました。書き換えたことを名簿の担当者に伝え、
            <code>git pull --rebase</code> で取り込んでもらいます。
          </p>
          <p>
            取り込むのは、指定したコミットだけです。ほかの人のコミットが2件以上あれば、すべてのハッシュ値を古い順に並べます。
            <code>--force-if-includes</code>{' '}
            は、cherry-pickで取り込んだだけでは拒否します。全部を取り込んだことを確かめてから、
            <code>--force-with-lease --no-force-if-includes</code> でpushします。
          </p>
          <p>ふだんは、ほかの人もpushするブランチかどうかで次のように方法を決めます。</p>
          <Rows
            label="ブランチごとの取り込み方とpushの方法"
            columns={['ブランチ', 'mainの取り込み', '修正の追加', 'push']}
            rows={[
              [
                '自分だけがpushする',
                'リベースでもマージでもよい',
                'fixupでまとめる',
                '--force-with-lease --force-if-includes',
              ],
              ['ほかの人もpushする', 'マージする', '新しいコミットを追加する', '通常のgit push'],
            ]}
          />
          <p>
            ほかの人もpushするブランチで履歴を作り直すと、そのたびに全員がローカルのブランチを合わせ直すことになります。
            <code>main</code> には直接pushせず、プルリクエストをマージします。GitHubで <code>main</code> を保護すると、
            <code>--force</code> はデフォルトで禁止されます。
          </p>
          <Decision
            label="レビュー中に頼まれた修正の渡し方"
            hint="自分だけがpushするブランチで、レビュアーが5つのファイルの変更を読み終え、1か所の修正を頼みました。直した内容をどう渡しますか。"
            options={[
              [
                '修正だけのコミットを追加し、承認された後でまとめる',
                'レビュアーは追加されたコミットの差分だけを読めば確認できます。--fixupで作っておけば、マージする前に--autosquashでまとめられます。',
                true,
              ],
              [
                '元のコミットにまとめ、--force-with-leaseでpushする',
                '履歴は整いますが、前に読んだときからどこが変わったのかがレビュアーに伝わりにくくなります。5つのファイルを読み直すことになるかもしれません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>共有したコミットを取り消す</h2>
          <p>
            メソッドの名前の変更を <code>main</code> に入れた後で、ほかの担当者の作業中のブランチも{' '}
            <code>open_for_changes?</code>{' '}
            を呼び出していると分かりました。このままでは、それぞれのブランチをマージするたびに同じエラーが発生します。名前の変更をいったん取り消し、各ブランチの作業が終わってから入れ直すことにしました。
          </p>
          <p>
            <code>git revert {ids.squashed}</code>{' '}
            は、指定したコミットの変更を元に戻す新しいコミットを作ります。取り消したコミットも履歴に残り、ほかの人が取得したコミットは変わらないので、通常の{' '}
            <code>git push</code>{' '}
            で共有できます。名前の変更と呼び出し側の修正を1つのコミットにまとめておいたので、取り消しも1回で済みました。メッセージには取り消した理由と入れ直す条件を書き足します。
          </p>
          <h3>マージコミットを取り消す</h3>
          <p>作業全体をマージコミットで取り込んでいたときは、マージコミットを指定して取り消します。</p>
          <CodeBlock lang="sh" title="マージで入った変更を取り消す" code="git revert -m 1 マージコミットのハッシュ値" />
          <p>
            マージコミットには親が2つあるので、どちらの内容に戻すかを <code>-m</code>{' '}
            で指定します。1つ目の親は、マージする直前に <code>main</code> が指していたコミットです。
          </p>
          <p>
            取り消した後に同じブランチをもう一度マージしても、変更は入りません。試すと{' '}
            <code>{checks.revert_merge.again.trim()}</code>{' '}
            と表示されました。ブランチのコミットがすでに <code>main</code>{' '}
            の履歴に入っているからです。変更を入れ直すときは、取り消したときにできたコミットをさらに{' '}
            <code>git revert</code> で取り消します。
          </p>
          <h3>自分だけのコミットを作り直す</h3>
          <p>
            名簿の担当者は <code>heading</code>{' '}
            ブランチで、名簿の見出しに並び順の説明を書いてコミットしました。その後に書いた印刷の説明も同じコミットに入れたいと考えています。まだpushしていないので、コミットを作り直してもほかの人に影響しません。
          </p>
          {show('git reset --softの結果を表示', () => setUndo(open('soft')))}
          <p>
            <code>git reset</code> は今のブランチが指すコミットを変えるコマンドで、<code>HEAD~1</code>{' '}
            は1つ前のコミットを表します。<code>--soft</code>{' '}
            で変わるのはブランチだけです。並び順の説明はステージングエリアに、印刷の説明はファイルに残っています。
          </p>
          {show('git resetの結果を表示', () => setUndo(open('mixed')))}
          <p>
            オプションを付けなければ、ステージングエリアも1つ前のコミットに戻ります。どちらの場合も2つの説明はファイルに残るので、
            <code>git commit -am</code>{' '}
            で1つのコミットにまとめられます。直前のコミットに変更を足すだけなら、<code>git commit -a --amend</code>{' '}
            でも同じ結果になります。
          </p>
          {show('git reset --hardの結果を表示', () => setUndo(open('hard')))}
          <p>
            <code>--hard</code> はファイルも1つ前のコミットに戻します。2つの説明はどちらもファイルからなくなりました。
          </p>
          <h3>git reflogで外れたコミットを探す</h3>
          <p>
            <code>git reflog</code> は、HEADが指したコミットを新しい順に表示します。<code>{'HEAD@{1}'}</code>{' '}
            は1つ前に指していたコミットです。
          </p>
          {show('reflogを使って戻した結果を表示', () => setUndo({ scene: 'hard', at: 5 }))}
          <p>
            コミットしていた並び順の説明は戻りました。コミットもステージもしていなかった印刷の説明は、Gitに記録がないので戻せません。
            <code>--hard</code> を使う前には <code>git status</code>{' '}
            で変更が残っていないかを調べ、必要な変更は先にコミットします。
          </p>
          <p>
            <code>git reflog</code>{' '}
            で表示できるのは、自分のローカルリポジトリで行った操作だけです。どのブランチからもたどれないコミットの記録は、デフォルトでは30日を過ぎると削除の対象になります。必要なコミットを見つけたら{' '}
            <code>git branch rescue ハッシュ値</code> のようにブランチを作り、たどれるようにしておきます。
          </p>
          <h3>共有したかどうかでrevertとresetを選ぶ</h3>
          <p>取り消したいコミットが共有リポジトリに入っているかは、次のコマンドで確認します。</p>
          <CodeBlock
            lang="sh"
            title="共有リポジトリのどのブランチに入っているかを確認する"
            code={'git fetch\ngit branch -r --contains ハッシュ値'}
          />
          <p>
            <code>-r</code> はリモート追跡ブランチを表示し、<code>--contains</code>{' '}
            は指定したコミットをたどれるブランチに絞ります。名前を変えたコミットでは <code>origin/main</code>{' '}
            が表示されるので、<code>git revert</code>{' '}
            を使います。見出しのコミットでは何も表示されないので、<code>git reset</code> で作り直せます。
          </p>
          <p>
            間違えて <code>main</code>{' '}
            にコミットしたときも、pushする前なら直せます。新しいブランチを作ってコミットを残し、<code>main</code>{' '}
            だけを共有リポジトリと同じコミットに戻します。
          </p>
          <CodeBlock
            lang="sh"
            title="mainにしたコミットを、readme-rosterブランチに移す"
            code={'git switch -c readme-roster\ngit switch main\ngit reset --hard origin/main'}
          />
          <Decision
            label="会議室の予約が重複するようになった変更"
            hint="1時間前にmainへマージした変更が原因で、会議室の予約が重複して登録されるようになりました。その後に、ほかの人のコミットが2つmainに入っています。まず何をしますか。"
            options={[
              [
                'mainを1時間前のコミットにresetし、--forceでpushする',
                '後から入った2つのコミットもmainから外れます。ほかの人のローカルリポジトリには元のmainが残っているので、次に取り込むときの作業も増えます。',
                false,
              ],
              [
                '原因のコミットをgit revertで取り消し、テストしてから反映する',
                '後から入った2つのコミットを残したまま、新しい重複を防げます。すでに登録された重複は残るので、対象の予約を別に調べて直します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>いつから壊れていたかをテストで調べる</h2>
          <p>
            主催者から「名前を変更した青木さんが、名簿の最後に移動した」と連絡がありました。名簿は予約番号の順に並べる仕様です。前の節でメソッドの名前を元に戻したコミットでは正しく並んでいました。その後に入った8つのコミットのうち、どれが原因かを調べます。
          </p>
          <p>まず、報告された操作をテストに書きます。</p>
          <CodeBlock lang="rb" title="roster_order_spec.rb" code={extractRegion(orderSpec, 'order')} />
          <p>
            <code>event.roster</code>{' '}
            は名簿に載せる予約を取得するメソッドです。青木さんの名前を変えた後も、予約番号が1、2の順に並ぶかを調べています。今の{' '}
            <code>main</code> では失敗し、実際の順番は <code>[2, 1]</code>{' '}
            でした。以前からある6件のテストはすべて成功します。2人以上が並ぶ名簿を調べるテストがなかったためです。
          </p>
          <h3>二分探索で候補を減らす</h3>
          <p>
            8つのコミットを順番に調べる必要はありません。中央のコミットをテストすれば、原因がそれより前にあるか後にあるかが分かり、候補が半分に減ります。この調べ方を二分探索と呼びます。
            <code>git bisect</code> は次に調べるコミットを選び、ファイルをそのコミットの内容に変えるコマンドです。
          </p>
          <CodeBlock
            lang="sh"
            title="テストを使って、原因のコミットを探す"
            code={`git bisect start main ${ids.reverted}\ngit bisect run bundle exec rspec ../roster_order_spec.rb\ngit bisect reset`}
          />
          <p>
            <code>git bisect start</code> には壊れているコミット、正常だったコミットの順に指定します。
            <code>git bisect run</code>{' '}
            は後ろに書いたコマンドを、コミットを変えながら繰り返し実行します。終わったら <code>git bisect reset</code>{' '}
            で元のブランチに戻ります。
          </p>
          <p>
            正常かどうかは、コマンドが終わるときに返す終了ステータスという数値で判定します。0なら正常、125を除く1から127までなら壊れているという判定です。RSpecはすべてのテストが成功すると0を、失敗したテストがあると1を返します。
          </p>
          <h3>判定できないコミットをスキップする</h3>
          <p>実習で、コミットごとの判定を1ステップずつ見てください。</p>
          {show('無関係なコミットが見つかった結果を表示', () => setHunt(open('plain')))}
          <p>
            原因として表示されたのは「名簿の検索条件を整理する（途中）」でした。このコミットの <code>event.rb</code>{' '}
            には閉じかっこがなく、Rubyがファイルを読み込めません。RSpecは読み込みに失敗したときも1を返すので、並び順のテストが失敗したコミットと同じ判定になりました。
          </p>
          {show('125を返してスキップした結果を表示', () => setHunt(open('skip')))}
          <p>
            終了ステータス125は、このコミットでは判定できないことを表します。<code>git bisect run</code>{' '}
            は判定をせずに別のコミットを調べます。RSpecに <code>--error-exit-code 125</code>{' '}
            を付けると、読み込みなどテストの外でエラーが発生したときに125を返します。テストが失敗したときは1のままです。
          </p>
          <h3>差分を読んで症状を説明できるか確認する</h3>
          <p>
            今度は「名簿に変更日時を表示する」が見つかりました。<code>git show {ids.cause}</code>{' '}
            で変更の内容を読みます。
          </p>
          <PatchView patch={checks.bisect.show.slice(checks.bisect.show.indexOf('diff --git'))} paths={{}} />
          <p>
            変更日時の表示と一緒に、並び順も <code>id</code> から <code>updated_at</code>{' '}
            に変わっていました。コミットのメッセージには並び順を変えたことが書かれていません。名前を変更すると{' '}
            <code>updated_at</code> も更新されるので、その人が最後に移ります。報告された症状と一致します。
          </p>
          <p>
            変更日時の表示は必要なので、コミット全体は取り消しません。並び順を <code>order(:id)</code>{' '}
            に戻し、先ほどのテストも同じコミットに入れました。{checks.fixed.length}件すべてのテストが成功しています。
          </p>
          <h3>過去のコミットでも同じテストを実行できるようにする</h3>
          <p>
            実習ではテストのファイルをリポジトリの外に置きました。リポジトリに追加すると、追加したコミットより前へ移ったときにファイルがなくなり、テストを実行できないためです。
          </p>
          <p>
            マイグレーションが途中に入っているときは、コミットごとにテスト用のテーブルを作り直すスクリプトを用意し、
            <code>git bisect run</code> に渡します。作り直しに失敗したコミットでは125を返します。
          </p>
          <p>
            スキップしたコミットのすぐ後が壊れていると、どちらが原因かを1つに絞れません。pushする前に{' '}
            <code>fixup</code> でまとめ、どのコミットでもテストが成功するようにしておけば、スキップするコミットを減らせます。
          </p>
          <h3>ブランチを短い期間でマージする</h3>
          <p>
            ブランチを分けている期間が長くなるほど <code>main</code>{' '}
            との違いが増え、コンフリクトしたときに読む変更も増えます。大きな作業は単独でレビューしてマージできる変更に分け、できたものから{' '}
            <code>main</code> に入れます。
          </p>
          <p>
            GitHubの「Squash and merge」は、ブランチのコミットを1つにまとめて <code>main</code>{' '}
            に入れます。作業中の細かいコミットは残らず、<code>main</code>{' '}
            の履歴は読みやすくなります。その代わり、大きなブランチをまとめると <code>git bisect</code>{' '}
            で見つけた後に読む差分も大きくなります。
          </p>
          <p>
            「Squash and
            merge」の後に同じブランチで作業を続けると、まとめる前のコミットが次のプルリクエストにも入り、同じコンフリクトをもう一度直すことがあります。次の作業は最新の{' '}
            <code>main</code>{' '}
            から新しいブランチを作って始めます。マージの方法はチームでそろえます。ブランチを短く保つ運用は第73章でCIとデプロイに合わせて詳しく扱います。
          </p>
          <Decision
            label="ときどき失敗するテストでのgit bisect"
            hint="通販サイトの送料がときどき間違った金額になります。書いたテストは不具合のあるコミットでも10回に1回しか失敗しません。このテストをgit bisect runに渡しますか。"
            options={[
              [
                '必ず失敗する条件を見つけてから渡す',
                '時刻や乱数、データの並び順など、結果が変わる条件を固定します。固定できなければ、1つのコミットで30回実行し、1回でも失敗したら1を返すスクリプトを渡します。それでも、30回すべて成功して見逃す確率が約4%残ります。',
                true,
              ],
              [
                'そのまま渡す',
                '不具合のあるコミットでも、10回に9回は正常と判定されます。1回でも間違えると本当の原因が候補から外れ、無関係なコミットが表示されます。',
                false,
              ],
            ]}
          />
          <p>
            並び順を直した <code>main</code>{' '}
            を、チームで変更を確認するためのサーバーで試すことになりました。ところが、名簿を開いた人から404になったと連絡が届きます。次の章ではそのサーバーに接続し、アプリとログを探します。
          </p>
        </>
      </Reading>
    </>
  )
}
