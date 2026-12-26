import { useState } from 'react'
import { practice, readRoute } from '../book'
import { keep, recall } from '../progress'
import { skills } from '../skills'

const steps = [
  ['start', '例で学ぶ'],
  ['use', '条件を増やす'],
  ['decide', '判断する'],
  ['practice', '演習'],
] as const

/** シニアエンジニアの仕事と学ぶ節の一覧。説明できるようになった仕事に、自分でチェックを付ける。 */
export function SkillList({ close }: { close: () => void }) {
  const [done, setDone] = useState(() => new Set((recall('skills') ?? '').split('\n').filter(Boolean)))
  const toggle = (name: string) => {
    const next = new Set(done)
    if (!next.delete(name)) next.add(name)
    setDone(next)
    keep('skills', [...next].join('\n'))
  }
  const total = skills.reduce((n, g) => n + g.items.length, 0)
  return (
    <>
      <p>
        シニアエンジニアに任される仕事と、それぞれを学ぶ節です。右端の「演習」では、同じ仕事を別の業務で試せます。各行に書いたことを自分の言葉で説明できるようになったら、チェックを付けてください。今は
        {total}項目のうち{done.size}項目にチェックが付いています。
      </p>
      {skills.map(({ group, items }) => (
        <section key={group} className="skills">
          <h3>{group}</h3>
          {items.map((s) => (
            <div key={s.name}>
              <label>
                <input type="checkbox" checked={done.has(s.name)} onChange={() => toggle(s.name)} />
                {s.name}
              </label>
              <p>{s.can}</p>
              <span>
                {steps.map(([key, label]) => {
                  const { lesson, tab } = readRoute('#/' + s[key])
                  return (
                    <a key={key} href={'#/' + s[key]} title={lesson.title + '　' + lesson.sections[tab]} onClick={close}>
                      <small>{label}</small>
                      {practice(lesson) ? `第${lesson.id.slice(1)}部` : `${lesson.id}章 ${tab + 1}節`}
                    </a>
                  )
                })}
              </span>
            </div>
          ))}
        </section>
      ))}
    </>
  )
}
