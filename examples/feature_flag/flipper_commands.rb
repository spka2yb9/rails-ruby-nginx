# 主催者と、会員の1割に公開する
Flipper.enable_group(:car_visit, :hosts)
Flipper.enable_percentage_of_actors(:car_visit, 10)

# 森さんに表示するかを調べる
Flipper.enabled?(:car_visit, Account.find(3))

# 公開を止める
Flipper.disable(:car_visit)
