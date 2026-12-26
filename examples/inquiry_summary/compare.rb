# frozen_string_literal: true

require "yaml"

# 要約に必ず残したい語があるかを、指示を変える前と後で1件ずつ比べる。
module Compare
  module_function

  def kept?(row, name) = row["must"].all? { |word| row[name].include?(word) }

  def run
    rows = YAML.load_file(File.join(__dir__, "cases.yml"))
    marks = rows.map { |row| row.merge("kept" => %w[before after].map { |name| kept?(row, name) }) }
    count = ->(pair) { marks.count { _1["kept"] == pair } }
    { total: rows.size, before: marks.count { _1["kept"][0] }, after: marks.count { _1["kept"][1] },
      both: count.([true, true]), better: count.([false, true]), worse: count.([true, false]), neither: count.([false, false]),
      lost: marks.select { _1["kept"] == [true, false] }.map { _1.slice("body", "must", "before", "after") },
      characters: { body: rows.sum { _1["body"].size }, before: rows.sum { _1["before"].size }, after: rows.sum { _1["after"].size } } }
  end
end
