import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '73',
  nav: 'CIとデプロイの自動化',
  part: 'デプロイとサーバーの構成を自動化する',
  title: 'テストからデプロイまでを自動化する',
  intro:
    '第72章で失敗したデプロイの手順書は23行あり、担当者によって抜ける行が違いました。GitHub Actionsで検査とデプロイを実行し、人が確認する項目だけを残します。同時に進んだ2つのデプロイの順番、AWSの認証情報の渡し方、自動化の効果の測り方も決めます。',
  sections: ['手順書の自動化', 'CIのジョブ', 'ステージングと本番', '権限と秘密情報', '効果の測定'],
  terms: [
    '手順書 チェックリスト 自動化 デプロイの抜け漏れ 承認 手作業 チェック項目',
    'GitHub Actions ワークフロー ジョブ ランナー アクション services MySQL bundler-cache 並列 キャッシュ 必須のステータスチェック bin/ci config/ci.rb CODEOWNERS コードオーナー レビューの必須化 upload-artifact アーティファクト スクリーンショットの保存 CI YAML workflow runner',
    'concurrency cancel-in-progress environment 必須レビュアー 承認 github.sha BRANCH needs workflow_dispatch ステージング 継続的デリバリー CD',
    'permissions GITHUB_TOKEN シークレット secrets OIDC OpenID Connect フォーク pull_request_target SHA 固定 actions.lock Session Manager self-hosted runner known_hosts verify_host_key ssh_options ホスト鍵 Host key verification failed',
    'DORA Four Keys 4つの指標 デプロイの頻度 リードタイム 変更の失敗率 復旧時間 MTTR トランクベース開発 ブランチを短く保つ',
  ],
  sources: [
    ['GitHub Docs　ワークフローの構文', 'https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax'],
    ['GitHub Docs　サービスコンテナ', 'https://docs.github.com/en/actions/tutorials/use-containerized-services/use-docker-service-containers'],
    ['GitHub Docs　concurrency', 'https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency'],
    ['GitHub Docs　デプロイの環境と承認', 'https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments'],
    ['GitHub Docs　CODEOWNERS', 'https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners'],
    ['GitHub Docs　GitHub Actionsの安全な使い方', 'https://docs.github.com/en/actions/reference/security/secure-use'],
    ['GitHub Docs　pull_request_target', 'https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target'],
    ['GitHub Docs　アクションのロックファイル', 'https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles'],
    ['GitHub Docs　AWSのOIDC', 'https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws'],
    ['AWS　Session Manager経由のSSH', 'https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-getting-started-enable-ssh-connections.html'],
    ['net-ssh　verify_host_key', 'https://net-ssh.github.io/net-ssh/Net/SSH.html'],
    ['ruby/setup-ruby', 'https://github.com/ruby/setup-ruby'],
    ['actions/upload-artifact', 'https://github.com/actions/upload-artifact'],
    ['DORA　デプロイの指標', 'https://dora.dev/guides/dora-metrics/'],
    ['DORA　トランクベース開発', 'https://dora.dev/capabilities/trunk-based-development/'],
  ],
  review: ['18/1', '53/3', '61/2', '69/0', '72/4'],
  environment:
    'Ruby 3.4.8、Rails 8.1.2、RuboCop 1.91.0、Brakeman 8.0.2、bundler-audit 0.9.3、RSpec 3.13、MySQL 8.4、Capistrano 3.20.0で、検査の出力とデプロイの結果を記録しました。GitHub Actionsでは実行していません。ホスト鍵の確認は、Capistranoが使うSSHKit 1.25.0とnet-ssh 7.3.0で、手元のSSHサーバーに接続して調べました。ワークフローは、GitHubの公開しているスキーマで構文だけを検査しました。bundler-auditは空の脆弱性情報と照合し、Capistranoは同じマシンの一時ディレクトリにデプロイしました。手順書の記録、ジョブの所要時間、図書館の予約サイトの記録は、教材で用意した架空のものです。GitHubの仕様は2026年12月の公式資料で確認しました。',
  glossary: [
    ['GitHub Actions', 'リポジトリに置いたYAMLのとおりに、テストやデプロイを実行するGitHubの機能です。', '73/1'],
    ['ワークフロー', 'GitHub Actionsで実行する処理と、実行するタイミングを書いたYAMLのファイルです。', '73/1'],
    ['ランナー', 'GitHub Actionsのジョブを実行するマシンです。', '73/1'],
    ['GitHubのシークレット', 'パスワードやアクセスキーを暗号化して保存し、ジョブに渡すGitHubの機能です。', '73/3'],
    ['OIDC', '署名付きのトークンで、実行しているジョブやユーザーを確認する仕組みです。OpenID Connectの略です。', '73/3'],
    ['Session Manager', 'SSHのポートを開けずに、IAMの権限でサーバーに接続するAWSの機能です。', '73/3'],
    ['変更のリードタイム', '最初のコミットから、本番環境に反映されるまでの時間です。', '73/4'],
    ['トランクベース開発', 'ブランチを短く保ち、全員がこまめにmainへマージする進め方です。', '73/4'],
  ],
  load: () => import('./Pipeline').then((m) => m.Pipeline),
}
