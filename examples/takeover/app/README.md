# 受講管理アプリ

市民講座の申し込みを受け付け、選考の結果と受講者の名簿を管理する。

## 手元で動かす

1. MySQL 8.0 を起動し、接続先を環境変数 DATABASE_URL に設定する
2. bundle install
3. bin/rails db:schema:load
4. bin/rails server

動かないときは support@vendor.example に問い合わせる。
