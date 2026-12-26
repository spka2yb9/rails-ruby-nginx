class LoginsController < ApplicationController
  skip_before_action :require_account

  def new; end

  # 記録用。/login?name=伊藤 のように、ログインする人をURLで指定する。
  def create
    reset_session
    sign_in Account.new(params.expect(:name))
    redirect_to event_path(7), status: :see_other
  end
end
