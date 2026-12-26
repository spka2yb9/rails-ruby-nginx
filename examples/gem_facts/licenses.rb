# bin/licenses　使っているgemのライセンスを、チームで決めた一覧と比べる
require "bundler"

ALLOWED = %w[MIT Ruby BSD-2-Clause BSD-3-Clause Apache-2.0].freeze

specs = Bundler.load.specs.reject { |spec| spec.name == "bundler" }
unknown = specs.reject { |spec| spec.licenses.intersect?(ALLOWED) }
unknown.each do |spec|
  names = spec.licenses.empty? ? "書かれていない" : spec.licenses.join("、")
  puts "#{spec.name} #{spec.version}　#{names}"
end
abort "一覧にないライセンスのgemが#{unknown.size}個あります。" if unknown.any?
puts "#{specs.size}個のgemは、すべて一覧にあるライセンスです。"
