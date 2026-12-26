class General
  def label = "一般"
  def price = 2000
  def document = "なし"
  def badge = "白"
end

class Student
  def label = "学生"
  def price = 1000
  def document = "学生証"
  def badge = "青"
end

class Child
  def label = "高校生以下"
  def price = 0
  def document = "生徒手帳"
  def badge = "黄"
end

KINDS = {
  "general" => General.new,
  "student" => Student.new,
  "child" => Child.new
}.freeze
