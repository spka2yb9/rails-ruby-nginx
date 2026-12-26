import { showList } from "event_list"
import { showEvent } from "event_page"

const app = document.querySelector("#app")

function showPage() {
  const id = location.pathname.split("/")[2]
  if (id) showEvent(app, id)
  else showList(app)
}

app.addEventListener("click", (event) => {
  const link = event.target.closest("a")
  if (!link) return
  event.preventDefault()
  history.pushState(null, "", link.href)
  showPage()
})
window.addEventListener("popstate", showPage)
showPage()
