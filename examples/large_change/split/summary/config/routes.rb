Rails.application.routes.draw do
  resources :logins, only: :create
  get "/surveys/:token", to: "survey_answers#new", as: :survey
  post "/surveys/:token", to: "survey_answers#create"

  namespace :host do
    resources :events, only: [] do
      resource :roster, only: :show
      resource :survey, only: %i[show create]
    end
  end
end
