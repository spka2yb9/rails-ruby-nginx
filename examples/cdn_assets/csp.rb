# record.mjs が実行する。第53章のCSPと、CDNを許可したCSPのヘッダーの値を、1行ずつ出力する。
require "bundler/setup"
require "action_dispatch"

policy = ActionDispatch::ContentSecurityPolicy.new
policy.default_src :self
policy.script_src :self
policy.object_src :none
policy.base_uri :self
policy.frame_ancestors :self
puts policy.build(nil, "n1", %w[script-src])
#region cdn
policy.default_src :self, "https://cdn.example.net"
policy.script_src :self, "https://cdn.example.net"
#endregion
puts policy.build(nil, "n1", %w[script-src])
