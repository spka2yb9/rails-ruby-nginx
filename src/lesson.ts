export interface LessonInfo {
  id: string
  nav: string
  part: string
  title: string
  intro: string
  sections: string[]
  /** 検索に使う言葉。節ごとに一つ。 */
  terms: string[]
  /** 参考資料の名前とURL */
  sources: string[][]
  /** この章で使う考え方を初めて扱った節。例 '15/1' */
  review?: string[]
  /** 何を収録し、何をシミュレーションにしたか */
  environment?: string
  /** 資料を確認した日。例 2026年12月22日 */
  checked?: string
}
/** 用語、意味、初めて説明する節 */
export type Term = string[]
