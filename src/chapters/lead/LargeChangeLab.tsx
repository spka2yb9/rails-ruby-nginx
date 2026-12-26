import { GitPullRequest, Split } from 'lucide-react'
import { breakable } from '../../components/breakable'
import { CodeBlock, type Lang } from '../../components/code'
import { Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import { dateName } from '../../labs/lead/calendar'
import { classDay, groups, looks, opened, splitChange, turnNames, wayNames, type Look, type Turn, type Way } from '../../labs/lead/largeChange'
import { SpecBoard } from '../windows/parts'
import { Schedule } from './parts'
import migration from '../../../examples/large_change/survey/db/migrate/20270810090000_create_survey_answers.rb?raw'
import invite from '../../../examples/large_change/survey/app/views/survey_mailer/invite.html.erb?raw'
import answers from '../../../examples/large_change/survey/app/controllers/survey_answers_controller.rb?raw'
import surveys from '../../../examples/large_change/survey/app/controllers/host/surveys_controller.rb?raw'

const code: Partial<Record<Look, [title: string, lang: Lang, code: string][]>> = {
  table: [['db/migrate/20270810090000_create_survey_answers.rb', 'rb', migration]],
  url: [
    ['app/views/survey_mailer/invite.html.erb', 'erb', invite],
    ['app/controllers/survey_answers_controller.rb（一部）', 'rb', /^ {2}def set_reservation.*?^ {2}end$/ms.exec(answers)![0].replace(/^ {2}/gm, '')],
  ],
  access: [['app/controllers/host/surveys_controller.rb', 'rb', surveys]],
}
const lookOptions = (Object.keys(looks) as Look[]).map((value) => ({ value, label: looks[value].name }))

export function InspectLab({ look, select }: { look: Look; select: (look: Look) => void }) {
  const got = looks[look]
  return (
    <Lab
      title="届いた差分を5つの観点で調べる"
      icon={GitPullRequest}
      badge="実行記録"
      options={<Choice label="調べること" options={lookOptions} value={look} onChange={select} />}
      tone={look === 'files' ? undefined : 'bad'}
      result={got.result}
    >
      {look === 'files' && (
        <Rows
          label="変更の内容ごとに分けたファイル"
          columns={['変更の内容', 'ファイル', '追加した行']}
          rows={groups.map((g) => [
            g.name,
            <ul key={g.name} className="file-names">
              {g.names.map((n) => (
                <li key={n}>
                  <code>{breakable(n)}</code>
                </li>
              ))}
            </ul>,
            `${g.added}行`,
          ])}
        />
      )}
      {code[look]?.map(([title, lang, text]) => (
        <CodeBlock key={title} title={title} lang={lang} code={text} />
      ))}
      {got.tests.length > 0 && <SpecBoard label="RSpecの結果" groups={got.tests} />}
    </Lab>
  )
}

const optionsOf = <T extends string>(names: Record<T, string>) => (Object.keys(names) as T[]).map((value) => ({ value, label: names[value] }))
export function SplitLab({ way, turn, select }: { way: Way; turn: Turn; select: (way: Way, turn: Turn) => void }) {
  const got = splitChange(way, turn)
  return (
    <Lab
      title="分け方を変えて、マージできる日を比べる"
      icon={Split}
      badge="シミュレーション"
      options={
        <>
          <Choice label="プルリクエスト" options={optionsOf(wayNames)} value={way} onChange={(v) => select(v, turn)} />
          <Choice label="起きたこと" options={optionsOf(turnNames)} value={turn} onChange={(v) => select(way, v)} />
        </>
      }
      tone={got.good ? 'good' : 'bad'}
      result={got.result}
    >
      <Schedule
        label="レビューを頼んでからマージするまで"
        from={opened}
        to="2027-08-20"
        mark={{ date: classDay, name: '17日10時のデプロイ' }}
        rows={got.rows.map((r) => ({
          name: r.title,
          periods: [
            {
              name: r.waits ? 'デザインの確認を待つ' : r.needed ? '17日の送信に使う' : '17日の送信には使わない',
              from: opened,
              to: r.merged,
              tone: r.waits ? 3 : r.needed ? 1 : 0,
            },
          ],
          note: `${dateName(r.merged)}にマージ${r.back ? '、17日に取り消し' : ''}（ファイル${r.files}個、追加${r.added}行、テスト${r.tests}件）`,
        }))}
      />
    </Lab>
  )
}
