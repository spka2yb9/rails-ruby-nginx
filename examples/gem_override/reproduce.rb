require "bundler/inline"

gemfile do
  source "https://rubygems.org"
  gem "label_printer", "1.4.0"
end

data = LabelPrinter::Label.new("19:00\u301C21:00").to_data
puts data.encode("UTF-8")
# 期待する結果　19:00～21:00
# 実際の結果　　19:00?21:00
