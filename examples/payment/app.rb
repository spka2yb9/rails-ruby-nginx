# frozen_string_literal: true

# 決済サービスの章で使うアプリ。実行記録のスクリプトと、別のプロセスで実行するRSpecの両方から読み込む。
require_relative "../notices/boot"
require_relative "../idempotency/relay"
require_relative "../outbox/outbound_message"
require_relative "minato"
require_relative "checkout"
require_relative "payment"
require_relative "webhooks"
require_relative "stub_minato"
