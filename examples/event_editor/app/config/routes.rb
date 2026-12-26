Rails.application.routes.draw do
  resources :events do
    member do
      get :delete
      post :call_off
    end
  end
end
