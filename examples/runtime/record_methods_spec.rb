require_relative "database"
require "open3"

db = ActiveRecord::Base.lease_connection
abort "空のデータベースを指定してください" unless db.tables.empty?
ActiveRecord::Schema.define do
  create_table :events
  create_table :reservations do |t|
    t.references :event, foreign_key: true, null: false
    t.string :status, null: false
  end
end
db.execute("INSERT INTO events (id) VALUES (7), (8)")
db.execute(<<~SQL)
  INSERT INTO reservations (id,event_id,status) VALUES
    (1,7,'cancelled'), (2,7,'confirmed'), (3,7,'confirmed'), (4,8,'confirmed')
SQL
data = {ruby: RUBY_VERSION, rails: ActiveRecord.version.to_s,
        mysql: db.select_value("SELECT VERSION()"), samples: []}
RSpec.describe "モデルの宣言とRailsが定義するメソッド" do
  [false, true].repeated_permutation(2) do |many, one|
    %w[none direct concern].each do |scope|
      it "has_many=#{many} belongs_to=#{one} scope=#{scope}" do
        args = [("many" if many), ("one" if one), scope].compact
        text, status = Open3.capture2(RbConfig.ruby, File.join(__dir__, "methods.rb"), *args)
        expect(status).to be_success
        row = JSON.parse(text, symbolize_names: true)
        named = scope != "none"
        expect(row[:access][:value]).to eq(many ? "ActiveRecord::Associations::CollectionProxy" : nil)
        expect(row[:access][:sql]).to be_empty
        expect(row[:ids][:value]).to eq(many ? [1, 2, 3] : nil)
        expect(row[:parent][:value]).to eq(one ? 7 : nil)
        expect(row[:all][:value]).to eq(named ? [2, 3, 4] : nil)
        expect(row[:roster][:value]).to eq(many && named ? [2, 3] : nil)
        expect(row[:roster][:sql].length).to eq(many && named ? 1 : 0)
        expect(row[:roster][:missing]).to eq(!many ? "reservations" : ("confirmed" unless named))
        expect(row[:included]).to eq(scope == "concern")
        data[:samples] << row
      end
    end
  end

  after(:context) do
    next unless data[:samples].length == 12
    data[:samples].sort_by! { |v| [v[:many] ? 1 : 0, v[:one] ? 1 : 0, v[:scope]] }
    File.write(File.join(__dir__, "methods.json"), JSON.pretty_generate(data)+"\n")
  end
end
