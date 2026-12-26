Rails.application.routes.draw do
  resources :events, only: [] do
    resources :reservations, only: %i[new create show]
  end
end
