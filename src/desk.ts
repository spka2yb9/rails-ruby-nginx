import type { ComponentType } from 'react'

export type Desk = { draft?: string; names: string[]; notes?: Record<number, string> }
export interface ChapterProps {
  tab: number
  desk: Desk
  update: (desk: Desk) => void
}

export type ChapterLoaders = Record<string, () => Promise<ComponentType<ChapterProps>>>

export const freshDesk: Desk = { names: [] }
export function saveGuest(desk: Desk, name: string, note?: string): Desk {
  const names = [...desk.names, name]
  return { names, notes: note ? { ...desk.notes, [names.length]: note } : desk.notes }
}
