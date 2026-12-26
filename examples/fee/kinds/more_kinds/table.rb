Kind = Data.define(:label, :price, :document)

KINDS = {
  "general" => Kind.new(label: "一般", price: 2000, document: "なし"),
  "student" => Kind.new(label: "学生", price: 1000, document: "学生証"),
  "child" => Kind.new(label: "高校生以下", price: 0, document: "生徒手帳"),
  "senior" => Kind.new(label: "シニア", price: 1500, document: "年齢の分かるもの")
}.freeze
