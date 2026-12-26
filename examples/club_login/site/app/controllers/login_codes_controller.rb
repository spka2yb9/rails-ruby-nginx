class LoginCodesController < ApplicationController
  skip_before_action :require_account
  before_action :set_pending_account
  #region limit
  rate_limit to: 5, within: 15.minutes, by: -> { @pending.id }, only: :create
  #endregion

  def new; end

  #region create
  def create
    code = params[:code].to_s
    unless @pending.accept_otp?(code) || @pending.use_recovery_code?(code)
      return render :new, status: :unprocessable_content
    end

    start_login(@pending)
    redirect_to events_path, status: :see_other
  end
  #endregion

  private

  #region pending
  def set_pending_account
    waiting = session[:otp]
    if waiting && Time.current.to_i < waiting["until"]
      @pending = Account.find(waiting["account_id"])
    else
      redirect_to login_path
    end
  end
  #endregion
end
