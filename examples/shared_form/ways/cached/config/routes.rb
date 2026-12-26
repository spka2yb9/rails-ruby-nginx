Rails.application.routes.draw do
  #region seats
  resources :events, only: [:index, :show] do
    resource :seats, only: [:show]
  end
  #endregion
  resources :events, only: [] do
    resources :reservations, only: [:create]
    resource :seat_stream, only: [:show]
  end
  namespace :api do
    namespace :v1 do
      resources :events, only: [] do
        resources :reservations, only: [:create]
      end
    end
  end
  resource :csrf_token, only: [:show]
  get "/me", to: "mes#show"
  get "/login", to: "logins#new"
  post "/login", to: "logins#create"
  namespace :host do
    resources :events, only: [] do
      resources :reservations, only: [:index]
    end
  end
end
