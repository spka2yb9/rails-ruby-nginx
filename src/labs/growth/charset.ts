import emoji from '../../../examples/emoji_name/records.json'
import type { SwapWay } from './tables'

type Said = [text: string, tone?: 'good' | 'bad']
export const emojiData = emoji

/* 備考を1文字ずつUTF-8のバイトに変え、テーブルに保存できるかを調べる */
export const charsets = [
  { value: 'utf8mb3', label: 'utf8mb3' },
  { value: 'utf8mb4', label: 'utf8mb4' },
] as const
export type Charset = (typeof charsets)[number]['value']
const limits: Record<Charset, number> = { utf8mb3: 3, utf8mb4: 4 }
const encode = (text: string) => [...new TextEncoder().encode(text)]
const hex = (byte: number) => byte.toString(16).toUpperCase().padStart(2, '0')

export const charsOf = (text: string, charset: Charset) =>
  [...text].map((char) => {
    const bytes = encode(char)
    // 絵文字の後ろに付く記号や空白は、文字の番号を表示する。
    const name = /[\p{C}\p{M}\p{Z}]/u.test(char) ? 'U+' + char.codePointAt(0)!.toString(16).toUpperCase() : char
    return { name, bytes: bytes.map(hex), fits: bytes.length <= limits[charset] }
  })

/** MySQLのエラーメッセージ。最初の保存できない文字から、6バイト目までを表示する。 */
export function noteError(text: string, charset: Charset) {
  const chars = [...text]
  const at = chars.findIndex((char) => encode(char).length > limits[charset])
  if (at < 0) return
  const rest = encode(chars.slice(at).join(''))
  const shown = rest.slice(0, 6).map((b) => (b > 31 && b < 127 ? String.fromCharCode(b) : '\\x' + hex(b)))
  return `Mysql2::Error: Incorrect string value: '${shown.join('')}${rest.length > 6 ? '...' : ''}' for column 'note' at row 1`
}

export function describeNote(text: string, charset: Charset): Said {
  const char = charsOf(text, charset).find(({ fits }) => !fits)
  if (char) return [`「${char.name}」は4バイトなので保存できず、500エラーになりました。`, 'bad']
  return charset === 'utf8mb4' ? ['1文字に4バイトまで使えるので、保存できました。', 'good'] : ['どの文字も3バイト以内なので、保存できました。']
}

/* 「はは」と「ぱぱ」があるタグのテーブルの照合順序を変える */
export const collations = [
  { value: 'utf8mb4_0900_ai_ci', label: 'utf8mb4_0900_ai_ci' },
  { value: 'utf8mb4_general_ci', label: 'utf8mb4_general_ci' },
] as const
export type Collation = (typeof collations)[number]['value']

const tags = emoji.found[0][0].toString().split(',')
const runs: Record<Collation, Record<SwapWay, { message?: string; names: string[] }>> = {
  utf8mb4_0900_ai_ci: {
    direct: { message: emoji.same_value.class + '\n  ' + emoji.same_value.message, names: tags },
    tool: { message: emoji.tool.last, names: emoji.tool.names },
  },
  utf8mb4_general_ci: {
    direct: { names: emoji.general.names },
    tool: { message: emoji.general.tool.last.replace('stickers', 'tags'), names: emoji.general.tool.names },
  },
}
export const convertRun = (way: SwapWay, collation: Collation) => {
  const { message, names } = runs[collation][way]
  return { message, rows: tags.map((name, i) => [String(i + 1), name, names.includes(name) ? name : '行がない']) }
}
export const convertCode = (way: SwapWay, collation: Collation) => {
  const change = `CONVERT TO CHARACTER SET utf8mb4\n  COLLATE ${collation}`
  return way === 'direct'
    ? `ALTER TABLE tags\n  ${change}`
    : `pt-online-schema-change \\\n  --alter "${change.replace('\n  ', '\n    ')}" \\\n  --execute --no-version-check \\\n  F=/etc/pt/my.cnf,D=app_production,t=tags`
}
export function describeConvert(way: SwapWay, collation: Collation): Said {
  if (collation === 'utf8mb4_general_ci') return ['2行とも残り、文字コードが utf8mb4 に変わりました。', 'good']
  return way === 'direct'
    ? ['同じ値になる行があるのでエラーになり、テーブルは変わりませんでした。']
    : ['成功したと表示されましたが、「ぱぱ」の行がなくなりました。', 'bad']
}

/** 照合順序ごとに、同じ文字として扱うか */
export const compareRows = () =>
  Object.entries(emoji.compare).map(([collation, same]) => [collation, ...[same.kana, same.katakana, same.emoji, same.letters].map((v) => (v ? '同じ' : '違う'))])
