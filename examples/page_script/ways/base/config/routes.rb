Rails.application.routes.draw do
  resources :events, only: [:index, :show] do
    resource :seats, only: [:show]
    resources :reservations, only: [:create]
  end
  namespace :api do
    resources :events, only: [:index, :show] do
      resources :reservations, only: [:create]
    end
  end
end
