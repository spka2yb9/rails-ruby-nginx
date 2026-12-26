# 実行記録を作るときだけ使う。サーバー役のコンテナに /lab があれば、時刻を固定し、指示された位置で処理を止める。
if File.exist?("/lab/now")
  require "active_support/testing/time_helpers"
  Rails.application.config.after_initialize do
    Object.new.extend(ActiveSupport::Testing::TimeHelpers).travel_to(Time.iso8601(File.read("/lab/now").strip))
  end
end
if File.exist?("/lab/hold")
  Rails.application.config.to_prepare do
    OutboundMessage.singleton_class.prepend(Module.new do
      def insert_all(...)
        File.write("/lab/held", "")
        sleep
      end
    end)
  end
end
