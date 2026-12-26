class ClubLinksController < ApplicationController
  def show; end

  #region create
  def create
    unless @account.authenticate(params[:password])
      return redirect_to club_link_path, alert: "パスワードが違います。"
    end

    club_login = ClubLogin.start
    session[:club_login] = club_login.values.merge("linking" => true)
    redirect_to club_login.url, allow_other_host: true, status: :see_other
  end
  #endregion
end
