const form = document.querySelector("#entry")
const message = document.querySelector("#entry-message")

async function send(event) {
  event.preventDefault()
  //#region final
  const token = document.querySelector("meta[name=csrf-token]").content
  const response = await fetch(form.action, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-CSRF-Token": token,
    },
    body: JSON.stringify({ name: form.elements.name.value }),
  })
  const body = await response.json()
  message.textContent = response.ok
    ? `予約番号${body.id}で受け付けました`
    : (body.message ?? "送信できませんでした。もう一度お試しください")
  //#endregion
}

if (form) form.addEventListener("submit", send)
