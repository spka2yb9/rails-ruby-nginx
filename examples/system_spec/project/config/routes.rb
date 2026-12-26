Rails.application.routes.draw do
  get "/login", to: "logins#new"
  post "/login", to: "logins#create"
  resources :events, only: [:show] do
    resources :reservations, only: [:create]
  end
end
