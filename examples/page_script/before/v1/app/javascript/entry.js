const form = document.querySelector("#entry")
const message = document.querySelector("#entry-message")

async function send(event) {
  event.preventDefault()
  const response = await fetch(form.action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: form.elements.name.value }),
  })
  const body = await response.json()
  message.textContent = `予約番号${body.id}で受け付けました`
}

if (form) form.addEventListener("submit", send)
