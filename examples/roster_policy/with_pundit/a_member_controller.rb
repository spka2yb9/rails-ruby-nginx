class MemberController < ::MemberController
  #region pundit
  include Pundit::Authorization
  rescue_from(Pundit::NotAuthorizedError) { head 403 }

  private

  # ポリシーに渡す会員。何も書かなければ current_user が使われる
  def pundit_user
    @account
  end
  #endregion
end
