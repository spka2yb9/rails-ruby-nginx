Rails.application.routes.draw do
  if OPTION == "login"
    #region sessions
    devise_for :users, controllers: {sessions: "users/sessions"}
    #endregion
  else
    devise_for :users
  end
  resources :reservations, only: %i[index show]
  root "reservations#index"
end
