Rails.application.routes.draw do
  draw :trial
  resources :events, only: [:index]
  get "/login", to: "logins#new"
  post "/login", to: "logins#create"
  resource :login_code, only: [:new, :create]
  #region routes
  resource :club_login, only: [:create] do
    get :callback
    post :token
  end
  resource :club_link, only: [:show, :create]
  resource :club_logout, only: [:create]
  #endregion
  scope "/organizations/:organization_id", module: :host do
    resources :events, only: [] do
      resource :roster, only: [:show]
    end
  end
end
