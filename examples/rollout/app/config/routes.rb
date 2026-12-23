Rails.application.routes.draw do
  get "/up", to: "rails/health#show"
  get "/events/:id", to: "events#show"
  get "/events/:id/guide", to: "events#guide"
  post "/events/:event_id/reservations", to: "reservations#create"
  get "/reservations/:id", to: "reservations#show"
end
