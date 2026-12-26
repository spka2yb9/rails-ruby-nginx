import { describe, expect, it } from 'vitest'
import { conditions, targets, trace } from '../src/labs/proxy'
import records from '../examples/proxy_records.json'
import server from '../examples/server_records.json'
import renewal from '../examples/certificate_renewal/records.json'

describe('第24章　NginxからPumaへリクエストを転送する', () => {
  it('名前解決、TCP接続、証明書の検証で失敗したときは、HTTPのレスポンスを表示しない', () => {
    for (const [target] of targets) {
      for (const [i, [condition]] of conditions.slice(1, 5).entries()) {
        const data = trace(target, condition)
        expect(data.failedAt).toBe(Math.min(i, 2))
        expect(data.response).toBeUndefined()
        expect(data.error).toContain('curl: (' + [6, 7, 60, 60][i] + ')')
        expect(data.url).toContain(condition === 'certificate' ? 'other.test' : 'events.test')
      }
    }
  })
  it('証明書のファイルを置き換えても、設定を読み込み直すまで、Nginxは前の証明書を送る', () => {
    const { before, replaced, reloaded } = renewal.steps
    expect(before[0]).toBe(before[1])
    expect(replaced[1]).toBe(before[1])
    expect(replaced[0]).not.toBe(before[0])
    expect(reloaded).toEqual([replaced[0], replaced[0]])
    expect(renewal.expired).toContain('certificate has expired')
  })
  it('静的ファイルへのリクエストは、転送先の設定に関係なくNginxが処理する', () => {
    for (const target of ['asset', 'missing'] as const) {
      for (const condition of ['normal', 'forward'] as const) {
        const data = trace(target, condition)
        expect(data.response).toEqual(records[target])
        expect(data.response?.access).toContain('upstream=- upstream_status=-')
        expect(data.direct).toBeUndefined()
      }
    }
    expect(trace('missing', 'normal').error).toContain('No such file or directory')
    expect(trace('absent', 'normal').response?.access).toContain(
      'upstream=127.0.0.1:9292 upstream_status=404',
    )
  })
  it('開くURLとPumaのレスポンスが同じでも、転送先のポート番号を間違えると502になる', () => {
    for (const target of ['event', 'absent'] as const) {
      const bad = trace(target, 'forward')
      const good = trace(target, 'normal')
      expect(bad.url).toBe(good.url)
      expect(bad.response?.access).toContain('502 upstream=127.0.0.1:9293 upstream_status=502')
      expect(bad.error).toContain('Connection refused')
      expect(bad.direct).toEqual(target === 'event' ? server.ok : server.notFound)
      expect(bad.direct).toEqual(good.direct)
      expect(good.direct).toEqual([good.response?.head, good.response?.body])
    }
  })
  it('4つのパスと6つの条件のどの組み合わせでも、URLとログのパスが一致する', () => {
    for (const [target, , path] of targets)
      for (const [condition] of conditions) {
        const data = trace(target, condition)
        expect(data.path).toBe(path)
        expect(data.url.endsWith(path)).toBe(true)
        expect(data.steps).toHaveLength(5)
        if (data.response) expect(data.response.access).toContain('GET ' + path + ' ')
      }
  })
})
