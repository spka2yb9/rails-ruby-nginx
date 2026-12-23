// timeline.ts の記録から、ロードバランサーのアクセスログを作成する。時刻はUTCで、12時は03時になる。
import { apps, booking, firstId, minuteOf, views } from '../../src/labs/incident/timeline.ts'

const until = (minuteOf(process.argv[2]) - minuteOf('12:00')) * 60
const time = (second: number) => new Date(Date.UTC(2027, 6, 10, 3) + second * 1000).toISOString().replace('Z', '000Z')
const line = (second: number, app: string, status: number, request: string, guest: number) => {
  const target = `10.0.1.1${apps.findIndex((a) => a === app) + 1}:80`
  return [
    'https', time(second), 'app/events/50dc6c495c0c9188', `203.0.113.${guest % 254}:${40000 + guest}`, target,
    '0.001 0.082 0.000', status, status, 512, 1024, `"${request} HTTP/1.1"`, '"Mozilla/5.0" - - - "-" "events.example.com" "-" 0',
    time(second), '"forward" "-" "-"', `"${target}" "${status}" "-" "-" TID_0`,
  ].join(' ')
}
const site = 'https://events.example.com:443'
const rows = [
  ...views.map((v) => ({ at: v.second, text: line(v.second, v.app, v.status, `GET ${site}/reservations/${v.id}`, v.id) })),
  ...Array.from({ length: booking.capacity }, (_, i) => {
    const at = views.find((v) => v.id === firstId + i)!.second - 0.1
    return { at, text: line(at, apps[i % 3], 303, `POST ${site}/events/${booking.id}/reservations`, firstId + i) }
  }),
]
for (const { at, text } of rows.sort((a, b) => a.at - b.at)) if (at < until) console.log(text)
