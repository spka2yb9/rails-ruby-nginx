# frozen_string_literal: true

require "active_record"

# 記録ではActive Recordのrailtieを読み込まないので、load_defaults 8.1 が変える設定のうち、
# 保存と関連付けに関わるものをここで指定する。第43〜46章の実行記録で使う。
ActiveRecord::Base.belongs_to_required_by_default = true
ActiveRecord::Base.partial_inserts = false
ActiveRecord::Base.has_many_inversing = true
ActiveRecord::Base.automatic_scope_inversing = true
ActiveRecord.belongs_to_required_validates_foreign_key = false

# エラーの文は、第12章で日本語にしたアプリと同じように日本語で記録する。
I18n.load_path << File.expand_path("ja.yml", __dir__)
I18n.default_locale = :ja
