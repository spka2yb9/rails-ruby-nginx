Rails.application.routes.draw do
  devise_for :users
  resources :reservations, only: [:index, :show]
  root "reservations#index"
end
