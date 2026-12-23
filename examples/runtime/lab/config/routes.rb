Rails.application.routes.draw do
  get "/roster", to: "roster#show"
end
