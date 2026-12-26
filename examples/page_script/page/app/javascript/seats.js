const seats = document.querySelector("[data-seats-url]")

async function updateSeats() {
  const response = await fetch(seats.dataset.seatsUrl)
  if (!response.ok) return
  const body = await response.json()
  seats.textContent = `残り${body.seats_left}人`
}

if (seats) setInterval(updateSeats, 30_000)
