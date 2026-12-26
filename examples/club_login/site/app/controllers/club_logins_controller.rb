class ClubLoginsController < ApplicationController
  skip_before_action :require_account

  #region create
  def create
    club_login = ClubLogin.start
    session[:club_login] = club_login.values
    redirect_to club_login.url, allow_other_host: true, status: :see_other
  end
  #endregion

  #region callback
  def callback
    values = session.delete(:club_login) || {}
    claims = ClubLogin.new(values).finish(params)
    link(claims) if values["linking"]
    enter(claims)
  rescue ClubLogin::Refused => e
    Rails.logger.warn("club_login refused: #{e.message}")
    redirect_to login_path, alert: "ログインできませんでした。もう一度お試しください。"
  end
  #endregion

  #region token
  def token
    values = session.delete(:club_login) || {}
    enter(ClubLogin.new(values).verify(params[:id_token]))
  rescue ClubLogin::Refused => e
    Rails.logger.warn("club_login refused: #{e.message}")
    redirect_to login_path, alert: "ログインできませんでした。もう一度お試しください。"
  end
  #endregion

  private

  #region enter
  def enter(claims)
    identity = Identity.find_by(issuer: claims["iss"], subject: claims["sub"])
    unless identity
      return redirect_to login_path, alert: "先に、会員の画面で連携してください。"
    end

    start_login(identity.account, identity:)
    redirect_to events_path
  end
  #endregion

  #region link
  def link(claims)
    account = current_login&.account or return
    account.identities.find_or_create_by!(issuer: claims["iss"],
                                          subject: claims["sub"])
  end
  #endregion
end
