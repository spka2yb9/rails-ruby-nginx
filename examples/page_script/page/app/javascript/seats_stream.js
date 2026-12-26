const seats = document.querySelector("[data-seats-url]")
//#region stream
const source = new EventSource("/events/7/seat_stream")
source.addEventListener("message", (event) => {
  const body = JSON.parse(event.data)
  seats.textContent = `残り${body.seats_left}人`
})
//#endregion
