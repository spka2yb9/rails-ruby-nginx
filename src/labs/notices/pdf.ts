import data from '../../../examples/invoice_pdf/records.json'
import none from '../../../examples/invoice_pdf/none.png'
import noteHtml from '../../../examples/invoice_pdf/note_html.png'
import noteText from '../../../examples/invoice_pdf/note_text.png'
import noto from '../../../examples/invoice_pdf/noto.png'
import type { Result } from './payment'

/** 第58章「請求書のPDF」の記録。 */
export const pdfData = data

export const topics = [
  { value: 'font', label: '日本語のフォント' },
  { value: 'note', label: '備考の表示' },
] as const
export const fonts = [
  { value: 'none', label: 'なし' },
  { value: 'noto', label: 'あり' },
] as const
export const notes = [
  { value: 'html', label: 'HTMLとして表示' },
  { value: 'text', label: '文字として表示' },
] as const
export interface PdfView {
  topic: (typeof topics)[number]['value']
  font: (typeof fonts)[number]['value']
  note: (typeof notes)[number]['value']
}

export interface Page extends Result {
  image: string
  alt: string
  /** 画像の下に並べる行。テストで探す行や、表示を変えた行は on にする。 */
  heading: string
  lines: { text: string; on: boolean }[]
}

/** PDFから取り出した文字のうち、題名、あて先、番号、合計の行。品目と消費税の行は省く。 */
const extracted = (text: string) =>
  text.split('\n').flatMap((line) => (/求書|ホテル|^合計/.test(line) ? { text: line, on: /番号|合計/.test(line) } : []))

export function pageOf({ topic, font, note }: PdfView): Page {
  if (topic === 'font') {
    const good = font === 'noto'
    return {
      image: good ? noto : none,
      alt: good ? '請求書のPDF。湖畔ホテルの名前、請求書の番号、品目の表を読める' : '請求書のPDF。日本語の字がすべて四角になり、数字と記号だけを読める',
      heading: 'PDFから取り出した文字（一部）',
      lines: extracted(data[font].text),
      good,
      text: good ? '日本語も表示されました。' : '日本語の字がすべて□になりました。金額と請求書の番号は、文字として取り出せます。',
    }
  }
  const good = note === 'text'
  return {
    image: good ? noteText : noteHtml,
    alt: good ? '請求書のPDFの下の部分。合計は40,608円で、備考に入力されたCSSがそのまま文字で表示されている' : '請求書のPDFの下の部分。合計が10,608円と表示されている',
    heading: '取引先が入力した備考',
    lines: data.notes.rewriting.split('\n').map((text, i) => ({ text, on: i > 0 })),
    good,
    text: good ? '入力されたCSSは文字のまま表示され、合計は40,608円です。' : 'PDFの合計は10,608円です。データベースの請求額は40,608円のまま変わっていません。',
  }
}
