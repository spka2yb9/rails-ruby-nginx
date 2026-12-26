Rails.application.routes.draw do
  devise_for :users
  root to: ->(_) { [200, {}, ["トップページ"]] }
end
