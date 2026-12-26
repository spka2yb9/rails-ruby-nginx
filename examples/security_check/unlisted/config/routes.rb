Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check
  resources :events, only: [:index, :show]
  resources :reservations, only: [:show] do
    get :cancel, on: :member
  end
  get "/login", to: "logins#new"
  post "/login", to: "logins#create"
  namespace :host do
    resources :events, only: [] do
      resources :reservations, only: [:index]
      resources :roster_imports, only: [:show]
      resource :photo, only: [:create]
      resource :photo_list, only: [:show]
    end
  end
  namespace :api do
    namespace :v1 do
      resources :events, only: [] do
        resources :reservations, only: [:create]
      end
    end
  end
  post "/csp_reports", to: "csp_reports#create"
end
