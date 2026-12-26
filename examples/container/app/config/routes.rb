Rails.application.routes.draw do
  get "up" => "rails/health#show"
  get "ready" => "health#ready"
  resources :events, only: :show do
    get :roster, on: :member
    resource :photo, only: %i[show create]
  end
end
