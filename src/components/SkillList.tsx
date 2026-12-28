import { practice, readRoute } from '../book'
import { markSkill, useSkills } from '../progress'
import { skills } from '../skills'

const steps = [
  ['start', '例で学ぶ'],
  ['use', '条件を増やす'],
  ['decide', '判断する'],
  ['practice', '演習'],
] as const

/** シニアエンジニアの仕事と学ぶ節の一覧。説明できるようになった仕事に、自分でチェックを付ける。 */
export function SkillList({ close }: { close: () => void }) {
  const done = useSkills()
  const all = skills.flatMap((g) => g.items)
  return (
    <>
      <p>
        シニアエンジニアに任される仕事と、それぞれを学ぶ節です。右端の「演習」では、同じ仕事を別の業務で試せます。各行に書いたことを自分の言葉で説明できるようになったら、チェックを付けてください。今は
        {all.length}項目のうち{all.filter((s) => done.has(s.name)).length}項目にチェックが付いています。
      </p>
      {skills.map(({ group, items }) => (
        <section key={group} className="skills">
          <h3>{group}</h3>
          {items.map((s) => (
            <div key={s.name}>
              <label>
                <input type="checkbox" checked={done.has(s.name)} onChange={(e) => markSkill(s.name, e.target.checked)} />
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
