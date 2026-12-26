import { describe, expect, it } from 'vitest'
import {
  leaks,
  linkOf,
  people,
  pickRequest,
  pickVisit,
  policyData,
  rosterLink,
  scopeSql,
  summaryOf,
  traceOf,
  type Operation,
  type Person,
  type Writing,
} from '../src/labs/members/policy'

const everyone = people.map(({ value }) => value)
const statuses = (operation: Operation, verify = false) => everyone.map((person) => pickRequest(person, operation, verify).status)
const codes = (person: Person, operation: Operation, verify = false) =>
  traceOf(operation, verify, pickRequest(person, operation, verify)).map(({ code }) => code)

describe('第14章 権限の判定とPunditの記録', () => {
  it('条件を3か所に書いたアプリでは、リンクのないスタッフだけが変更できてしまう', () => {
    const leaked = (writing: Writing) => everyone.filter((person) => leaks(pickVisit(writing, person)))
    expect(leaked('scattered')).toEqual(['staff'])
    expect(leaked('plain')).toEqual([])
    const row = (writing: Writing, person: Person) => {
      const visit = pickVisit(writing, person)
      return [linkOf(visit), visit.edit, visit.update, visit.name]
    }
    expect(row('scattered', 'staff')).toEqual(['名簿にない', 200, 204, '青木 あおい'])
    expect(row('plain', 'staff')).toEqual(['名簿にない', 404, 404, '青木 葵'])
    for (const person of everyone.filter((p) => p !== 'staff')) expect(row('plain', person)).toEqual(row('scattered', person))
    expect(policyData.conditions.staff).toEqual({ view: false, action: true, policy: false })
    expect(pickVisit('plain', 'host').actor).toBe(103)
  })
  it('見えない予約には404、見えるが許可されない操作には403を返す', () => {
    expect(statuses('update')).toEqual([204, 404, 204, 403, 404])
    expect(statuses('roster')).toEqual([404, 404, 200, 200, 404])
    expect(statuses('update', true)).toEqual(statuses('update'))
    expect(statuses('roster', true)).toEqual(statuses('roster'))
    expect(codes('staff', 'update')).toEqual(['policy_scope(Reservation).find(1)', 'SELECT … FROM reservations WHERE (…) AND id = 1', 'authorize ticket', 'ReservationPolicy#update?', 'head 403'])
    expect(codes('visitor', 'update').at(-1)).toBe('head 404')
    expect(codes('host', 'update', true).slice(-3)).toEqual(["UPDATE … SET name = '青木 あおい'", 'verify_authorized', 'HTTP 204'])
  })
  it('authorizeを書き忘れると誰でも操作でき、verify_authorizedは保存した後に例外を発生させる', () => {
    expect(statuses('check_in')).toEqual([204, 204, 204, 204, 204])
    expect(statuses('check_in', true)).toEqual([500, 500, 500, 500, 500])
    for (const person of everyone) expect(pickRequest(person, 'check_in', true)).toMatchObject({ arrived: true, checks: [], error: 'Pundit::AuthorizationNotPerformedError' })
    expect(summaryOf('check_in', true, 'staff')).toContain('保存されています')
  })
  it('載せたSQL、ビュー、gemのコード、テストの出力が、実行したものと一致する', () => {
    expect(scopeSql.replace(/\s+/g, ' ').replaceAll('( ', '(')).toBe(pickRequest('staff', 'update', false).sql[0])
    expect(rosterLink.split('\n')).toHaveLength(3)
    expect(policyData.source.code).toContain('query ||= "#{action_name}?"')
    expect(policyData.source.file).toBe('pundit-2.5.2/lib/pundit/authorization.rb')
    expect(policyData.spec).toMatch(/5 examples, 0 failures$/)
    expect(policyData.broken_spec).toMatch(/スタッフ \(FAILED - 1\)[\s\S]*5 examples, 1 failure$/)
    expect(JSON.stringify(policyData)).not.toMatch(/\/home\/|\/tmp\/|\$2a\$|[0-9a-f]{24}/)
  })
})
