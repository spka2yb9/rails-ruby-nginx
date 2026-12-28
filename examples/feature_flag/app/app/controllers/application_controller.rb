class ApplicationController < ActionController::Base
  helper_method :feature?
  # 第13章のログインの代わりに、会員IDをヘッダーで受け取る。
  before_action { @account = Account.find_by(id: request.headers["X-Member"]) }

  private

  #region feature
  def feature?(name)
    @features ||= Hash.new do |all, key|
      all[key] = Feature.enabled?(key, @account)
    end
    @features[name]
  end
  #endregion
end
