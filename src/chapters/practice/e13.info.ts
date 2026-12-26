import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e13',
  nav: '診察の予約サイト',
  part: 'デプロイとサーバーの構成を自動化する',
  title: '診察の予約サイトの動かし方を見直す',
  intro:
    '3つの病院で使う予約サイトを、コンテナで動かす変更が用意されました。Dockerfileとワークフローをレビューし、新しい機能を公開する家族を決めるコードを書きましょう。最後に、「10月までにECSへ移行できないか」というメールに、半年間の記録を使って返信します。',
  sections: ['Dockerfileとワークフローのレビュー', '公開する家族の計算', '移行の提案への返信'],
  terms: [
    '演習 練習 レビュー Dockerfile ARG docker history .dockerignore USER CMD PID 1 latest environment needs concurrency GitHub Actions',
    '演習 練習 Ruby フィーチャーフラグ 割合 家族 単位 Flipper キルスイッチ 段階的な公開',
    '演習 練習 記述 提案 返信 ECS Fargate Terraform 移行 判断 根拠 異動 引き継ぎ',
  ],
  sources: [
    ['Docker Docs　ビルドで使う秘密情報', 'https://docs.docker.com/build/building/secrets/'],
    ['Docker Docs　Dockerfileの書き方', 'https://docs.docker.com/reference/dockerfile/'],
    ['GitHub Docs　デプロイの環境', 'https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments'],
    ['Flipper　公開する相手', 'https://www.flippercloud.io/docs/features/actors'],
  ],
  review: ['73/2', '73/3', '74/1', '74/2', '75/0', '75/1', '75/2', '75/3', '75/4', '76/0', '76/6'],
  environment:
    'サービス、差分、半年間の記録は架空の事例です。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。Bucketは、Zlib.crc32の代わりに文字列から整数を計算する小さなモジュールです。',
  load: () => import('./E13').then((m) => m.Practice),
}
