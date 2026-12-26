Kind = Data.define(:label, :price, :document, :badge)

KINDS = {
  "general" => Kind.new(label: "一般", price: 2000, document: "なし", badge: "白"),
  "student" => Kind.new(label: "学生", price: 1000, document: "学生証", badge: "青"),
  "child" => Kind.new(label: "高校生以下", price: 0, document: "生徒手帳", badge: "黄")
}.freeze
