//#region cable
import { createConsumer } from "@rails/actioncable"

const seats = document.querySelector("[data-seats-url]")

createConsumer().subscriptions.create(
  { channel: "SeatsChannel", event_id: 7 },
  {
    received(body) {
      seats.textContent = `残り${body.seats_left}人`
    },
  },
)
//#endregion
