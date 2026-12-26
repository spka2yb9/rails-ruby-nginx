Rails.application.routes.draw do
  resources :events, only: %i[index show] do
    resources :reservations, only: :create
  end
  resources :reservations, only: :show
end
