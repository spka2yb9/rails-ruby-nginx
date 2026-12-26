def fee(kind, early:, camera:)
  rental = camera ? 500 : 0
  lesson_fee(kind, early:) + rental
end

def lesson_fee(kind, early:)
  return 0 if kind == "child"

  price = kind == "student" ? 1000 : 2000
  early ? price * 9 / 10 : price
end
