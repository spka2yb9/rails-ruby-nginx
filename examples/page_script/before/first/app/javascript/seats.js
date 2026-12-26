const seats = document.querySelector("[data-seats-url]")
const url = seats.dataset.seatsUrl

async function updateSeats() {
  const response = await fetch(url)
  const body = await response.json()
  seats.textContent = `残り${body.seats_left}人`
}

setInterval(updateSeats, 30_000)
