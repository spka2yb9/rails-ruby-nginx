/** 第89章「取引先のチェックシート」。同じ質問への答えを、調べる前と後で比べる */
export type Question = 'disk' | 'restore' | 'building' | 'notice'
export type Answer = 'draft' | 'checked'

export const questions: { value: Question; label: string }[] = [
  { value: 'disk', label: 'データの暗号化' },
  { value: 'restore', label: 'バックアップ' },
  { value: 'building', label: 'データセンター' },
  { value: 'notice', label: '事故の連絡' },
]
export const answers: { value: Answer; label: string }[] = [
  { value: 'draft', label: '後輩の下書き' },
  { value: 'checked', label: '調べて直した答え' },
]

type Case = { ask: string; draft: string; found: string; checked: string; text: Record<Answer, string> }
const cases: Record<Question, Case> = {
  disk: {
    ask: '保存している個人情報を暗号化していますか',
    draft: 'はい',
    found: '名簿のファイルはS3で暗号化している。予約のDBのディスクは暗号化していない',
    checked:
      '一部だけ実施しています。名簿のファイルは暗号化しています。予約のDBのディスクは暗号化していませんが、接続できるのは予約サービスのサーバーだけです。9月30日までに、暗号化したDBへ切り替えます',
    text: {
      draft: '市は、予約のDBも暗号化されていると考えて募集を続けます。',
      checked: '市は、できていない範囲と直す日を知ったうえで、募集を続けるかを決められます。',
    },
  },
  restore: {
    ask: 'バックアップから元に戻せることを、年に1回以上確かめていますか',
    draft: 'はい。毎日バックアップを作っています',
    found: '7月10日のインシデントで、別のサーバーに復元した。14時33分に始め、15時6分に予約がそろった（第87章）',
    checked: 'はい。最後に確かめたのは2027年7月10日です。別のサーバーに復元し、33分かかりました',
    text: {
      draft: 'バックアップを作っていることは伝わりますが、元に戻せるかを確かめたかどうかは分かりません。',
      checked: '確かめた日と、復元にかかる時間が伝わります。',
    },
  },
  building: {
    ask: 'データセンターに入れる人を制限していますか',
    draft: 'いいえ。調べる方法がありません',
    found: '建物と機器を管理しているのはAWS。外部の監査の結果は、公開されているSOC 3の報告書に書いてある',
    checked:
      'はい。AWSのデータセンターを使っていて、入れる人はAWSが制限しています。外部の監査の結果は、AWSが公開しているSOC 3の報告書で確認できます',
    text: {
      draft: '市は、誰でもサーバーに触れると受け取ります。実際には、AWSが入れる人を制限しています。',
      checked: '誰が管理しているかと、市が自分で確認できる資料が伝わります。',
    },
  },
  notice: {
    ask: '個人情報が漏れたおそれがあるとき、24時間以内に連絡しますか',
    draft: 'はい',
    found: '市との契約書には「速やかに連絡する」と書いてあり、時間の決まりはない',
    checked: '（開発チームは書かずに、法務の担当者へ渡す）',
    text: {
      draft: '夜間や休日も24時間以内に連絡すると、契約の担当者が知らないうちに約束しています。',
      checked: '契約書の期限と、休日に連絡できる人を確かめてから、法務の担当者が答えます。',
    },
  },
}

export function sheetResult(question: Question, answer: Answer) {
  const { ask, draft, found, checked, text } = cases[question]
  return {
    ok: answer === 'checked',
    text: text[answer],
    rows: [
      ['質問', ask],
      ['調べた結果', answer === 'draft' ? '調べていない' : found],
      ['答え', answer === 'draft' ? draft : checked],
    ],
  }
}
