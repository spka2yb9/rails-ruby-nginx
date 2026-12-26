Rails.application.routes.draw do
  get "/events/:id", to: "events#show"
end
