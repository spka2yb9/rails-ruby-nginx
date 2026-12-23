import { useState } from 'react'
import { Check, CircleAlert, GitCompareArrows, MessageSquareText, TestTubeDiagonal } from 'lucide-react'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock } from '../../components/code'
import { Workshop } from '../../components/Workshop'
import type { ChapterProps } from '../../desk'
import data from '../../../examples/member_records.json'

const proposals = [
  {
    title: '締め切りを変更',
    reason: '「18時まで」という依頼に合わせて、等号を付ける変更です。',
    diff: ['- now < closes_at', '+ now <= closes_at'],
    comment:
      'このままだと18時ちょうどの変更も受け付けてしまいます。印刷を始めた後の変更は受け付けない仕様なので、等号を外してください。',
  },
  {
    title: '名簿を変更',
    reason: '主催者が過去の申し込みも見られるように、絞り込みを外す変更です。',
    diff: ['- event.reservations.confirmed', '+ event.reservations'],
    comment:
      'このままだとキャンセル済みの予約番号1の名前も当日の名簿に載ります。印刷前に絞り込みを元に戻してください。過去の申し込みを閲覧する権限は別に相談しましょう。',
  },
  {
    title: '修正後',
    reason: '変更を受け付ける時刻と名簿に載せる予約を、元の条件に戻しました。',
    diff: ['  now < closes_at', '  event.reservations.confirmed'],
    comment:
      '2件とも仕様どおりです。ただし、印刷の直前に保存中だった変更をどう扱うかは、この2件のテストでは確認できません。主催者と印刷の手順も決めましょう。',
  },
]
function ReviewLab() {
  const [index, select] = useState(0)
  const proposal = proposals[index]
  const record = data.review[index]
  const cases = [
    { label: '18時ちょうどの変更を受け付けない', ...record.deadline },
    { label: 'キャンセル済みの予約番号1を名簿に載せない', ...record.roster },
  ]
  const error = cases.find((t) => t.failure)
  return (
    <Workshop
      label="変更の差分とテスト結果を比べる"
      record
      left={
        <>
          <h3>
            <GitCompareArrows size={18} />
            レビューする変更を選ぶ
          </h3>
          <p>予約番号1をキャンセルし、予約番号2だけが残った状態で18時になった場面です。</p>
          <div className="review-choices">
            {proposals.map(({ title }, i) => (
              <button key={title} aria-pressed={i === index} onClick={() => select(i)}>
                {title}
              </button>
            ))}
          </div>
          <p>{proposal.reason}</p>
          <pre className="dark proposal">
            <code>
              {proposal.diff.map((line) => (
                <span className={line[0] === '-' ? 'removed' : line[0] === '+' ? 'added' : ''} key={line}>
                  {line}
                </span>
              ))}
            </code>
          </pre>
          <small>
            {index === 2
              ? '修正した2か所の条件です。'
              : '− は削除した行、＋ は追加した行です。変更した条件だけを抜粋しています。'}
          </small>
        </>
      }
      right={
        <div className="review-observation" aria-live="polite">
          <h3>
            <TestTubeDiagonal size={18} />
            RSpecの実行結果
          </h3>
          <ul>
            {cases.map((t) => (
              <li className={t.failure ? 'failed' : 'passed'} key={t.label}>
                {t.failure ? <CircleAlert size={18} /> : <Check size={18} />}
                <span>{t.label}</span>
                <b>{t.failure ? '失敗' : '成功'}</b>
              </li>
            ))}
          </ul>
          {error ? (
            <pre className="dark failure">{error.failure}</pre>
          ) : (
            <p>18時ちょうどの変更は受け付けず、名簿に載るのは予約番号2だけです。</p>
          )}
        </div>
      }
    >
      <div className="review-note">
        <MessageSquareText size={18} />
        <div>
          <h3>レビューコメントの例</h3>
          <p>{proposal.comment}</p>
        </div>
      </div>
    </Workshop>
  )
}

