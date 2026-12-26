```mermaid
erDiagram
  accounts ||--o{ events : "主催する"
  accounts ||--o{ reservations : "申し込む"
  events ||--o{ reservations : "受け付ける"
  events ||--o{ guide_assignments : "担当者を決める"
  guides ||--o{ guide_assignments : "担当する"
```
