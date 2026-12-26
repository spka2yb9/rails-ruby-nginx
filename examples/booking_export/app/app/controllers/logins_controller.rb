class LoginsController < ApplicationController
  skip_before_action :require_account
  skip_forgery_protection

  def create
    account = Account.authenticate_by(email: params[:email], password: params[:password])
    return head 401 unless account

    reset_session
    session[:login_id] = account.logins.create!(expires_at: 30.days.from_now).id
    head 204
  end
end
