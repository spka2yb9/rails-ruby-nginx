import { ListChecks, PackageCheck, Scale, Stamp } from 'lucide-react'
import { Journey, Lab } from '../../components/Lab'
import { Check, Choice } from '../../components/controls'
import { CodeBlock } from '../../components/code'
import { Rows } from '../../components/Workshop'
import { lessons } from '../../book'
import {
  approve,
  domainNames,
  domains,
  guard,
  guardAll,
  inspections,
  order,
  plan,
  traits,
  type Domain,
  type Guard,
  type Order,
  type Request,
  type Trait,
  type Way,
} from '../../labs/lead/domains'
import { Trail } from '../notices/parts'
import { Verdicts } from '../waiting/parts'
import { CodeLines } from './parts'

const orders: { value: Order; label: string }[] = [
  { value: 'last', label: '残り1個に注文が2件届く' },
  { value: 'cross', label: '2件の注文で、2つの商品の順番が逆になる' },
  { value: 'again', label: '同じ人が翌日にもう1個注文する' },
  { value: 'twice', label: '同じ注文が2回届く' },
  { value: 'count', label: '倉庫で数えると1個足りない' },
]
export function StockLab({ way, scene, select }: { way: Way; scene: Order; select: (way: Way, scene: Order) => void }) {
  const got = order(way, scene)
  return (
    <Lab
      title="注文に在庫を引き当てる"
      icon={PackageCheck}
      badge="実行記録"
      options={
        <>
          <Choice label="起きたこと" options={orders} value={scene} onChange={(v) => select(way, v)} />
          <Choice
            label="通販サイトのコード"
            options={[
              { value: 'like_booking', label: '予約サービスと同じ方法' },
              { value: 'adapted', label: '在庫に合わせて変更' },
            ]}
            value={way}
            onChange={(v) => select(v, scene)}
          />
        </>
      }
      tone={got.good ? 'good' : 'bad'}
      result={got.result}
    >
      <Journey id={way + scene} names={got.names} beats={got.beats} start={got.start}>
        {(_, end) =>
          end && (
            <>
              <Rows label="終わった後の在庫" columns={['商品', '倉庫にある個数（on_hand）', '引き当て済みの個数（allocated）', '販売できる個数']} rows={got.products} />
              <Rows label="終わった後の注文" columns={['注文', '注文した人', '商品', '状態']} rows={got.orders} />
            </>
          )
        }
      </Journey>
    </Lab>
  )
}

const requests: { value: Request; label: string }[] = [
  { value: 'race', label: '承認と差し戻しが同時に届く' },
  { value: 'edited', label: '課長が画面を開いた後で、金額が変わる' },
  { value: 'later', label: '承認された後で、金額が変わる' },
  { value: 'overdue', label: '期限が過ぎても返事がない' },
]
export function ApprovalLab({ way, scene, select }: { way: Way; scene: Request; select: (way: Way, scene: Request) => void }) {
  const got = approve(way, scene)
  return (
    <Lab
      title="申請から支払いまで"
      icon={Stamp}
      badge="実行記録"
      options={
        <>
          <Choice label="起きたこと" options={requests} value={scene} onChange={(v) => select(way, v)} />
          <Choice
            label="経費申請のコード"
            options={[
              { value: 'like_booking', label: '予約サービスと同じ方法' },
              { value: 'adapted', label: '承認に合わせて変更' },
            ]}
            value={way}
            onChange={(v) => select(v, scene)}
          />
        </>
      }
      tone={got.good ? 'good' : 'bad'}
      result={got.result}
    >
      <Trail label="1件の申請に行った操作" stops={got.stops} />
      <Rows label="承認と支払い" columns={['承認する人が画面で見た金額', '承認の記録', '支払った金額']} rows={got.rows} />
    </Lab>
  )
}

const guards: { value: Guard; label: string }[] = [
  { value: 'none', label: '確認してから保存する' },
  { value: 'lock', label: '行をロックしてから確認する' },
  { value: 'version', label: '確認したときの lock_version と比べる' },
]
export function GuardLab({ way, domain, select }: { way: Guard; domain: Domain; select: (way: Guard, domain: Domain) => void }) {
  const all = guardAll(way)
  const got = guard(domain, way)
  return (
    <Lab
      title="3つの業務で、2つの操作を重ねる"
      icon={Scale}
      badge="実行記録"
      options={
        <>
          <Choice label="保存する前の確認" options={guards} value={way} onChange={(v) => select(v, domain)} />
          <Choice label="SQLを表示する業務" options={domains.map((value) => ({ value, label: domainNames[value] }))} value={domain} onChange={(v) => select(way, v)} />
        </>
      }
      tone={all.rows.every((r) => r.fit) ? 'good' : 'bad'}
      result={all.result}
    >
      <Verdicts label="3つの業務の結果" columns={['業務', '守る条件', '2つの操作が終わった後']} rows={all.rows} />
      <Journey id={way + domain} names={got.names} beats={got.beats} start={got.start} />
    </Lab>
  )
}

const sectionOf = (path: string) => {
  const [id, tab] = path.split('/')
  return `第${id}章「${lessons.find((l) => l.id === id)!.sections[Number(tab)]}」`
}
export const SectionLink = ({ to }: { to: string }) => <a href={'#/' + to}>{sectionOf(to)}</a>

export function InspectLab({ chosen, choose }: { chosen: Trait[]; choose: (chosen: Trait[]) => void }) {
  const got = plan(chosen)
  return (
    <Lab
      title="調べる機能の性質を選ぶ"
      icon={ListChecks}
      badge="実行記録"
      options={traits.map((t) => (
        <Check key={t} label={inspections[t].trait} checked={chosen.includes(t)} onChange={(on) => choose(on ? [...chosen, t] : chosen.filter((c) => c !== t))} />
      ))}
      result={got.result}
    >
      {got.picked.map((p) => (
        <section key={p.trait} className="inspection">
          <h3>{p.look}</h3>
          <CodeBlock title={p.title} lang={p.lang} code={p.code} />
          {p.table && <Rows {...p.table} />}
          {p.output && <CodeLines label="予約サービスのコードで実行した結果" lines={p.output.map((text) => ({ text }))} />}
          <p>{p.read}</p>
          <p>
            読み直す節：
            {p.links.map((to, i) => (
              <span key={to}>
                {i > 0 && '、'}
                <SectionLink to={to} />
              </span>
            ))}
          </p>
        </section>
      ))}
    </Lab>
  )
}
