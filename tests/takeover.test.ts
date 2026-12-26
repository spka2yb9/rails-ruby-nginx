import { describe, expect, it } from 'vitest'
import { bill, commandsOf, dangers, dayOptions, orders, plan, surveys, takeoverData as data, type Day } from '../src/labs/lead/takeover'

const outputs = (day: Day) => commandsOf(day).map((c) => c.output.trim())

describe('第91章 引き継ぐアプリを調べた記録', () => {
  it('コマンドの出力が、本文に書いた数と一致する', () => {
    expect(new Date(outputs('3')[0].replace('notAfter=', '')).toISOString()).toBe('2027-08-19T23:59:59.000Z')
    expect(outputs('3')[1].split('\n').map((line) => line.split(':')[0])).toEqual(['README.md', 'config/environments/production.rb', 'docs/deploy.md'])
    expect(outputs('4').slice(0, 2)).toEqual(['3.3.12', 'rails (7.2.4)'])
    expect(outputs('4')[2]).toBe("18 Solution: update to '~> 8.0.5, >= 8.0.5.2', '>= 8.1.4.1'")
    expect(outputs('5')).toEqual([expect.stringContaining('index_members_on_email'), '41'])
    expect(outputs('6')[0].split('\n').map((line) => line.trim())).toEqual([
      '23 app/models/selection.rb',
      '19 config/locales/ja.yml',
      '11 app/views/enrollments/new.html.erb',
      '8 app/models/enrollment.rb',
      '3 Gemfile.lock',
    ])
    expect(outputs('6')[2]).not.toContain('selection')
    expect(outputs('7')).toEqual([expect.stringContaining('0 6 * * * vendor01 /home/vendor01/bin/send_roster.sh'), ''])
    expect(outputs('8')).toEqual([data.production.rows, '0'])
    expect(data.production).toEqual({ rows: '[3120, 9214, 1862]', files: 1862 })
    expect(outputs('9')[0]).toContain('14 examples, 2 failures')
    expect(outputs('9')[1]).toBe('')
    expect(outputs('9')[2]).not.toMatch(/戻す|ロールバック/)
    expect(data.cable).toEqual({ default: 'HTTP/1.1 101 Switching Protocols', disabled: 'HTTP/1.1 404 Not Found' })
    expect(data.versions).toMatchObject({ rails: '7.2.4', mysql: '8.0.39' })
    for (const { value } of dayOptions) expect(surveys[value].notes).toHaveLength(data.days[value].length)
  })
  it('延長サポートの料金は、CPU 2つを30日使った分になる', () => {
    expect(bill.hours).toBe(2 * 24 * 30)
    expect(bill.dollars).toBeCloseTo(bill.hours * 0.12)
  })
})

describe('第91章 危険に対応する順番', () => {
  const ends = (order: keyof typeof orders) => Object.fromEntries(plan(orders[order]).rows.map((r) => [r.id, r.to]))
  it('見つけた順と、サポートが終わったものからでは、期限に間に合わない', () => {
    expect(plan(orders.found).late).toBe(3)
    expect(plan(orders.old).late).toBe(4)
    expect(ends('old')).toMatchObject({ mysql: '2027-08-16', rails: '2027-09-29' })
  })
  it('期限の近い順では間に合うが、書類のコピーが10月12日になる', () => {
    expect(plan(orders.date)).toMatchObject({ late: 0 })
    expect(ends('date').files).toBe('2027-10-12')
  })
  it('開発チームの順番では、3日で3つ終わり、選考のテストが8月12日に終わる', () => {
    expect(plan(orders.team).late).toBe(0)
    expect(ends('team')).toMatchObject({ roster: '2027-08-02', cert: '2027-08-03', files: '2027-08-04', twice: '2027-08-06', selection: '2027-08-12', mysql: '2027-08-26' })
    expect(plan(orders.team).rows.map((r) => r.id).toSorted()).toEqual(dangers.map((d) => d.id).toSorted())
  })
})
