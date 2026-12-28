# frozen_string_literal: true

# 第55章。Sidekiqの管理画面をルートに組み込み、運営の担当者だけが開けるようにする。
#region guard
require "sidekiq/web"

operator = lambda do |request|
  login = Login.where("expires_at > ?", Time.current)
               .find_by(id: request.session[:login_id])
  login&.account&.operator?
end

Rails.application.routes.draw do
  constraints(operator) { mount Sidekiq::Web => "/sidekiq" }
end
#endregion
