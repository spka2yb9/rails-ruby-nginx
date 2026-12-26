const list = document.querySelector("#names")

async function showNames() {
  const response = await fetch(list.dataset.url)
  //#region loop
  for (const reservation of await response.json()) {
    const item = document.createElement("li")
    item.textContent = reservation.name
    list.append(item)
  }
  //#endregion
}

if (list) showNames()
