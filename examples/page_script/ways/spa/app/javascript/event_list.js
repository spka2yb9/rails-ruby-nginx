import { element, getJson } from "helpers"

export async function showList(app) {
  const list = document.createElement("ul")
  for (const event of await getJson("/api/events")) {
    const item = document.createElement("li")
    item.append(element("a", event.title, { href: `/events/${event.id}` }))
    list.append(item)
  }
  document.title = "イベントの予約"
  app.replaceChildren(element("h1", "イベントの一覧"), list)
}
