import { Bot, CalendarPlus, ChartColumn, PackageMinus, PackagePlus, PackageSearch, Scale } from 'lucide-react'
import { Choice } from '../../components/controls'
import { CodeBlock } from '../../components/code'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { Verdicts } from '../waiting/parts'
import {
  bodyOf,
  builders,
  candidates,
  copiesOf,
  describeFile,
  describeGem,
  describeInquiry,
  describeRemoval,
  describeUpdate,
  describeUse,
  drafts,
  dutiesOf,
  gemTable,
  installSwapped,
  letters,
  locks,
  makers,
  openFile,
  readInquiry,
  releasesOf,
  removals,
  runUpdate,
  tryRemoval,
  uses,
  waits,
  type Builder,
  type Candidate,
  type Draft,
  type Letter,
  type Lock,
  type Maker,
  type Removal,
  type Use,
  type Wait,
} from '../../labs/design/gemChoice'
import './gemChoice.css'

export function CalendarLab({ builder, draft, select }: { builder: Builder; draft: Draft; select: (b: Builder, d: Draft) => void }) {
  return (
    <Lab
      title="参加者のカレンダーに表示される予定"
      icon={CalendarPlus}
      badge="実行記録"
      options={
        <>
          <Choice label="書き方" options={builders} value={builder} onChange={(v) => select(v, draft)} />
          <Choice label="コード" options={drafts} value={draft} onChange={(v) => select(builder, v)} />
        </>
      }
      tone={openFile(builder, draft).every((s) => s.fit) ? 'good' : 'bad'}
      result={describeFile(builder, draft)}
    >
      <div className="agenda">
        {openFile(builder, draft).map(({ label, entries, fit }) => (
          <section key={label} className={fit ? undefined : 'off'}>
            <h3>{label}</h3>
            <ul>
              {entries.map((e, i) => (
                <li key={i}>
                  <b>{e.time}</b>
                  <span>{e.title}</span>
                  {e.called_off && <em>中止</em>}
                  {e.note.map((line) => (
                    <small key={line}>{line}</small>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Lab>
  )
}

export function CandidateLab({ name, select }: { name: Candidate; select: (v: Candidate) => void }) {
  return (
    <Lab
      title="RubyGems.orgで分かること"
      icon={ChartColumn}
      badge="実行記録"
      options={<Choice label="候補のgem" options={candidates} value={name} onChange={select} />}
      result={describeGem(name)}
    >
      <figure className="yearly">
        <figcaption>その年に公開したバージョンの数</figcaption>
        <ol>
          {releasesOf(name).map(({ year, count }) => (
            <li key={year}>
              <b>{count || ''}</b>
              <i style={{ height: count * 5 }} />
              <span>
                <span className="visually-hidden">20</span>
                {String(year).slice(2)}
              </span>
            </li>
          ))}
        </ol>
      </figure>
      <Rows label={`${name}の公開情報`} columns={['項目', '2026年12月25日の値']} rows={gemTable(name)} />
    </Lab>
  )
}

export function UpdateLab({ maker, wait, select }: { maker: Maker; wait: Wait; select: (m: Maker, w: Wait) => void }) {
  const { versions, console, check } = runUpdate(maker, wait)
  return (
    <Lab
      title="name_badgeを更新する"
      icon={PackagePlus}
      badge="実行記録"
      options={
        <>
          <Choice label="1.4.1を公開した人" options={makers} value={maker} onChange={(v) => select(v, wait)} />
          <Choice label="更新のしかた" options={waits} value={wait} onChange={(v) => select(maker, v)} />
        </>
      }
      tone={check.fit ? 'good' : 'bad'}
      result={describeUpdate(maker, wait)}
    >
      <ol className="gem-versions">
        {versions.map((v) => (
          <li key={v.version} className={v.chosen ? 'chosen' : undefined}>
            <b>{v.version}</b>
            <span>{v.note}</span>
            {v.chosen && <em>更新した後のアプリで使う</em>}
          </li>
        ))}
      </ol>
      <CodeBlock title="コマンドと出力（一部）" lang="txt" code={console} />
      <Verdicts label="更新した結果" columns={['確認したこと', '結果']} rows={[{ cells: [check.name, check.outcome], fit: check.fit }]} />
    </Lab>
  )
}

export function ChecksumLab({ lock, select }: { lock: Lock; select: (v: Lock) => void }) {
  const { ran, console, result } = installSwapped(lock)
  return (
    <Lab
      title="中身を入れ替えた1.4.0をインストールする"
      icon={PackageSearch}
      badge="実行記録"
      options={<Choice label="Gemfile.lockのCHECKSUMS" options={locks} value={lock} onChange={select} />}
      tone={ran ? 'bad' : 'good'}
      result={result}
    >
      <CodeBlock title="コマンドと出力" lang="txt" code={console} />
    </Lab>
  )
}

export function LicenseLab({ use, select }: { use: Use; select: (v: Use) => void }) {
  return (
    <Lab
      title="使い方で変わるライセンスの条件"
      icon={Scale}
      badge="架空の事例"
      options={<Choice label="使い方" options={uses} value={use} onChange={select} />}
      result={describeUse(use)}
    >
      <ol className="copies">
        {copiesOf[use].map(({ place, holds, by }) => (
          <li key={place}>
            {by && <small>{by}　→</small>}
            <div>
              <b>{place}</b>
              {holds.map((h) => (
                <span key={h}>{h}</span>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <table className="duties" aria-label="ライセンスごとにすること">
        <thead>
          <tr>
            {['ライセンス', '予約サービスのgem', 'この使い方ですること'].map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dutiesOf(use).map(({ name, count, todo, needed }) => (
            <tr key={name} className={needed ? 'on' : undefined}>
              <td>{name}</td>
              <td>{count}個</td>
              <td>{todo}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}

export function InquiryLab({ draft, letter, select }: { draft: Draft; letter: Letter; select: (d: Draft, l: Letter) => void }) {
  const { sent, rows } = readInquiry(draft, letter)
  return (
    <Lab
      title="主催者に届いた問い合わせを要約する"
      icon={Bot}
      badge="実行記録"
      options={
        <>
          <Choice label="コード" options={drafts} value={draft} onChange={(v) => select(v, letter)} />
          <Choice label="場面" options={letters} value={letter} onChange={(v) => select(draft, v)} />
        </>
      }
      tone={rows.every((r) => r.fit) ? 'good' : 'bad'}
      result={describeInquiry(draft, letter)}
    >
      <dl className="inquiry-text">
        <div>
          <dt>届いた本文</dt>
          <dd>{bodyOf(letter)}</dd>
        </div>
        <div>
          <dt>外部のサービスに送った本文</dt>
          <dd>{sent}</dd>
        </div>
      </dl>
      <Verdicts label="要約した結果" columns={['確認したこと', '結果']} rows={rows.map(({ name, outcome, fit }) => ({ cells: [name, outcome], fit }))} />
    </Lab>
  )
}

export function RemovalLab({ state, select }: { state: Removal; select: (v: Removal) => void }) {
  const { screens, left } = tryRemoval(state)
  return (
    <Lab
      title="貸し出しのアプリからDraperを消す"
      icon={PackageMinus}
      badge="実行記録"
      options={<Choice label="進め方" options={removals} value={state} onChange={select} />}
      tone={screens.every((s) => s.fit) ? 'good' : 'bad'}
      result={describeRemoval(state)}
    >
      <Verdicts label="3つの画面の仕様化テスト" columns={['画面', '結果']} rows={screens.map(({ name, outcome, fit }) => ({ cells: [name, outcome], fit }))} />
      <div className="found-lines">
        <CodeBlock title="git grep -inE 'draper|decorat' の結果" lang="txt" code={left.join('\n') || '（見つからない）'} />
      </div>
    </Lab>
  )
}
