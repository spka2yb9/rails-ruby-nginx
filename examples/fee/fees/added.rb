def fee(kind, early:, camera:)
  if early
    if kind == "child"
      total = 0
    else
      total = 1800
    end
  else
    if kind == "student"
      total = 1000
    elsif kind == "child"
      total = 0
    else
      total = 2000
    end
  end
  total += 500 if camera
  total
end
