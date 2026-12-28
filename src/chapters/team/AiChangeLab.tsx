import { Bot, ChartColumn, FileSearch, MessageSquareCode, ShieldAlert } from 'lucide-react'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Check, Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  agent,
  aiData,
  allItems,
  effect,
  givens,
  items,
  look,
  looks,
  measures,
  oneLine,
  remarks,
  request,
  review,
  type Allow,
  type Given,
  type Item,
  type Look,
  type Measure,
  type Reach,
  type Secrets,
  type Size,
  type Version,
} from '../../labs/team/aiChange'
import { CodeLines, Thread } from '../lead/parts'
import { Verdicts } from '../waiting/parts'
import { PatchView, SpecBoard } from '../windows/parts'
import './team.css'

const choices = <T extends string>(names: Record<T, string>) => (Object.keys(names) as T[]).map((value) => ({ value, label: names[value] }))

export function AskLab({ on, select }: { on: readonly Item[]; select: (on: Item[]) => void }) {
  const got = request(on)
  return (
    <Lab
      title="依頼文に書く項目を変えて、差分とテストの結果を見る"
      icon={Bot}
      badge="実行記録"
      options={allItems.map((id) => (
        <Check key={id} label={items[id].name} checked={on.includes(id)} onChange={(v) => select(allItems.filter((x) => (x === id ? v : on.includes(x))))} />
      ))}
      tone={got.failed ? 'bad' : 'good'}
      result={got.result}
    >
      <div className="ask-pair ask-code">
        <div className="adr" role="group" aria-label="依頼文">
          <h3>AIに渡した依頼文</h3>
          <p>{oneLine}</p>
          {allItems
            .filter((id) => on.includes(id))
            .map((id) => (
              <section key={id}>
                <h4>{items[id].name}</h4>
                <p>{items[id].text}</p>
              </section>
            ))}
        </div>
        <div>
          <CodeLines label={`出力された app/helpers/events_helper.rb${got.code.some((l) => l.state) ? '（色の付いた行は、項目を足して変わった行）' : ''}`} lines={got.code} />
        </div>
      </div>
      <SpecBoard
        label="RSpecの結果"
        groups={[
          { title: 'AIが書いたテスト', examples: got.own },
          { title: '先輩が足したテスト', examples: got.checks },
        ]}
      />
      <p>
        変更したファイルは{got.files.length}個、イベントを20件表示したときのSQLは{got.sql}回です。
      </p>
      <p className="lab-note">依頼文と差分は、説明のために教材で作った例です。生成AIの出力ではありません。テストとSQLは、差分ごとに実行した結果です。</p>
    </Lab>
  )
}

