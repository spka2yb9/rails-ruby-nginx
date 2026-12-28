# frozen_string_literal: true

# 名前かメールアドレスを含む値を、すべてのモデルから探す。復元したデータベースで実行する。
#region search
words = ["佐々木", "sasaki@example.test"]
Rails.application.eager_load!
ActiveRecord::Base.descendants.each do |model|
  next unless model.table_exists? && model.primary_key

  model.unscoped.find_each do |row|
    row.attributes.each do |name, value|
      next unless words.any? { |word| value.to_s.include?(word) }

      puts "#{model.table_name} #{row.id} #{name}"
    end
  end
end
#endregion