export function ReviewChanges({ tab }: ChapterProps) {
  return (
    <>
      <ReviewLab />
      <Reading id="17" tab={tab}>
        <>
          <h2>変更の背景をGitの履歴で調べる</h2>
          <p>
            担当者が「前日の18時まで」という依頼を読んで、比較の条件に等号を追加しました。この変更が正しいかを判断するには、主催者と何を決めたのかを知る必要があります。
          </p>
          <p>
            Gitはファイルの変更履歴を管理するツールです。ある時点のファイルの状態を、変更の理由を書いたメッセージなどと一緒に記録したものをコミットと呼びます。データベースのコミットとは別のものです。まず、締め切りの仕様を決めたときのコミットを探します。
          </p>
          <CodeBlock
            lang="sh"
            title="一般的なRailsアプリでEventモデルの変更履歴を表示する例"
            code="git log --oneline -- app/models/event.rb"
          />
          <p>
            <code>--oneline</code> を付けると、1つのコミットを1行で表示します。<code>--</code>{' '}
            の後ろには対象のファイルを指定します。「名簿の印刷を始める18時に変更を締め切る」というメッセージのコミットがあれば、そのコミットのテストを読んで、18時ちょうどの扱いを確認できます。
          </p>
          <h3>変更した行を差分で読む</h3>
          <p>
            追加した行や削除した行など、変更前と変更後の違いを差分と呼びます。上の実習で「締め切りを変更」を選ぶと、マイナスの行に変更前の{' '}
            <code>&lt;</code>、プラスの行に変更後の <code>&lt;=</code> が表示されます。
          </p>
          <CodeBlock
            lang="sh"
            title="ステージする前と後の差分を表示する"
            code={'git diff -- app/models/event.rb\ngit diff --staged -- app/models/event.rb'}
          />
          <p>
            次のコミットに含める変更を登録しておく場所をステージングエリアと呼び、変更をそこに登録することを「ステージする」と言います。1つ目のコマンドは作業中のファイルとステージングエリアの差分を表示します。すべての変更をステージすると、このコマンドでは何も表示されません。そこで{' '}
            <code>--staged</code> を付けて、ステージングエリアと直前のコミットの差分を表示します。
          </p>
          <Hint>
            上の実習の差分は2つの条件を比べられるように教材用に作った例です。変更を切り替えると、その条件で実行したRSpecの結果を表示します。ローカルのファイルは変更しません。
          </Hint>
        </>
        <>
          <h2>期待した値と実際の値から失敗の理由を読む</h2>
          <p>
            「締め切りを変更」の失敗メッセージを読みましょう。<code>expected</code> は期待した値、<code>got</code>{' '}
            は実際の値です。18時には変更を受け付けない仕様なので、期待した値は <code>false</code>{' '}
            です。等号を付けると、実際の値は <code>true</code> になりました。
          </p>
          <p>
            「名簿を変更」に切り替えると、今度は締め切りのテストが成功し、名簿のテストが失敗します。期待した{' '}
            <code>[2]</code> と実際の <code>[1, 2]</code>{' '}
            を比べると、キャンセルした予約番号1が名簿に残っていることが分かります。
          </p>
          <h3>テストの種類と確認できる範囲</h3>
          <p>
            モデルをテストするモデルスペックでは <code>event.open_for_changes?</code>{' '}
            のようなメソッドを直接呼び出します。時刻を少しずつ変えるなど、細かい条件をいくつもテストしたいときに向いています。
          </p>
          <p>
            リクエストスペックでは特定のユーザーとしてリクエストを送り、レスポンスやデータの変化を確認します。第13章では、別の主催者が名簿を開くと404が返ることを確認しました。
          </p>
          <p>
            システムスペックではブラウザを自動で操作し、ユーザーと同じ手順でテストします。たとえば本人が予約をキャンセルし、主催者が名簿の画面を開き直すと、その名前が表示されないことまで確認します。
          </p>
          <Hint>
            上の実行記録でテストしたのは、時刻の比較と、実際にデータベースから取得した予約番号です。ボタンを押せるか、印刷した紙に何が載るかまでは分かりません。
          </Hint>
          <h3>継続的インテグレーション（CI）</h3>
          <p>
            CIはチームの小さな変更をこまめに統合し、自動でテストを実行して問題を早く見つける開発手法です。RubyやMySQLのバージョンをチームで使うものとそろえ、テスト用のテーブルを用意してからRSpecを実行します。
          </p>
          <p>
            テストが失敗したら、どの変更でどう操作すると再現できるかを伝えます。今回の例なら「名簿の絞り込みを外した状態で、予約番号1をキャンセルしてから名簿を取得すると、予約番号1と2の両方が返る」です。
          </p>
        </>
        <>
          <h2>先に修正する変更を決める</h2>
          <p>
            名簿の印刷まであと1時間です。主催者は、2つの変更を反映した画面で、すでに当日用の名簿を確認しています。キャンセルした人の名前が表示されていたら、印刷をいったん待ってもらいましょう。誰にどの名簿を渡したかも調べ、間違った名簿がほかの人に渡らないようにします。
          </p>
          <p>
            2つの変更を分けておけば、名簿の絞り込みだけを先に元に戻して確認できます。締め切りについての相談が長引いても、名簿の修正まで待つ必要はありません。
          </p>
          <h3>次の作業が分かるレビューコメント</h3>
          <blockquote>
            キャンセル済みの予約番号1が名簿に表示されています。先に、予約中の人だけに絞り込む条件を元に戻し、主催者の画面に予約番号2だけが表示されることを確認してください。過去の申し込みを誰に見せるかは、別の変更で相談しましょう。
          </blockquote>
          <p>
            締め切りの変更へのコメントには第14章で合意した仕様の具体例も書きます。印刷の開始時刻そのものが変わったのなら、主催者に新しい条件を確認してからテストを更新します。
          </p>
          <h3>見積もりに含めた作業を伝える</h3>
          <blockquote>
            ローカルで再現できているので、名簿の修正とテストに20分、レビューに10分を見込んでいます。30分後に結果をお知らせします。配布済みの名簿がある場合は、回収にかかる時間を別に相談させてください。
          </blockquote>
          <p>
            この時間は教材用の例です。レビュアーがすぐに確認できるか、すでに配布した名簿があるかで、見積もりは変わります。レビューが終わる時刻と、ユーザーが修正版を使えるようになる時刻も区別して伝えましょう。
          </p>
          <Hint>
            図書館のシステムなら、本の取り置きをキャンセルした人の名前が、今日の受け渡し一覧に残っている状態にあたります。窓口で使う一覧と問い合わせ用の履歴を分ける判断は、ここでも使えます。
          </Hint>
        </>
      </Reading>
    </>
  )
}
