import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '101',
  nav: '新しいメンバー',
  part: 'チームの開発をリードする',
  title: '新しいメンバーに仕事を任せる',
  intro:
    '新しいメンバーが環境構築の手順書のとおりに進めて、3回止まりました。手順書を直す人、相談する相手、最初に任せる変更を選び、本番に出るまでの1週間を比べます。同じ作業を4通りの渡し方で頼み、質問とやり直しがどう変わるかも見てみましょう。1on1で聞くこと、伝え方、採用の準備まで決めます。',
  sections: ['環境構築の手順書', '相談相手と最初の変更', '任せ方', '1on1とペアプロ', '採用の準備'],
  terms: [
    '新しいメンバー 新人 オンボーディング 受け入れ 環境構築 手順書 README .ruby-version Your Ruby version KeyError key not found 環境変数 Can\'t connect to MySQL server Docker Compose docker compose up compose.yaml healthcheck bin/setup Dev Containers devcontainer 開発用コンテナ through socket mysqld.sock',
    '最初の1週間 最初の変更 初めてのプルリクエスト 相談相手 メンター 質問の仕方 返事を待つ時間 権限 master.key',
    '任せ方 委任 デリゲーション 依頼 指示 目的 守る条件 決めてよい範囲 相談する時点 手戻り やり直し マイクロマネジメント CSV 列の追加 開発会社 外注 業務委託 請負 準委任 偽装請負 受け入れ 検収 契約不適合 著作権 協力会社 フリーランス',
    '1on1 1対1 面談 ペアプログラミング ペアプロ ドライバー ナビゲーター フィードバック 事実 影響 提案 SBI 記録 プライバシー 育成 flaky test UTC',
    '採用 面接 構造化面接 評価 観点 募集文 求人票 年齢制限 性別 就職差別 公正な採用選考 14事項 厚生労働省 属人化 バス係数 1人しか知らない作業 設計の質問 採用理由 不採用',
  ],
  sources: [
    ['厚生労働省　公正な採用選考の基本', 'https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/newpage_56780.html'],
    ['厚生労働省　募集と採用の年齢制限の禁止', 'https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/topics/tp070831-1.html'],
    ['男女雇用機会均等法（第5条）', 'https://laws.e-gov.go.jp/law/347AC0000000113'],
    ['Googleの採用の資料　構造化面接', 'https://rework.withgoogle.com/intl/jp/guides/hiring-use-structured-interviewing'],
    ['Docker Docs　compose.yaml の書き方', 'https://docs.docker.com/compose/intro/compose-application-model/'],
    ['Docker Docs　docker compose up', 'https://docs.docker.com/reference/cli/docker/compose/up/'],
    ['Docker Docs　Macのファイルの共有', 'https://docs.docker.com/desktop/features/synchronized-file-sharing/'],
    ['Railsガイド（英語）　Dev Containers', 'https://guides.rubyonrails.org/getting_started_with_devcontainer.html'],
    ['厚生労働省　請負と労働者派遣の区分の疑義応答集（アジャイル型開発）', 'https://www.mhlw.go.jp/content/001704257.pdf'],
    ['民法（第637条　請負の担保責任の期間）', 'https://laws.e-gov.go.jp/law/129AC0000000089'],
    ['ペアプログラミングの進め方', 'https://martinfowler.com/articles/on-pair-programming.html'],
    ['GitLabの1on1の進め方', 'https://handbook.gitlab.com/handbook/leadership/1-1/'],
  ],
  review: ['52/2', '60/0', '99/2', '100/0', '100/4'],
  environment:
    '環境構築のエラーは、教材用の小さなRailsアプリを、Rails 8.1.2とMySQL 8.4で実行した記録です。1つ目のエラーはRuby 3.3.0、2つ目からはRuby 3.4.8で実行しました。書き足した手順のとおりに環境変数を設定し、MySQLを起動すると、bin/rails db:prepare が最後まで進むことも確認しました。compose.yaml は、ポートの番号だけを変えてDocker Compose 2.10.2で起動し、MySQL 8.4.13とRedis 8.10.3に接続できることと、コンテナを削除してもテーブルが残ること、ほかのプログラムが同じポートを使っていると起動に失敗することを確認しました。環境の用意と最初の週の時間は、画面に書いた仮定で計算したシミュレーションです。依頼文、やり取り、1on1、面接と応募者は架空の事例です。採用に関する法律と資料は、2026年12月24日に確認しました。',
  glossary: [
    ['オンボーディング', '新しく加わった人が環境を用意し、仕事を始められるようになるまでを手伝うことです。', '101/0'],
    ['Docker Compose', '複数のコンテナの設定を1つのファイル（compose.yaml）に書き、まとめて起動したり削除したりするツールです。', '101/0'],
    ['1on1', '先輩や上司とメンバーが、1対1で定期的に話す時間です。進み具合のほかに、困っていることや、やってみたい作業を聞きます。', '101/3'],
    ['ペアプログラミング', '2人で1つの画面を見ながら、相談してコードを書いたり調べたりする方法です。操作する人をドライバー、次の手順を考える人をナビゲーターと呼びます。', '101/3'],
    ['構造化面接', '全員に同じ質問をし、先に決めた観点で評価する面接の方法です。', '101/4'],
  ],
  load: () => import('./Newcomer').then((m) => m.Newcomer),
}
