def price(kind)
  case kind
  when "general" then 2000
  when "student" then 1000
  when "child" then 0
  end
end

def label(kind)
  case kind
  when "general" then "一般"
  when "student" then "学生"
  when "child" then "高校生以下"
  end
end

def document(kind)
  case kind
  when "general" then "なし"
  when "student" then "学生証"
  when "child" then "生徒手帳"
  end
end

def badge(kind)
  case kind
  when "general" then "白"
  when "student" then "青"
  when "child" then "黄"
  end
end
