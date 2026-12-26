# デプロイの手順

1. サーバーに入り、/var/www/courses で git pull を実行する
2. bundle install と bin/rails db:migrate を実行する
3. sudo systemctl restart puma を実行する
4. トップページが表示されることを確認する

証明書は、期限が切れる前に certs@vendor.example が新しいファイルを置く。
