import { Eye } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { describeLook, looks, type LookView } from '../../labs/windows/systemSpec'
import { Verdicts } from '../waiting/parts'
import './systemSpec.css'

export function LooksLab({ view, select }: { view: LookView; select: (v: LookView) => void }) {
  const { labelled, text: color, back } = looks.find((l) => l.value === view.look)!
  const { rows, good, text } = describeLook(view)
  return (
    <Lab
      title="申し込みフォームの見た目と検査の結果"
      icon={Eye}
      badge="実行記録"
      options={<Choice label="フォーム" options={looks} value={view.look} onChange={(look) => select({ ...view, look })} />}
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <div className="look-check">
        <div className="look-screen">
          <strong>夜の天体観測会</strong>
          <div>
            {labelled && <label htmlFor="look-name">名前</label>}
            <input
              id="look-name"
              autoComplete="off"
              aria-label={labelled ? undefined : '名前'}
              placeholder={labelled ? undefined : '名前'}
              value={view.name}
              onChange={(e) => select({ ...view, name: e.target.value })}
            />
            <span aria-hidden style={{ color, background: back }}>
              申し込む
            </span>
          </div>
          <small>入力欄に架空の名前を入れて、見え方の違いを確かめられます。</small>
        </div>
        <Verdicts label="テストの結果と、画面を見て分かること" columns={['確認すること', '結果']} rows={rows} />
      </div>
      <p className="lab-note">2つのテストは実行した記録です。フォームは、実行したアプリと同じ色と文字で再現しています。</p>
    </Lab>
  )
}
