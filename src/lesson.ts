import type { ComponentType } from 'react'
import type { ChapterProps } from './desk'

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
  /** この章で使う考え方を初めて扱った節。例 '16/1' */
  review?: string[]
  /** 何を収録し、何をシミュレーションにしたか */
  environment?: string
}
/** 用語、意味、初めて説明する節 */
export type Term = string[]

/** 章のフォルダに置く info.ts の内容。置くだけで、目次、検索、用語集に加わる。 */
export interface ChapterInfo extends LessonInfo {
  /** 章の本文。開いたときに読み込む。 */
  load: () => Promise<ComponentType<ChapterProps>>
  /** この章で初めて説明する用語 */
  glossary?: Term[]
}
