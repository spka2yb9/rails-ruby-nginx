import { KeyRound } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { describeMoment, logsOf, moments, operations, placesOf, type Moment } from '../../labs/delivery/secrets'
import './secrets.css'

export function SecretsLab({ moment, select }: { moment: Moment; select: (v: Moment) => void }) {
  const places = placesOf(moment)
  const logs = logsOf(moment)
  return (
    <Lab
      title="保存した値がPumaに届くまで"
      icon={KeyRound}
      badge="実行記録"
      options={<Choice label="場面" options={moments} value={moment} onChange={select} />}
      tone={places.every((p) => p.value === places[0].value) ? 'good' : 'bad'}
      result={describeMoment[moment]}
    >
      <h3>この場面でした操作</h3>
      <pre className="file-text">{operations[moment]}</pre>
      <h3>3か所にあるDBのパスワード</h3>
      <ol className="value-flow">
        {places.map(({ place, value, text }) => (
          <li key={place} className={value}>
            <small>{place}</small>
            <b>{text}</b>
          </li>
        ))}
      </ol>
      {logs.length > 0 && (
        <>
          <h3>Pumaのサービスのログ（一部）</h3>
          <pre className="file-text" tabIndex={0}>
            {logs.join('\n')}
          </pre>
        </>
      )}
    </Lab>
  )
}
