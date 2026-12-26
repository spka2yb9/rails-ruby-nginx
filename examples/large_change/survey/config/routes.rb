Rails.application.routes.draw do
  resources :logins, only: :create
  resources :reservations, only: [] do
    resource :survey_answer, only: %i[new create]
  end

  namespace :host do
    resources :events, only: [] do
      resource :roster, only: :show
      resource :survey, only: %i[show create]
    end
  end
end
