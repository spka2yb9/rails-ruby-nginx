export function element(name, text, attributes = {}) {
  const node = document.createElement(name)
  node.textContent = text
  return Object.assign(node, attributes)
}

export async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" } })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.json()
}

export function postJson(url, body) {
  const token = document.querySelector("meta[name=csrf-token]").content
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-CSRF-Token": token,
    },
    body: JSON.stringify(body),
  })
}
