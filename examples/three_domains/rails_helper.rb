# frozen_string_literal: true

# overlap_spec.rb を実行するための設定。第41章の spec/rails_helper.rb と同じように、テスト1件ごとにロールバックする。
require "rspec/rails"
RSpec.configure { |config| config.use_transactional_fixtures = true }
