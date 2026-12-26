import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import records from '../examples/club_login/records.json'
import {
  checkRows,
  checks,
  codeRows,
  countOwn,
  describeChecks,
  describeCode,
  describeExchange,
  describeStops,
  describeWay,
  exchange,
  exchanges,
  flowBeats,
  flows,
  idToken,
  jobs,
  match,
  passed,
  phish,
  requestsOf,
  reuse,
  shownCode,
  stopReasons,
  timeline,
  tryChecks,
  validCodes,
  type CheckId,
  type StopId,
} from '../src/labs/design/clubLogin'
import { prose } from './ruby'

const text = prose('src/chapters/design/ClubLogin.tsx')
const all = checks.map((c) => c.id)
const without = (id: CheckId) => all.filter((x) => x !== id)

describe('第93章　団体のアカウントでログインする', () => {
  it('パスワードを受け取ったサーバーと、届いたリクエストの順番', () => {
    expect(flows.map((f) => flowBeats(f.value).holders)).toEqual([['events', 'tsudoi'], ['tsudoi'], [], []])
    const paths = (flow: 'club' | 'sso' | 'cancel') => requestsOf(flow).map((r) => `${r.server} ${r.method} ${r.path} ${r.status}`)
    const enter = ['events GET /login 200', 'events POST /club_login 303']
    const exchange = [
      'events GET /club_login/callback 302',
      'tsudoi POST /photo/token 200',
      'tsudoi GET /photo/jwks 200',
      'events GET /events 200',
    ]
    expect(paths('club')).toEqual([...enter, 'tsudoi GET /photo/authorize 200', 'tsudoi POST /photo/login 302', ...exchange])
    expect(paths('sso')).toEqual([...enter, 'tsudoi GET /photo/authorize 302', ...exchange])
    expect(paths('cancel').at(-1)).toBe('events GET /login 200')
    for (const { value } of flows) {
      expect(flowBeats(value).beats.every((b) => b.code && !/undefined|null/.test(b.code))).toBe(true)
      expect(flowBeats(value).beats.length).toBeLessThanOrEqual(8)
    }
    expect(JSON.stringify(flowBeats('cancel').beats)).toContain('error=access_denied')
    const { unregistered, strict, link } = records.flows.flows
    expect([unregistered.heading, unregistered.url]).toEqual(['ログインを続けられません', 'https://id.tsudoi.example/photo/authorize'])
    expect(unregistered.requests.at(-1)!.server).toBe('tsudoi')
    expect(text).toContain(`「${unregistered.heading}」と表示され`)
    expect([strict.reason, strict.url]).toEqual(['state', 'https://events.example.com/login'])
    expect([link.heading, records.flows.linked]).toEqual(['担当するイベント', [['https://id.tsudoi.example/photo', '5']]])
  })

  it('認可コードを送る条件と、ツドイが返す結果', () => {
    expect(exchanges.map((e) => [records.exchange[e.value].status, exchange(e.value).ok])).toEqual([
      [200, true],
      [400, false],
      [400, false],
      [401, false],
    ])
    // 仕様（RFC 6749 の5.2節）で決められたエラーの名前
    expect([exchange('again'), exchange('late'), exchange('stranger')].map((r) => r.response.match(/invalid_\w+/)![0])).toEqual([
      'invalid_grant',
      'invalid_grant',
      'invalid_client',
    ])
    expect(exchange('first').request).toContain('code=C1')
    expect(exchange('first').response).toContain('id_token')
    expect(Object.keys(describeExchange)).toEqual(exchanges.map((e) => e.value))
    expect(readFileSync('examples/club_login/tsudoi.rb', 'utf8')).toContain('expires_at: Time.now + 60')
  })

  it('IDトークンの中身を、トークンの値を残さずに表示する', () => {
    const { payload, header, parts } = records.flows.token
    expect(payload).toMatchObject({ iss: 'https://id.tsudoi.example/photo', sub: '5', aud: 'events', nonce: 'N1' })
    expect(payload.exp - payload.iat).toBe(600)
    expect(header).toEqual({ alg: 'RS256', kid: 'K1' })
    expect(parts.header).toHaveLength(10)
    expect(idToken.text.split('.')).toHaveLength(3)
    expect(JSON.stringify(records)).not.toMatch(/eyJ[\w-]{20}|\/home\/|\/tmp\//)
  })

  it('確認を外したときに通る不正なログイン', () => {
    expect([passed([]), passed(['state']), passed(all)]).toEqual([6, 5, 0])
    expect(tryChecks([]).map((r) => r.account)).not.toContain(undefined)
    // 本人のログインは、どの組み合わせでも通る。
    expect(new Set(records.checks.trials.owner.split(' '))).toEqual(new Set(['5']))
    expect(tryChecks([])[1].account).toContain('会員ID 9')
    expect(tryChecks(['state']).filter((r) => !r.account).map((r) => r.id)).toEqual(['swap'])
    expect(all.filter((id) => passed(without(id)))).toEqual(['signature', 'iss', 'aud'])
    expect(tryChecks(without('pkce')).find((r) => r.id === 'code')!.reason).toBe('nonce')
    expect(describeChecks(without('pkce'))).toContain('この組み合わせでも')
    expect(describeChecks([])).toContain('6種類')
    // 認可コードを送るログインだけなら、PKCEだけで2種類とも止まる。
    expect([[], ['state'], ['pkce'], ['state', 'pkce']].map((on) => passed(on as CheckId[], true))).toEqual([2, 1, 0, 0])
    expect(tryChecks([], true).map((r) => r.id)).toEqual(['owner', 'swap', 'code'])
    expect(describeChecks(['pkce'], true)).toContain('この組み合わせでも、2種類')
    expect(passed(['state', 'pkce'])).toBe(4)
    expect(checkRows.map((r) => r[0])).toEqual(['state', 'PKCE', 'nonce', '署名', 'iss', 'aud', 'exp'])
  })

  it('本人のログインが止まる条件と、鍵の入れ替え', () => {
    expect(stopReasons.map((r) => r[0])).toEqual(['state', 'state', 'JWT::ExpiredSignature'])
    expect(records.mistakes.tabs).toEqual([{ reason: 'state' }, { reason: 'state' }])
    expect(records.mistakes.clock['540']).toBe('ok')
    expect(records.mistakes.rotation.map((r) => [r.rotated, r.account, r.fetched])).toEqual([
      [false, 5, 1],
      [false, 5, 0],
      [true, 5, 1],
      [false, 5, 0],
    ])
  })

  it('会員の探し方ごとに、別の人としてログインする場面', () => {
    const states = (way: 'email' | 'verified' | 'pair') => match(way).map((r) => r.state)
    expect(states('email')).toEqual(['fine', 'stopped', 'taken', 'taken', 'taken'])
    expect(states('verified')).toEqual(['fine', 'stopped', 'stopped', 'taken', 'taken'])
    expect(states('pair')).toEqual(['stopped', 'fine', 'fine', 'fine', 'fine'])
    expect(match('email')[2]).toMatchObject({ person: '星空クラブの主催者（会員ID 4）', rosters: '星空クラブ' })
    expect(match('pair')[2]).toMatchObject({ person: '写真クラブの別の会員（会員ID 9）', rosters: '' })
    expect([describeWay('verified'), describeWay('pair')].map((t) => t.slice(0, 3))).toEqual(['2つの', '別の人'])
    expect(records.links.collations).toEqual({
      utf8mb4_0900_ai_ci: { Ab9X: 1, aB9x: 1 },
      utf8mb4_bin: { Ab9X: 1, aB9x: 0 },
    })
  })

  it('退会した人が名簿を開けた時刻', () => {
    const opened = (on: StopId[]) => timeline(on).filter((r) => r.open).map((r) => r.time)
    expect(opened([])).toEqual(['10:01', '10:10', '11:40', '12:30', '翌日 9:00'])
    expect(opened(['required'])).toEqual(['10:01', '10:10', '11:40'])
    expect(opened(['required', 'short'])).toEqual(['10:01'])
    expect(opened(['removed'])).toEqual(['10:01'])
    expect(opened(['required', 'notified'])).toEqual([])
    expect(opened(['required', 'short', 'removed'])).toEqual(['10:01'])
    expect(describeStops(['required', 'notified'])).toContain('1回も')
    expect(records.mistakes.notices).toEqual({ logout: 200, id_token: 400, text: 400 })
  })

  it('確認コードの計算、時計のずれ、再利用、回数', () => {
    // RFC 6238 の付録Bにある、SHA-1の6つの例
    expect(records.codes.rfc.map((r) => r.code)).toEqual(['94287082', '07081804', '14050471', '89005924', '69279037', '65353130'])
    expect(codeRows[0]).toEqual(['59', '1', '94287082'])
    const accepted = (window: '0' | '1' | '2') =>
      Object.keys(records.codes.windows[window]).map(Number).filter((offset) => shownCode(window, offset).accepted).sort((a, b) => a - b)
    expect(accepted('0')).toEqual([-15, 0])
    expect(accepted('1')).toEqual([-45, -30, -15, 0, 15, 30])
    expect(accepted('2')).toEqual([-75, -60, -45, -30, -15, 0, 15, 30, 45, 60])
    expect(describeCode('0', -30)).toContain('受け付けません')
    expect(describeCode('1', -30)).toContain('コードは3個')
    // 受け付けるコードの一覧に、表示されたコードがあるときだけ受け付ける。
    for (const window of ['0', '1', '2'] as const)
      for (let offset = -90; offset <= 90; offset += 15)
        expect(validCodes(window).some((v) => v.code === shownCode(window, offset).code)).toBe(shownCode(window, offset).accepted)
    expect(reuse(false).map((r) => r.ok)).toEqual([true, true])
    expect(reuse(true).map((r) => r.ok)).toEqual([true, false])
    expect(records.codes.race).toEqual({ '1': 10 })
    expect(records.codes.recovery.map((r) => r.roster)).toEqual([200, 302])
    expect(records.codes.guesses).toEqual([422, 422, 422, 422, 422, 429, 429])
    expect(readFileSync('examples/club_login/site/app/controllers/login_codes_controller.rb', 'utf8')).toContain('to: 5, within: 15.minutes')
  })

  it('偽の画面で渡る値と、パスキーの署名', () => {
    expect([phish('password').ok, phish('totp').ok, phish('passkey').ok]).toEqual([true, true, false])
    expect(phish('passkey').sent).toContain('SecurityError')
    const { client, signature, site } = records.flows.passkey
    expect([client.type, client.origin, signature, site]).toEqual(['webauthn.get', 'https://events.example.com', true, true])
  })

  it('依頼ごとに、自分で書くことの数', () => {
    expect(jobs.map((j) => countOwn(j.value))).toEqual([
      [3, 2, 0],
      [4, 3, 3],
      [7, 4, 3],
    ])
    expect(text).toContain('自分で書くことが4つから3つに減りました')
  })
})
