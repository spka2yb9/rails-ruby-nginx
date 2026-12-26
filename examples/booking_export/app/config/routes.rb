Rails.application.routes.draw do
  resource :login, only: :create
  namespace :host do
    resource :booking_csv, only: :show
    #region exports
    resources :booking_exports, only: [:create, :show] do
      get :file, on: :member
    end
    #endregion
  end
  #region disk
  # 開発環境のディスクに保存したファイルの、期限付きのURL
  get "/rails/active_storage/disk/:encoded_key/*filename",
      to: "active_storage/disk#show", as: :rails_disk_service
  #endregion
end
