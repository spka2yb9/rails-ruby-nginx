require_relative "rails_helper"

#region spec
flags = YAML.load_file("config/features.yml", permitted_classes: [Date])

RSpec.describe "フィーチャーフラグの期限" do
  flags.each do |name, flag|
    it "#{name} の期限を過ぎていない" do
      expect(Date.current).to be <= flag["remove_by"],
                              "#{name} の期限（#{flag["remove_by"]}）を過ぎました。" \
                              "#{flag["owner"]}が削除してください。"
    end
  end
end
#endregion
