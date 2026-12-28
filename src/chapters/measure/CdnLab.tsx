import { Globe } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Verdicts } from '../waiting/parts'
import { describeCdn, permits, pickCdn, policies, type CdnView } from '../../labs/measure/cdn'
import '../browser/pageScript.css'
import './display.css'

/** 読み込まれたファイルだけを使った画面の見本 */
function Page({ css, image, font, module }: ReturnType<typeof pickCdn>) {
  return (
    <div className={css ? 'page-phone' : 'page-phone bare'} aria-hidden>
      <p className="page-site">イベントの予約</p>
      <div className="page-body">
        <b className={font ? 'titled' : undefined}>夜の天体観測会</b>
        {image ? <i /> : <em>展望台から見た夜空</em>}
        <p>8月20日（金）19:00〜21:00　森の展望台</p>
        <p>{module ? '残り12席' : '残席数を確認しています'}</p>
        <strong>申し込む</strong>
        <span>会場までの地図を見る</span>
      </div>
    </div>
  )
}

export function CdnLab({ view, select }: { view: CdnView; select: (view: CdnView) => void }) {
  const got = pickCdn(view)
  const { ok, text } = describeCdn(view)
  return (
    <Lab
      title="CDNのファイルを使って募集ページを開く"
      icon={Globe}
      badge="実行記録"
      options={
        <>
          <Choice label="CSP" options={policies} value={view.policy} onChange={(policy) => select({ ...view, policy })} />
          <Choice label="CORSの許可" options={permits} value={view.permit} onChange={(permit) => select({ ...view, permit })} />
        </>
      }
      result={text}
      tone={ok ? 'good' : 'bad'}
    >
      <div className="page-load">
        <Page {...got} />
        <div>
          <Verdicts
            label="CDNから読み込んだファイル"
            columns={['CDNのファイル', '種類', '結果']}
            rows={got.files.map(({ kind, name, loaded }) => ({ cells: [<code key="name">{name}</code>, kind, loaded ? '読み込んだ' : '読み込まれない'], fit: loaded }))}
          />
          <h3>開発者ツールのConsole（一部）</h3>
          <pre className={ok ? 'console-text' : 'console-text error'} tabIndex={0}>
            {got.messages.join('\n\n') || '（エラーなし）'}
          </pre>
        </div>
      </div>
    </Lab>
  )
}
