## 開発環境の用意

1. リポジトリをクローンする
2. `ruby -v` を実行し、`.ruby-version` と同じバージョンか確認する
3. `bundle install` を実行する
4. ローカルのMySQLを起動する
5. `config/env.sample` を参考に、環境変数を設定する
6. `bin/rails db:prepare` を実行する
7. `bin/rails server` を実行して、http://127.0.0.1:3000/events を開く
