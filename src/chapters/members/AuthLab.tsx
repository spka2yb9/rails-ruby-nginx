import { KeyRound, MailOpen, SlidersHorizontal, UserRoundCheck } from 'lucide-react'
import { breakable } from '../../components/breakable'
import { Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  answerOf,
  authSteps,
  keptOf,
  linkResult,
  linkStates,
  makers,
  pickAuth,
  requestOf,
  sqlOf,
  summaries,
  type LinkState,
  type Step,
} from '../../labs/members/auth'
import {
  guardResults,
  guards,
  guessText,
  listText,
  opened,
  requests,
  requestTables,
  victims,
  type Guard,
  type Request,
} from '../../labs/members/clubSite'
import './members.css'

/** 同じ操作をしたときの、3つの実装の記録を並べる。 */
export function AuthLab({ step, select }: { step: Step; select: (v: Step) => void }) {
  const entries = makers.map((m) => ({ ...m, entry: pickAuth(m.id, step) }))
  return (
    <Lab
      title="同じ操作を3つの実装で比べる"
      icon={UserRoundCheck}
      badge="実行記録"
      options={<Choice label="操作" options={authSteps} value={step} onChange={select} />}
      result={summaries[step]}
    >
      <div className="scroll">
        <table className="auth-compare" aria-label="3つの実装の処理">
          <thead>
            <tr>
              <th>記録</th>
              {entries.map(({ id, name }) => (
                <th key={id}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">レスポンス</th>
              {entries.map(({ id, entry }) => (
                <td key={id}>
                  <code>{requestOf(entry)}</code>
                  <br />
                  {answerOf(entry)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">SQL</th>
              {entries.map(({ id, entry }) => (
                <td key={id}>
                  <ul>
                    {sqlOf(entry).map((sql) => (
                      <li key={sql}>
                        <code>{sql}</code>
                      </li>
                    ))}
                  </ul>
                  {!sqlOf(entry).length && 'なし'}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">ブラウザに残る値</th>
              {entries.map(({ id, entry }) => (
                <td key={id}>
                  <ul>
                    {keptOf(entry).map(({ place, text }) => (
                      <li key={text}>
                        {place} <code>{breakable(text)}</code>
                      </li>
                    ))}
                  </ul>
                  {!keptOf(entry).length && 'なし'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

/** 再設定用のリンクを条件を変えて使った、2つのアプリの記録を並べる。 */
export function ResetLinkLab({ state, select }: { state: LinkState; select: (v: LinkState) => void }) {
  const { rows, result } = linkResult(state)
  return (
    <Lab
      title="再設定用のリンクを使う"
      icon={MailOpen}
      badge="実行記録"
      options={<Choice label="リンクの状態" options={linkStates} value={state} onChange={select} />}
      result={result}
    >
      <Rows label="再設定用のリンクを使った結果" columns={['操作', '認証ジェネレーター', 'Devise']} rows={rows} />
    </Lab>
  )
}

/** 会員サイトの設定を変えて、2種類の攻撃を試した記録を並べる。 */
export function LeakedLab({ guard, select }: { guard: Guard; select: (v: Guard) => void }) {
  return (
    <Lab
      title="2種類の攻撃を会員サイトに試す"
      icon={KeyRound}
      badge="実行記録"
      options={<Choice label="会員サイトの設定" options={guards} value={guard} onChange={select} />}
      result={guardResults[guard]}
    >
      <Rows
        label="攻撃を試した結果"
        columns={['会員', '登録しようとしたパスワード', '20個を順番に試す', '漏れた組を1回試す']}
        rows={victims(guard).map(({ name, text, shop, refused, guess, list }) => [
          name + 'さん',
          <span key="password">
            <code>{breakable(text)}</code>
            <br />
            <small>{refused ? 'エラーになり、別のパスワードを登録' : shop}</small>
          </span>,
          <span key="guess" className={opened(guess) ? 'bad' : undefined}>
            {guessText(guess)}
          </span>,
          <span key="list" className={opened(list) ? 'bad' : undefined}>
            {listText(list)}
          </span>,
        ])}
      />
    </Lab>
  )
}

/** 担当者からの依頼ごとに、設定を変える前と後で同じ操作をした記録を並べる。 */
export function SettingLab({ request, select }: { request: Request; select: (v: Request) => void }) {
  const { columns, rows, result } = requestTables[request]
  return (
    <Lab
      title="設定を変える前と後を比べる"
      icon={SlidersHorizontal}
      badge="実行記録"
      options={<Choice label="変えたい動作" options={requests} value={request} onChange={select} />}
      result={result}
    >
      <Rows label="同じ操作をした結果" columns={columns} rows={rows} />
    </Lab>
  )
}
