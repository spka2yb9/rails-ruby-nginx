import { describe, expect, it } from 'vitest'
import {
  answerOf,
  authData,
  authSteps,
  checkCode,
  generatedFiles,
  keptOf,
  linkCode,
  linkStates,
  loginCode,
  makers,
  pickAuth,
  pickLink,
  processes,
  sqlOf,
  updateCode,
} from '../src/labs/members/auth'

const { own, generated, devise } = authData.apps
const flat = (code: string) => code.replace(/\s+/g, '')
const has = (maker: 'own' | 'generated' | 'devise', step: 'login' | 'open' | 'reset' | 'after_reset' | 'logout', sql: RegExp) =>
  sqlOf(pickAuth(maker, step)).some((s) => sql.test(s))

describe('第13章 自分で書いた認証、認証ジェネレーター、Deviseの記録', () => {
  it('同じ操作に対するレスポンスが、本文と実習の説明と合っている', () => {
    const table = Object.fromEntries(authSteps.map(({ value }) => [value, makers.map(({ id }) => answerOf(pickAuth(id, value)))]))
    expect(table).toEqual({
      guest: ['401', '302　/session/new へ移動', '302　/users/sign_in へ移動'],
      wrong: ['401', '302　/session/new へ移動', '422　ログイン画面を再表示'],
      login: ['204', '302　/reservations/1 へ移動', '303　/reservations/1 へ移動'],
      open: ['200', '200', '200'],
      reset: ['モデルのメソッドを直接実行', '302　/session/new へ移動', '303　/ へ移動'],
      after_reset: ['401', '302　/session/new へ移動', '302　/users/sign_in へ移動'],
      logout: ['204', '303　/session/new へ移動', '303　/ へ移動'],
    })
  })
  it('ログイン記録の行を使うのは左の2つだけで、Deviseはセッションの値だけを使う', () => {
    expect(has('own', 'login', /^INSERT INTO logins/)).toBe(true)
    expect(has('generated', 'login', /^INSERT INTO sessions/)).toBe(true)
    expect(has('own', 'open', /FROM logins/) && has('generated', 'open', /FROM sessions/)).toBe(true)
    expect(has('own', 'reset', /^DELETE FROM logins/) && has('generated', 'reset', /^DELETE FROM sessions/)).toBe(true)
    expect(has('own', 'logout', /^DELETE FROM logins/) && has('generated', 'logout', /^DELETE FROM sessions/)).toBe(true)
    for (const { value } of authSteps) {
      const changes = sqlOf(pickAuth('devise', value)).filter((s) => !s.startsWith('SELECT'))
      expect(changes.map((s) => s.slice(0, 12))).toEqual(value === 'reset' ? ['UPDATE users'] : [])
    }
    expect(keptOf(pickAuth('own', 'login'))).toEqual([{ place: 'セッション', text: 'login_id = 1' }])
    expect(keptOf(pickAuth('generated', 'login'))).toEqual([{ place: 'Cookie', text: 'session_id' }])
    expect(keptOf(pickAuth('devise', 'login'))[0].text).toBe('warden.user.user.key = [[1],"$2a$12$（ソルトの22文字）"]')
    expect(makers.map(({ id }) => keptOf(pickAuth(id, 'logout')))).toEqual([[], [], []])
  })
  it('退会した会員、JSON、ログインの維持、Cookieの期限の記録が本文と合っている', () => {
    expect([generated.withdrawn.status, generated.closed.status, generated.closed_login]).toEqual([200, 302, false])
    expect([devise.withdrawn.status, devise.fixed.status, devise.fixed_login.status]).toEqual([200, 302, 302])
    expect(devise.fixed.calls.map(([name]) => name)).toContain('User#active_for_authentication?')
    expect([generated.json.status, devise.json.status]).toEqual([302, 401])
    expect(devise.remember.cookies.find((c) => c.name === 'remember_user_token')).toEqual({ name: 'remember_user_token', days: 14 })
    expect(devise.reopen.status).toBe(200)
    expect(generated.login.cookies.find((c) => c.name === 'session_id')?.days).toBe(7305)
    expect(authData.files.migration).not.toMatch(/expire/)
    expect(own.digests).toBe(2)
    expect(own.errors.without_return).toEqual(['NoMethodError', "undefined method 'logins' for nil"])
  })
  it('再設定用のリンクは、期限内に1回だけ使える', () => {
    const uses = (maker: 'generated' | 'devise') =>
      linkStates.map(({ value }) => {
        const { opened, sent, changed } = pickLink(maker, value)
        return [opened.status, sent.status, changed]
      })
    expect(uses('generated')).toEqual([[200, 302, true], [302, 302, false], [302, 302, false], [302, 302, false]])
    expect(uses('devise')).toEqual([[200, 303, true], [200, 422, false], [200, 422, false], [200, 422, false]])
    expect([generated.links.inside.changed, devise.links.inside.changed]).toEqual([true, true])
    expect(generated.links.content).toEqual({ account: true, salt: true, minutes: 15 })
    expect([generated.links.logged, devise.links.logged]).toEqual([true, false])
    expect(devise.links).toMatchObject({ hours: 6, stored: { token: false, digest: true }, cleared: true })
    expect(flat(authData.files.passwords)).toContain(flat(linkCode))
    expect(authData.files.passwords).toContain('before_action :set_user_by_token, only: %i[ edit update ]')
  })
  it('ログイン記録を削除する行がないと、再設定した後もほかの端末のログインが残る', () => {
    expect(flat(authData.files.passwords)).toContain(flat(updateCode))
    expect(updateCode).toContain('@user.sessions.destroy_all')
    expect(generated.after_reset.status).toBe(302)
    expect(generated.without_destroy).toEqual({ changed: true, status: 200 })
  })
  it('5つの処理の場所と、載せたコードが、実行したアプリのものと一致する', () => {
    expect(processes.map((row) => row.slice(1))).toEqual([
      ['logins_controller.rb の create', 'sessions_controller.rb の create', 'database_authenticatable.rb の valid_password?'],
      ['logins_controller.rb の create', 'authentication.rb の start_new_session_for', 'authenticatable.rb の serialize_into_session'],
      ['member_controller.rb の require_account', 'authentication.rb の require_authentication', 'helpers.rb の authenticate_user!'],
      ['member_controller.rb の require_account', 'authentication.rb の request_authentication', 'failure_app.rb の respond'],
      ['logins_controller.rb の destroy', 'sessions_controller.rb の destroy', 'sessions_controller.rb の destroy'],
    ])
    for (const code of [checkCode, loginCode]) {
      for (const method of code.split('\n\n')) expect(flat(authData.files.authentication)).toContain(flat(method))
    }
    for (const code of [checkCode, loginCode, updateCode, linkCode]) {
      expect(Math.max(...code.split('\n').map((line) => line.length))).toBeLessThanOrEqual(82)
    }
    expect(generatedFiles.split('\n')).toHaveLength(14)
    expect(devise.source).toMatchObject({ owner: 'Devise::Controllers::Helpers', line: 117 })
    expect(devise.lines[1]).toContain('def authenticate_#{mapping}!')
  })
  it('パスワード、Cookie、トークン、作業したPCのパスが記録に残っていない', () => {
    const text = JSON.stringify(authData)
    expect(text).not.toMatch(/\$2a\$12\$[./A-Za-z0-9]{22}|[0-9a-f]{24}|eyJ|\/home\/|\/tmp\/|secret_key|pepper/)
  })
})
