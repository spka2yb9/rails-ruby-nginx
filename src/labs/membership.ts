export type SessionState = 'none' | 'active' | 'revoked'
export type Device = 'phone' | 'computer'
export type Devices = Record<Device, SessionState>
export const signedOut: Devices = { phone: 'none', computer: 'none' }

export function switchLogin(devices: Devices, which: Device): Devices {
  return { ...devices, [which]: devices[which] === 'active' ? 'none' : 'active' }
}
export function revoke(devices: Devices): Devices {
  const expire = (device: Device) => (devices[device] === 'active' ? 'revoked' : devices[device])
  return { phone: expire('phone'), computer: expire('computer') }
}
export const capacity = 2
type Ticket = { id: number; account: number; name: string; status: 'confirmed' | 'cancelled' }
type BookingChange = { id: number; action: 'renamed' | 'cancelled' | 'booked'; account: number }
export type Ledger = { tickets: Ticket[]; changes: BookingChange[] }
export type Edit = { action: 'rename'; name: string } | { action: 'cancel' | 'rebook' | 'other' }
export function initialLedger(name = '青木 葵'): Ledger {
  return {
    tickets: [
      { id: 1, account: 101, name, status: 'confirmed' },
      { id: 2, account: 102, name: '伊藤', status: 'confirmed' },
    ],
    changes: [],
  }
}
export const participants = (ledger: Ledger) => ledger.tickets.filter((t) => t.status === 'confirmed')
export const mine = (ledger: Ledger) => ledger.tickets.findLast((t) => t.account === 101)!
export function editReservation(
  ledger: Ledger,
  input: Edit,
  closed: boolean,
): { ledger: Ledger; message: string; error: boolean } {
  const fail = (message: string) => ({ ledger, message, error: true })
  const ok = (tickets: Ticket[], change: BookingChange, message: string) => ({
    ledger: { tickets, changes: [...ledger.changes, change] },
    message,
    error: false,
  })
  if (closed) return fail('締め切り後のため、受け付けられません。名簿と履歴は変わりません。')
  const current = mine(ledger)
  const { id, account } = current
  if (input.action === 'rebook' || input.action === 'other') {
    const own = input.action === 'rebook'
    const active = participants(ledger)
    if (active.length >= capacity) return fail('満席のため、予約を追加できませんでした。')
    const actor = own ? 101 : 105
    if (active.some((t) => t.account === actor)) return fail('すでに予約があります。')
    const next = ledger.tickets.at(-1)!.id + 1
    const name = own ? current.name : '森'
    return ok(
      [...ledger.tickets, { id: next, account: actor, name, status: 'confirmed' }],
      { id: next, account: actor, action: 'booked' },
      name + ' さんの新しい予約番号は #' + next + ' です。',
    )
  }
  if (current.status === 'cancelled') return fail('この予約はすでにキャンセルされています。')
  if (input.action === 'rename') {
    const name = input.name.trim()
    if (!name) return fail('名前が空欄です。入力してからもう一度「名前を変更」を押してください。')
    if (name === current.name) return fail('今と同じ名前です。新しい名前を入力してください。')
    return ok(
      ledger.tickets.map((t) => (t.id === id ? { ...t, name } : t)),
      { id, account, action: 'renamed' },
      '名前を変更しました。予約番号は #' + id + ' のままです。',
    )
  }
  return ok(
    ledger.tickets.map((t) => (t.id === id ? { ...t, status: 'cancelled' } : t)),
    { id, account, action: 'cancelled' },
    '予約 #' + id + ' をキャンセルしました。空席が1つ増えました。',
  )
}