const versions: Record<Version, string> = { first: '最初の差分', last: '直した差分' }
export function LookLab({ way, version, select }: { way: Look; version: Version; select: (way: Look, version: Version) => void }) {
  const got = look(way, version)
  const [day13, day16] = got.pages
  return (
    <Lab
      title="テストが成功した差分を、5つの方法で確認する"
      icon={FileSearch}
      badge="実行記録"
      options={
        <>
          <Choice label="確認の方法" options={choices(looks)} value={way} onChange={(v) => select(v, version)} />
          <Choice label="確認する差分" options={choices(versions)} value={version} onChange={(v) => select(way, v)} />
        </>
      }
      tone={got.bad ? 'bad' : version === 'last' ? 'good' : undefined}
      result={got.result}
    >
      {way === 'files' ? (
        <>
          <Verdicts
            label="変更したファイル"
            columns={['ファイル', '追加', '削除', '依頼との関係']}
            rows={got.files.map((f) => ({ cells: [<code key="file">{f.file}</code>, `${f.added}行`, `${f.removed}行`, f.asked ? '残席の表示' : '頼んでいない'], fit: f.asked }))}
          />
          {version === 'first' && (
            <>
              <PatchView patch={got.patch.slice(got.patch.indexOf('diff --git a/app/helpers/reservations_helper.rb'), got.patch.indexOf('diff --git a/app/views'))} paths={{}} />
              <Rows label="マイページの表示" columns={['マイページの表示（変更前）', 'マイページの表示（変更後）']} rows={[[got.labels.before, got.labels.after]]} />
            </>
          )}
        </>
      ) : way === 'expected' ? (
        <Verdicts label="テストの期待値" columns={['定員3人のイベント', 'AIが書いたテストの期待値', '仕様から計算した値']} rows={got.expectations} />
      ) : way === 'methods' ? (
        <div className="ask-pair">
          <div>
            <CodeLines label="「待っている人の数を表示する」のテスト" lines={got.waiting} />
          </div>
          <Verdicts
            label="メソッドの有無"
            columns={['Railsコンソールで実行した式', '結果']}
            rows={got.methods.map(([name, has]) => ({ cells: [<code key="call">{`Event.new.respond_to?(:${name})`}</code>, <code key="value">{String(has)}</code>], fit: has || version === 'last' }))}
          />
        </div>
      ) : way === 'page' ? (
        <div className="ask-pair">
          {[day13, day16].map((page, i) => (
            <div key={i}>
              <p className="lab-note">{i ? '8月16日 15時（夜の天体観測会で席の案内を有効にした後）' : '8月13日 15時'}</p>
              {'error' in page ? (
                <ul className="failures" aria-label="一覧を開いた結果">
                  <li>
                    一覧を表示できませんでした。<code>{page.error}</code>
                  </li>
                </ul>
              ) : (
                <Rows label="主催するイベント" columns={['開催日', 'イベント', '残席']} rows={page.rows} />
              )}
            </div>
          ))}
        </div>
      ) : (
        <Rows
          label="gemの検索"
          columns={['コマンド', '出力']}
          rows={Object.entries(aiData.gems).map(([name, output]) => [`gem search --remote --exact ${name}`, output || '（何も出力されない）'])}
        />
      )}
      <div className="found">
        <table className="verdicts" aria-label="この確認で見つかる問題">
          <thead>
            <tr>
              <th>最初の差分にあった問題</th>
              <th>{version === 'first' ? 'この確認で見つかること' : '直した差分での結果'}</th>
            </tr>
          </thead>
          <tbody>
            {got.problems.map(({ cells: [name, text], hit }) => (
              <tr key={name} className={hit ? 'hit' : undefined}>
                <td>{name}</td>
                <td>{version === 'first' ? text : '残っていない'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

const allows: Record<Allow, string> = { all: '確認なしで実行', each: '1つずつ確認', list: '読み取りとテスト以外は確認' }
const secretNames: Record<Secrets, string> = { real: '本番の値もある', dev: '開発用の値だけ' }
const reaches: Record<Reach, string> = { open: '制限しない', limited: '許可した宛先だけ' }
export function AgentLab({ allow, secrets, reach, select }: { allow: Allow; secrets: Secrets; reach: Reach; select: (allow: Allow, secrets: Secrets, reach: Reach) => void }) {
  const got = agent(allow, secrets, reach)
  return (
    <Lab
      title="説明文に混ざった命令文を、エージェントが読み込む"
      icon={ShieldAlert}
      badge="シミュレーション"
      options={
        <>
          <Choice label="コマンドの実行" options={choices(allows)} value={allow} onChange={(v) => select(v, secrets, reach)} />
          <Choice label="PCの環境変数" options={choices(secretNames)} value={secrets} onChange={(v) => select(allow, v, reach)} />
          <Choice label="通信できる宛先" options={choices(reaches)} value={reach} onChange={(v) => select(allow, secrets, v)} />
        </>
      }
      tone={got.tone}
      result={got.result}
    >
      <Journey id={[allow, secrets, reach].join()} names={['担当A', 'エージェント（担当AのPC）', '外部のサーバー']} beats={got.beats} start="担当Aがエージェントに作業を頼みます。">
        {(_, end) => end && <Verdicts label="外部へ送信される値" columns={['コマンドを実行する前', '外部へ送信される値', '送信された後にすること']} rows={got.rows} />}
      </Journey>
      <p className="lab-note">特定の製品の動作ではなく、実行の権限を比べるための架空の事例です。</p>
    </Lab>
  )
}

export function ReviewLab({ given, at, select }: { given: Given; at: number; select: (given: Given, at: number) => void }) {
  const got = review(given, at)
  return (
    <Lab
      title="AIの指摘を1件ずつ確かめる"
      icon={MessageSquareCode}
      badge="実行記録"
      options={
        <>
          <Choice label="AIに渡したもの" options={choices(givens)} value={given} onChange={(v) => select(v, 0)} />
          <Choice label="確かめる指摘" options={remarks[given].map((r, i) => ({ value: String(i), label: r.name }))} value={String(at)} onChange={(v) => select(given, Number(v))} />
        </>
      }
      tone={given === 'spec' ? 'good' : undefined}
      result={got.result}
    >
      <div className="ask-pair ask-code">
        <Thread
          label="指摘と、担当Aの判断"
          posts={[
            { who: 'AIのレビュー', text: got.text },
            { who: '担当Aの判断', text: got.reply },
          ]}
        />
        <div>
          <CodeLines label={`${got.file}（色の付いた行は、指摘された行）`} lines={got.code} />
        </div>
      </div>
      <Rows label="確かめた結果" columns={['確かめた方法', '結果']} rows={got.checked} />
      <div className="found">
        <table className="verdicts" aria-label="AIが指摘した問題">
          <thead>
            <tr>
              <th>最初の差分にあった問題</th>
              <th>AIのレビュー</th>
            </tr>
          </thead>
          <tbody>
            {got.found.map(({ name, hit }) => (
              <tr key={name} className={hit ? 'hit' : undefined}>
                <td>{name}</td>
                <td>{hit ? '指摘した' : '指摘しなかった'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="lab-note">指摘と担当Aの判断は、説明のために教材で作った例です。生成AIの出力ではありません。確かめた結果は実行した記録です。</p>
    </Lab>
  )
}

const sizes: Record<Size, string> = { all: 'すべて', small: '200行未満', large: '200行以上' }
const measureOptions = (Object.keys(measures) as Measure[]).map((value) => ({ value, label: measures[value].name }))
export function EffectLab({ measure, size, select }: { measure: Measure; size: Size; select: (measure: Measure, size: Size) => void }) {
  const got = effect(measure, size)
  return (
    <Lab
      title="AIを使う前と後の4週間を比べる"
      icon={ChartColumn}
      badge="架空の事例"
      options={
        <>
          <Choice label="見る数字" options={measureOptions} value={measure} onChange={(v) => select(v, size)} />
          <Choice label="使い始めた後の対象" options={choices(sizes)} value={size} onChange={(v) => select(measure, v)} />
        </>
      }
      result={got.result}
    >
      <Bars
        label={got.name}
        unit={got.unit}
        rows={[
          { label: '使う前', parts: [{ name: got.name, value: got.before }] },
          { label: '使い始めた後', parts: [{ name: got.name, value: got.after, tone: 1 }] },
        ]}
      />
      <Rows
        label="使い始めた後のプルリクエスト"
        columns={['使い始めた後の変更', '行数', '依頼からマージまで', 'レビュー', 'マージ後の修正']}
        rows={got.list.map((p) => [p.name, `${p.lines}行`, `${p.days}日`, `${p.review}分`, `${p.fixes}回`])}
      />
      <p className="lab-note">数字は架空の例です。日数は営業日で数え、短い順に並べたときの真ん中の値（中央値）を使います。</p>
    </Lab>
  )
}
