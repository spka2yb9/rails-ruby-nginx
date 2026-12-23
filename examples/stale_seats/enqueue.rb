# frozen_string_literal: true

# Sidekiqのジョブをキューに入れ、成功したか、発生した例外のクラスを出力する。
require "sidekiq"
Sidekiq.configure_client { |config| config.redis = {url: ENV.fetch("REDIS_URL"), size: 1} }
Sidekiq.default_configuration.logger = Logger.new(IO::NULL)
begin
  puts Sidekiq::Client.push("class" => "ConfirmationJob", "args" => [1]) ? "enqueued" : "skipped"
rescue => e
  puts e.class
end
