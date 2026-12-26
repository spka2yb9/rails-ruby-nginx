Rails.application.routes.draw do
  resource :session
  resources :passwords, param: :token
  resources :reservations, only: [:index, :show]
  root "reservations#index"
end
