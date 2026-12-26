class ApplicationController < ActionController::Base
  helper_method :feature?

  private

  #region feature
  def feature?(name)
    @features ||= Hash.new do |all, key|
      all[key] = Feature.enabled?(key, current_account)
    end
    @features[name]
  end
  #endregion

  # 第13章のログインの代わりに、会員IDをヘッダーで受け取る。
  def current_account = @current_account ||= Account.find(request.headers["X-Member"])
end
