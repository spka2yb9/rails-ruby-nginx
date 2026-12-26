import { describe, expect, it } from 'vitest'
import {
  counts,
  cronData,
  cronResult,
  engines,
  noticeRows,
  orders,
  pickCron,
  pickPlan,
  pickRerun,
  pickScene,
  pickServers,
  pickTask,
  planResult,
  recurringData,
  reminderData,
  rerunResult,
  reruns,
  records,
  sceneResult,
  scenes,
  scheduleRows,
  serverBeats,
  serverResult,
  stops,
  surroundings,
  taskResult,
  ways,
  writings,
  commands,
} from '../src/labs/schedule/reminders'
import { jobCell, jobChanges, jobDays, jobResult, jobsData, jobWays, pickJob } from '../src/labs/schedule/jobs'
import { prose } from './ruby'

const text = prose('src/chapters/schedule/Reminders.tsx')

describe('第59章　リマインドメールを定期実行で送る', () => {
  it('descは一覧に、:environmentは起動に、例外は終了ステータスに影響する', () => {
    const statuses = (writing: (typeof writings)[number]['value']) => orders.map(({ value }) => pickTask(writing, value).status)
    expect(Object.fromEntries(writings.map(({ value }) => [value, statuses(value)]))).toEqual({
      written: [0, 0, 1, 0],
      without_desc: [0, 0, 1, 0],
      without_environment: [1, 1, 1, 0],
      rescued: [0, 0, 0, 0],
    })
    expect(pickTask('written', 'plain').output).toBe('2027-08-21 対象3人')
    expect(text).toContain('「2027-08-21 対象3人」と表示されました')
    expect(pickTask('without_desc', 'list').output).toBe('')
    expect(pickTask('without_environment', 'plain').output).toContain('uninitialized constant EventReminder')
    expect(pickTask('rescued', 'wrong').output).toContain('失敗しました')
    expect(taskResult('rescued', 'wrong')).toEqual({ good: false, text: '失敗したのに、終了ステータスは0です。' })
    expect(taskResult('written', 'wrong').good).toBe(false)
    expect(taskResult('without_desc', 'plain').good).toBe(true)
  })

  it('cronでは作業ディレクトリ、PATH、環境変数の順にエラーになり、env -i でも同じ結果になる', () => {
    const statuses = (place: 'terminal' | 'cron_runs' | 'rehearsal') => commands.map(({ value }) => cronData[place][value].status)
    expect(statuses('terminal')).toEqual([0, 0, 0, 0])
    expect(statuses('cron_runs')).toEqual([127, 127, 1, 0])
    expect(statuses('rehearsal')).toEqual(statuses('cron_runs'))
    expect(text).toContain('終了ステータスはどれもcronと同じでした')
    expect(pickCron('cron_runs', 'as_is').output).toContain('bin/rails: not found')
    expect(pickCron('cron_runs', 'cd').output).toContain('ruby')
    expect(pickCron('cron_runs', 'path').output).toContain('key not found: "DB_NAME"')
    expect(pickCron('cron_runs', 'path').output).not.toContain('/srv/')
    expect(cronResult('cron_runs', 'script').good).toBe(true)
    const [[, directory], [, path], [, environment]] = surroundings('cron_runs')
    expect([directory, environment]).toEqual(['/home/deploy', 'なし'])
    expect(path).not.toContain('/opt/ruby/bin')
    expect(surroundings('terminal')[1][1]).toContain('/opt/ruby/bin')
    expect(cronData.log.join()).toMatch(/CMD.*No MTA installed, discarding output/s)
  })

  it('crontabの4つの書き方と、次に実行する日時が合う', () => {
    expect(scheduleRows).toEqual([
      ['0 19 * * *', '毎日19時0分', '8/20 19:00、8/21 19:00'],
      ['*/15 19-22 * * *', '19時から22時台まで、15分おき', '8/20 19:00、8/20 19:15'],
      ['0 9 * * 1', '毎週月曜日の9時0分', '8/23 9:00、8/30 9:00'],
      ['30 8 1 * *', '毎月1日の8時30分', '9/1 8:30、10/1 8:30'],
    ])
  })

  it('2台で同時に実行すると、送信予定を保存する書き方だけが1通ずつになる', () => {
    const table = ways.map(({ value: way }) => counts.map(({ value }) => pickServers(way, value).received.map(([, n]) => n)))
    expect(table).toEqual([
      [
        [1, 1, 1],
        [2, 2, 2],
      ],
      [
        [1, 1, 1],
        [1, 1, 1],
      ],
    ])
    expect(pickServers('saved', '2').rows).toBe(3)
    expect(serverResult('direct', '2').good).toBe(false)
    expect(serverBeats('saved', '2')).toHaveLength(5)
    expect(reminderData.sql[0]).toContain('ON DUPLICATE KEY UPDATE `reservation_id`')
    expect(reminderData.clock['+09:00']).toEqual({ hours_ahead: 9, due: false, due_with_times: true })
    expect(reminderData.clock['+00:00'].due).toBe(true)
    expect(text).toContain('9時間先の時刻になり')
  })

  it('途中で強制終了した後に、1通ずつ届く再実行は3通りだけ', () => {
    const after = Object.fromEntries(
      records.flatMap(({ value: way }) =>
        reruns.map(({ value }) => [`${way} ${value}`, pickRerun(way, value).people.map((p) => p.after).join('')]),
      ),
    )
    expect(after).toEqual({
      'direct evening': '2210',
      'direct morning': '1101',
      'direct dated': '2210',
      'guarded evening': '1100',
      'guarded morning': '1101',
      'guarded dated': '1100',
      'saved evening': '1110',
      'saved morning': '0001',
      'saved dated': '1110',
    })
    const good = Object.keys(after).filter((key) => {
      const [way, rerun] = key.split(' ')
      return rerunResult(way as 'saved', rerun as 'dated').good
    })
    expect(good).toEqual(['saved evening', 'saved dated'])
    expect(rerunResult('direct', 'evening').text).toBe('伊藤さんと青木 葵さんに2通届きました。')
    const sent = (scene: keyof typeof reminderData.others) => Object.values(reminderData.others[scene].mails).join('')
    expect([sent('after_save'), sent('cancelled'), sent('started'), sent('stopped')]).toEqual(['1110', '1010', '0000', '1010'])
    expect(Object.values(reminderData.others).map((s) => s.rows)).toEqual([3, 3, 3, 3])
    // before_deliver の確認は、配信サービスのAPIを直接呼び出すと実行されない。
    expect(reminderData.bypass).toEqual({ deliver_now: 0, delivery_service: 1 })
    expect(reminderData.job.rows).toBe(3)
  })

  it('起動しなかった場合は、最後に成功した時刻と件数の照合だけが気づく', () => {
    expect(noticeRows).toEqual([
      ['例外で終了', '19:00', '19:16', '19:15'],
      ['起動しなかった', '気づかない', '19:16', '19:15'],
      ['途中でサーバーが停止', '気づかない', '19:16', '19:15'],
      ['対象が0人になった', '気づかない', '気づかない', '19:15'],
    ])
    expect(scenes.map(({ value }) => sceneResult(value).good)).toEqual([true, false, false, false, false])
    expect([pickScene('error').status, pickScene('zero').status]).toEqual([1, 0])
    expect(text).toContain('監視サービスは19時16分に気づきました')
    expect(text).toContain('19時15分に3人という結果が出て')
  })

  it('停止した時間と仕組みで、19時の予定が実行されるかが変わる', () => {
    const ran = (plan: 'once' | 'often') =>
      Object.fromEntries(engines.map(({ value }) => [value, stops.map((s) => pickPlan(value, plan, s.value).marks[0].count)]))
    expect(ran('once')).toEqual({ cron: [2, 0, 0], 'sidekiq-cron': [1, 1, 0], solid_queue: [1, 0, 0] })
    expect(ran('often')).toEqual(ran('once'))
    // 15分おきなら、どの仕組みでも19:15には実行される。
    for (const { value } of engines) expect(pickPlan(value, 'often', 'long').marks[1].count).toBeGreaterThan(0)
    expect(planResult('sidekiq-cron', 'once', 'long').good).toBe(false)
    expect(planResult('sidekiq-cron', 'often', 'long').text).toBe('19:00の予定は実行されず、次の19:15に実行されました。')
    expect(recurringData.both).toMatchObject({ 'sidekiq-cron': 1, solid_queue: 1 })
    // 22時45分から翌日の19時まで
    expect((19 + 24 - 22) * 60 - 45).toBe(20 * 60 + 15)
    expect(text).toContain('20時間15分')
  })

  it('予約したときに入れたジョブは、開催日を変えても元の日付の前日に実行される', () => {
    const cells = (way: (typeof jobWays)[number]['value']) => jobChanges.map(({ value }) => jobCell({ way, change: value }))
    expect(cells('mail').map((c) => c.text)).toEqual(['前日の20日', '20日に届く', '8日前の20日', '終了後の20日', '届かない'])
    expect(cells('checked').map((c) => c.text)).toEqual(['前日の20日', '届かない', '前日の27日', '届かない', '届かない'])
    expect(cells('scan').map((c) => c.text)).toEqual(['前日の20日', '届かない', '前日の27日', '前日の13日', '前日の20日'])
    expect([cells('mail'), cells('checked'), cells('scan')].map((c) => c.filter((x) => x.good).length)).toEqual([1, 3, 5])
    expect(jobResult({ way: 'mail', change: 'later' }).text).toBe('開催日の8日前に届き、前日の27日には届きません。')
    expect(jobResult({ way: 'checked', change: 'lost' }).text).toBe('開催日の前日の20日になっても、メールは届きません。')
    // 表に出す日付に、開催日と届いた日がすべて含まれる。
    for (const { value: way } of jobWays)
      for (const { value: change } of jobChanges) {
        const { event, got, due } = pickJob({ way, change })
        expect(jobDays).toEqual(expect.arrayContaining([event, ...got, ...(due ? [due] : [])]))
      }
    // sidekiq-cronの予定もRedisにあるので、起動し直すまでは実行されない。
    expect(jobsData.not_restarted).toEqual([])
    expect(jobsData.poll).toBe(5)
  })
})
