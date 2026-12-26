Rails.application.routes.draw do
  resources :logins, only: :create

  namespace :host do
    resources :events, only: [] do
      resource :roster, only: :show
    end
  end
end
