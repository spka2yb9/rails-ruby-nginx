Rails.application.routes.draw do
  #region routes
  constraints host: "yoyaku.satoyama.example" do
    root "old_pages#top", as: :old_root
    get "walk.php", to: "old_pages#walk"
    get "*path", to: "old_pages#missing", format: false
  end
  #endregion
  resources :events, only: [:index, :show]
  root "events#index"
end
