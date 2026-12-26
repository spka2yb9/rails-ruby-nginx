const result = document.querySelector("#result")

//#region seats
async function showSeats() {
  const response = await fetch("https://events.example.com/events/7/seats")
  const body = await response.json()
  result.textContent = `残り${body.seats_left}人`
}
//#endregion

//#region book
const token = "SAMPLE-TOKEN"

async function book() {
  const response = await fetch(
    "https://events.example.com/api/v1/events/7/reservations",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reservation: { email: "mori@example.test", name: "森" } }),
    },
  )
  const body = await response.json()
  result.textContent = `予約番号${body.reservation.id}で受け付けました`
}
//#endregion

document.querySelector("#show").addEventListener("click", showSeats)
document.querySelector("#book").addEventListener("click", book)
