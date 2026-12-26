import { FileText } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { fonts, notes, pageOf, topics, type PdfView } from '../../labs/notices/pdf'

export function InvoicePdfLab({ view, select }: { view: PdfView; select: (v: PdfView) => void }) {
  const page = pageOf(view)
  return (
    <Lab
      title="サーバーで作った請求書のPDFを見る"
      icon={FileText}
      badge="実行記録"
      options={
        <>
          <Choice label="調べること" options={topics} value={view.topic} onChange={(topic) => select({ ...view, topic })} />
          {view.topic === 'font' ? (
            <Choice label="サーバーの日本語のフォント" options={fonts} value={view.font} onChange={(font) => select({ ...view, font })} />
          ) : (
            <Choice label="備考の表示" options={notes} value={view.note} onChange={(note) => select({ ...view, note })} />
          )}
        </>
      }
      tone={page.good ? 'good' : 'bad'}
      result={page.text}
    >
      <img className={`pdf-page ${view.topic}`} src={page.image} alt={page.alt} />
      <div className="log-block">
        <h3>{page.heading}</h3>
        <ol>
          {page.lines.map((line) => (
            <li key={line.text} className={line.on ? 'on' : undefined}>
              <code>{line.text}</code>
            </li>
          ))}
        </ol>
      </div>
    </Lab>
  )
}
