# frozen_string_literal: true

class SignupsController < SignupBaseController
  #region guard
  rate_limit to: 5, within: 1.minute, only: :create
  before_action :check_captcha, only: :create

  private

  def check_captcha
    return if Captcha.passed?(params["cf-turnstile-response"])

    @signup = SignupForm.new(signup_params)
    @signup.errors.add(:base, "送信を確認できませんでした。もう一度送信してください")
    render :new, status: 422
  end
  #endregion
end
