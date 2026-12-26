# frozen_string_literal: true

require "bundler/setup"
require "active_support/all"
require "active_record"
require "json"

ActiveRecord::Base.establish_connection(adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root",
                                        password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording", encoding: "utf8mb4")
ActiveRecord::Schema.verbose = false

class Paper < ActiveRecord::Base; end

WAYS = {
  "t.float :unit_price" => ->(t) { t.float :unit_price },
  "t.decimal :unit_price" => ->(t) { t.decimal :unit_price },
  "t.decimal :unit_price, precision: 10, scale: 2" => ->(t) { t.decimal :unit_price, precision: 10, scale: 2 }
}.freeze

runs = WAYS.map do |code, column|
  ActiveRecord::Schema.define { create_table(:papers, force: true, &column) }
  Paper.reset_column_information
  3.times { Paper.create!(unit_price: "0.7") }
  value = Paper.first.unit_price
  found = Paper.where(unit_price: BigDecimal("0.7"))
  {code:, type: Paper.columns_hash["unit_price"].sql_type, class: value.class.name, value: value.to_s, found: found.count, sql: found.to_sql,
   sum: Paper.sum(:unit_price).to_s}
end

data = {ruby: RUBY_VERSION, rails: ActiveRecord::VERSION::STRING, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"), runs:,
        discount: {float: (90 * 0.7).to_s, decimal: (90 * BigDecimal("0.7")).to_s}}
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) << "\n")
puts JSON.pretty_generate(data)
