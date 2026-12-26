def price(kind)
  case kind
  when "general" then 2000
  when "student" then 1000
  when "child" then 0
  when "senior" then 1500
  end
end

def label(kind)
  case kind
  when "general" then "一般"
  when "student" then "学生"
  when "child" then "高校生以下"
  when "senior" then "シニア"
  end
end

def document(kind)
  case kind
  when "general" then "なし"
  when "student" then "学生証"
  when "child" then "生徒手帳"
  when "senior" then "年齢の分かるもの"
  end
end
