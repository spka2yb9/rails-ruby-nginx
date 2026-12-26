Rails.application.configure do
  config.enable_reloading = true
  config.eager_load = false
  config.consider_all_requests_local = true
  config.colorize_logging = false
  # 次の2つは、rails new で作られる設定と同じ。ログに出すパラメータのうち、トークンの値を隠す。
  config.filter_parameters += [:token]
  # HTMLに、使われたビューのファイル名をコメントで入れる。
  config.action_view.annotate_rendered_view_with_filenames = true
end
