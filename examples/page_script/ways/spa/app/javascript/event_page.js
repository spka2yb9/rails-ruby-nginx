import { element, getJson, postJson } from "helpers"

let timer

export async function showEvent(app, id) {
  clearInterval(timer)
  const event = await getJson(`/api/events/${id}`)
  const message = element("p", "", { role: "status" })
  const seats = element("p", `残り${event.seats_left}人`)
  const form = entryForm(id, message)
  document.title = event.title
  app.replaceChildren(
    message,
    element("h1", event.title),
    element("p", event.schedule),
    seats,
    form,
    element("a", "イベントの一覧", { href: "/events" }),
  )
  timer = setInterval(async () => {
    const latest = await getJson(`/api/events/${id}`)
    seats.textContent = `残り${latest.seats_left}人`
  }, 30_000)
}

function entryForm(id, message) {
  const form = document.createElement("form")
  const label = element("label", "名前")
  const input = document.createElement("input")
  Object.assign(input, { name: "name", required: true })
  label.append(input)
  form.append(label, element("button", "申し込む"))
  form.addEventListener("submit", async (event) => {
    event.preventDefault()
    const response = await postJson(`/api/events/${id}/reservations`, { name: input.value })
    const body = await response.json()
    message.textContent = response.ok ? "受け付けました" : body.message
  })
  return form
}
