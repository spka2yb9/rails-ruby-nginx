Rails.application.routes.draw do
  resources :reservations, only: :show
  get "/health/tasks", to: "health#tasks"
end
