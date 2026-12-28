# frozen_string_literal: true

require_relative "../app"

#region spec
RSpec.describe "config/personal_data.yml" do
  it "文字や日付のカラムが、すべて載っている" do
    listed = YAML.load_file("config/personal_data.yml").keys
    Rails.application.eager_load!
    ActiveRecord::Base.descendants.select(&:table_exists?).each do |model|
      model.columns.each do |column|
        next unless [:string, :text, :json, :date].include?(column.type)

        expect(listed).to include("#{model.table_name}.#{column.name}")
      end
    end
  end
end
#endregion
