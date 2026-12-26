class LoginsController < ApplicationController
  skip_before_action :require_account

  def new; end

  def create
    reset_session
    sign_in Account.new(2)
    redirect_to event_path(7), status: :see_other
  end
end
