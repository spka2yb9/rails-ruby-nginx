import { Smartphone } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { StepNav } from '../../components/Steps'
import { Spans } from '../waiting/parts'
import { judgeDisplay, kb, largestOf, momentsOf, openings, photos, sceneOf, seconds, type Moment, type Opening, type Photo } from '../../labs/measure/display'
import './display.css'

export interface DisplayView {
  photo: Photo
  opening: Opening
  /** 画面が変わる順番の何番目を表示するか */
  step: number
}

/** 記録した時刻の画面の見本。390ピクセルの幅を0.6倍で表示する。 */
function Phone({ shown, spaced, received }: Moment) {
  return (
    <div className="page-phone" aria-hidden>
      {shown && (
        <>
          <p className="page-site">イベントの予約</p>
          <div className="page-body">
            <b>夜の天体観測会</b>
            {spaced && <i style={{ clipPath: `inset(0 0 ${100 - received * 100}% 0)` }} />}
            <p>8月20日（金）19:00〜21:00　森の展望台</p>
            <p>望遠鏡で月と土星を見ます。初めての方には、解説員が使い方を説明します。</p>
            <strong>申し込む</strong>
            <span>会場までの地図を見る</span>
            <b>これから開くイベント</b>
            <p>天体観測会　8月21日　市民センター</p>
          </div>
        </>
      )}
    </div>
  )
}

export function DisplayLab({ view, select }: { view: DisplayView; select: (view: DisplayView) => void }) {
  const { photo, opening } = view
  const scene = sceneOf(photo, opening)
  const moments = momentsOf(photo, opening)
  const step = Math.min(view.step, moments.length - 1)
  const now = moments[step]
  const { ok, result } = judgeDisplay(photo, opening)
  const end = Math.ceil(Math.max(largestOf(photo, opening), scene.photo.to) / 200) * 200
  const bar = (name: string, part: { from: number; to: number; sent: number }, tone: 0 | 1 | 2) => ({
    name: part.sent ? `${name}　${kb(part.sent)}` : name,
    spans: part.to > part.from ? [{ name: '受信', ...part, tone }] : [],
    empty: 'ブラウザに保存されているので、受信しない',
  })
  return (
    <Lab
      title="募集ページが表示されるまで"
      icon={Smartphone}
      badge="実行記録"
      options={
        <>
          <Choice label="写真と設定" options={photos} value={photo} onChange={(v) => select({ photo: v, opening, step: 1 })} />
          <Choice label="開き方" options={openings} value={opening} onChange={(v) => select({ photo, opening: v, step: 1 })} />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={result}
    >
      <div className="page-load">
        <Phone {...now} />
        <div>
          <p className="page-now" role="status">
            {seconds(now.at)}　{now.label}
            {now.shown && now.received < 1 && now.received > 0 && `（写真は${Math.round(now.received * 100)}%まで受信）`}
          </p>
          <StepNav at={step} last={moments.length - 1} move={(to) => select({ ...view, step: to })} />
          <Spans
            label="受信した時間とデータの大きさ"
            rows={[bar('HTML', scene.html, 0), bar('CSS', scene.css, 1), bar('写真', scene.photo, 2)]}
            end={end}
            now={now.at}
          />
          <Rows
            label="表示の指標"
            columns={['最初の表示', '一番大きい要素の表示', '画面のずれ']}
            rows={[[seconds(scene.paint), seconds(largestOf(photo, opening)), String(scene.shift)]]}
          />
        </div>
      </div>
    </Lab>
  )
}
