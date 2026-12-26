#region helpers
module AccessHelpers
  ROLES = [nil, "aoki", "host", "other"].freeze

  # 名前を渡すと、その人でログインしたセッションを返す
  def visitor(name)
    session = open_session
    login = {email: "#{name}@example.test", password: PASSWORD}
    session.post "/login", params: login if name
    session
  end

  # 4人が同じページを開いたときのステータスコードを並べる
  def statuses(path)
    ROLES.map { |name| visitor(name).get(path.gsub(/:\w+/, "1")) }
  end

  # ルーティングから、GETで開くページのパスを取り出す
  def app_paths
    Rails.application.routes.routes
      .select { |route| route.verb == "GET" }
      .map { |route| route.path.spec.to_s.delete_suffix("(.:format)") }
  end
end
#endregion
