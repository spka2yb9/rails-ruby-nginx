PRICES = {
  "general" => 2000,
  "student" => 1000,
  "child" => 0
}.freeze
CAMERA_FEE = 500

def fee(kind, early:, camera:)
  price = PRICES.fetch(kind)
  price = price * 9 / 10 if early
  camera ? price + CAMERA_FEE : price
end
