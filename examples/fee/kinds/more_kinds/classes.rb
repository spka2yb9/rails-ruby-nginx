class General
  def label = "一般"
  def price = 2000
  def document = "なし"
end

class Student
  def label = "学生"
  def price = 1000
  def document = "学生証"
end

class Child
  def label = "高校生以下"
  def price = 0
  def document = "生徒手帳"
end

class Senior
  def label = "シニア"
  def price = 1500
  def document = "年齢の分かるもの"
end

KINDS = {
  "general" => General.new,
  "student" => Student.new,
  "child" => Child.new,
  "senior" => Senior.new
}.freeze
