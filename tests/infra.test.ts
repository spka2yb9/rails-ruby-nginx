import { describe, expect, it } from 'vitest'
import raw from '../examples/infra/records.json?raw'
import {
  changes,
  counts,
  describeChange,
  describeDrift,
  describeScene,
  describeTargets,
  describeWay,
  drifts,
  infraData,
  planRows,
  plans,
  ruleRows,
  sceneRows,
  scenes,
  targetRows,
  targets,
  total,
  uploadRows,
  ways,
} from '../src/labs/delivery/infra'
import { prose } from './ruby'

const text = prose('src/chapters/delivery/Infra.tsx')
const says = (...words: string[]) => words.forEach((w) => expect(text).toContain(w))
const all = (value: string) => ({ app01: value, app02: value, app03: value })

describe('第76章　サーバーの構成をコードで管理する', () => {
  it('手順書のとおりに作ったapp03だけが413になり、複製すると余分な設定も増える', () => {
    const uploads = (way: 'runbook' | 'copy' | 'file') => infraData.by_hand[way].map((s) => s.uploads.join())
    expect(uploads('runbook')).toEqual(['201,201', '201,201', '413,413'])
    expect(uploads('copy')).toEqual(uploads('file'))
    expect(infraData.by_hand.copy.map((s) => s.logged)).toEqual([1, 0, 1])
    expect(infraData.by_hand.file.map((s) => s.logged)).toEqual([0, 0, 0])
    for (const { value } of ways) expect(uploadRows(value)).toHaveLength(3)
    expect(describeWay('runbook')).toContain('app03に届いた名簿は2回とも413')
    expect(describeWay('copy')).toContain('app01とapp03のログ')
    says('失敗したのはapp03に届いた2回だけです')
  })

  it('planの件数と、適用した後のサーバー', () => {
    expect(plans.first.plan).toBe('Plan: 9 to add, 0 to change, 0 to destroy.')
    expect(plans.again).toMatchObject({ code: 0, items: [] })
    expect(changes.map(({ value }) => counts(plans[value]))).toEqual([
      '作成2件、変更0件、削除0件です。',
      '作成0件、変更3件、削除0件です。',
      '作成6件、変更0件、削除6件です。',
      '作成6件、変更0件、削除6件です。',
      '作成0件、変更0件、削除0件です。',
      '作成1件、変更0件、削除1件です。',
    ])
    expect(infraData.after).toEqual({
      add: { app01: 'same', app02: 'same', app03: 'new' },
      resize: { servers: all('same'), least: 0 },
      ami: { servers: all('new'), least: 0 },
    })
    expect(planRows(plans.add).map((r) => r[1])).toEqual(['aws_instance.app', 'aws_lb_target_group_attachment.app'])
    expect(planRows(plans.resize)).toEqual([['~', 'aws_instance.app', '3', 'instance_type　"t3.medium" → "t3.large"']])
    expect(planRows(plans.ami)[0].slice(0, 3)).toEqual(['-/+', 'aws_instance.app', '3'])
    expect(planRows(plans.rename).map((r) => r[0]).sort()).toEqual(['+', '-', '-/+'])
    expect(planRows(plans.moved)).toEqual([['なし', 'aws_instance.web', '3', 'aws_instance.app から名前だけを変更']])
    expect(planRows(plans.encrypt)[0][3]).toBe('storage_encrypted　false → true')
    expect(describeChange('resize')).toContain('3台とも停止')
    expect(plans.prevent).toMatchObject({ code: 1 })
    expect(plans.prevent.error).toContain('prevent_destroy set')
  })

  it('stateに記録したものの変更だけがplanに出る', () => {
    expect(drifts.map(({ value }) => plans[value].code)).toEqual([2, 0, 2, 2])
    expect(planRows(plans.rule_changed)[0][3]).toBe('cidr_ipv4　"0.0.0.0/0" → "10.0.0.0/24"')
    expect(plans.rule_added.items).toEqual([])
    expect(ruleRows().map((r) => [r[0], r[3]])).toEqual([
      ['22', 'ない'],
      ['80', 'ある'],
    ])
    expect(planRows(plans.resized)).toEqual([['~', 'aws_instance.app', '1', 'instance_type　"t3.xlarge" → "t3.medium"']])
    expect(infraData.texts.state_list).toHaveLength(11)
    expect(counts(plans.state_lost)).toContain('作成11件')
    expect(describeDrift('state_lost')).toContain('もう3台作ります')
  })

  it('ignore_changesに書いた値は、ほかの仕組みが変えてもplanに出ない', () => {
    expect(plans.scaled.items[0].diff).toMatchObject({ desired_count: [4, 2], task_definition: [expect.stringMatching(/^arn.*events:2$/), expect.stringMatching(/^arn.*events:1$/)] })
    expect(plans.ignored).toMatchObject({ code: 0, items: [] })
  })

  it('stateにはパスワードが残り、password_woなら残らない。ロックは先に実行した人を表示する', () => {
    expect(infraData.texts.state_plain).toContain('"password": "dummy-password-8d1e"')
    expect(infraData.texts.state_write_only).toEqual(['"password": null', '"password_wo": null', '"username": "admin"'])
    expect(infraData.lock.code).toBe(1)
    expect(infraData.lock.text).toContain('Who:       taro@pc-1')
  })

  it('取り込みは、コードを実物に合わせると0件になる', () => {
    expect(plans.import_guess.plan).toBe('Plan: 1 to import, 1 to add, 0 to change, 1 to destroy.')
    expect(plans.import_guess.items[0].because).toEqual(['description'])
    expect(plans.import_same.plan).toBe('Plan: 1 to import, 0 to add, 0 to change, 0 to destroy.')
    expect(plans.import_generate.code).toBe(1)
  })

  it('配布のスクリプトは、違うサーバーだけを直し、確認に失敗したら止まる', () => {
    const outputs = scenes.map(({ value }) => sceneRows(value).map((r) => r[2]))
    expect(outputs).toEqual([
      ['changed', 'changed', 'changed'],
      ['ok', 'ok', 'ok'],
      ['ok', 'changed', 'ok'],
      ['failed', '実行していない', '実行していない'],
    ])
    expect(infraData.distribute.first_time.before.app03).toEqual(['413', '413'])
    expect(infraData.distribute.direct_edit.before.app02).toEqual(['201', '201'])
    for (const { value } of scenes) {
      expect(infraData.distribute[value].after).toEqual({
        app01: ['201', '413'],
        app02: ['201', '413'],
        app03: ['201', '413'],
      })
      expect(describeScene[value]).toBeTruthy()
    }
  })

  it('変更の多い3つと、全部を取り込んだときの回数と日数', () => {
    const top = [...targets].sort((a, b) => b.changed - a.changed).slice(0, 3)
    expect(total(top.map((t) => t.id))).toEqual({ changed: 29, days: 9 })
    expect(total(targets.map((t) => t.id))).toEqual({ changed: 36, days: 21 })
    says('36回のうち29回', 'かかるのは9日', '増えるのは7回で、日数は21日')
    expect(targetRows(['db']).filter((r) => r[4] === 'コード')).toHaveLength(1)
    expect(describeTargets([])).toContain('すべて手作業')
  })

  it('記録に、マシンのパス、利用者の名前、本物のIDを残していない', () => {
    expect(raw).not.toMatch(/\/tmp\/|\/home\/|i_wada|\b(i|sg|sgr|vpc|subnet)-(?!0{15})[0-9a-f]{17}\b/)
  })
})
