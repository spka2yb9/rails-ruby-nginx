```mermaid
sequenceDiagram
  participant 主催者
  participant 予約サービス
  participant Sidekiq
  participant 参加者
  主催者->>予約サービス: 送信のボタンを押す
  予約サービス->>Sidekiq: 送信のジョブを登録する
  Sidekiq->>参加者: URLを書いたメール
  参加者->>予約サービス: GET /surveys/トークン
  予約サービス-->>参加者: 回答の画面
  参加者->>予約サービス: 満足度と感想を送信する
  予約サービス-->>参加者: お礼の画面
```
