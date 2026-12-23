require_relative "config/environment"
#region map
# 予約完了画面に表示する地図の設定。webロールのサーバーだけで使うので、Pumaの起動時に読み込む。
Rails.configuration.x.map = YAML.load_file("/srv/events/shared/config/map.yml")
#endregion
run Rails.application
