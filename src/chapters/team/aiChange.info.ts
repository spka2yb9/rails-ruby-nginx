import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '100',
  nav: 'AIが書いた変更',
  part: 'チームの開発をリードする',
  title: 'AIが書いた変更をレビューして取り込む',
  intro:
    '後輩が生成AIに書いてもらったコードを、そのままプルリクエストにしました。テストはすべて成功しています。依頼文を書き直して差分がどう変わるかを比べ、存在しないメソッドや間違った期待値を実際に実行して見つけましょう。AIに渡してよい情報と実行を許すコマンドを決め、AIのレビューの指摘も1件ずつ確かめます。',
  sections: ['依頼文に書くこと', '差分の確認', '秘密情報と権限', 'AIのレビュー', 'チームのルール'],
  terms: [
    '生成AI AI プロンプト 依頼文 指示 LLM 大規模言語モデル 目的 守る条件 範囲 具体例 N+1',
    'AIが書いたコード レビュー 差分 git diff --stat git restore 期待値 テスト double respond_to? NoMethodError 存在しないメソッド 存在しないgem ハルシネーション gem search 仕様化テスト',
    '秘密情報 パスワード 個人情報 個人情報保護委員会 機械学習 コーディングエージェント プロンプトインジェクション README 命令文 環境変数 env curl 権限 許可 master.key',
    'AIコードレビュー Copilot code review 自動レビュー 指摘 誤検知 起きる条件 承認 必要な承認の数 仕様 指示 nil セーフナビゲーション',
    'チームのルール 責任 説明 効果 測定 行数 リードタイム 手戻り レビューの時間 プルリクエストの大きさ 200行 使わない作業 ガイドライン 著作権 ライセンス 公開されているコード 料金 予算 上限 従量課金',
  ],
  sources: [
    ['個人情報保護委員会　生成AIサービスの利用に関する注意喚起', 'https://www.ppc.go.jp/news/careful_information/230602_AI_utilize_alert/'],
    ['IPA　テキスト生成AIの導入・運用ガイドライン', 'https://www.ipa.go.jp/jinzai/ics/core_human_resource/final_project/2024/generative-ai-guideline.html'],
    ['OWASP　プロンプトインジェクション', 'https://genai.owasp.org/llmrisk/llm01-prompt-injection/'],
    ['英国NCSC　指示とデータを区別しない仕組み', 'https://www.ncsc.gov.uk/blog-post/prompt-injection-is-not-sql-injection'],
    ['GitHub Docs　CopilotのレビューとAIの承認', 'https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review'],
    ['GitHub Docs　公開されているコードとの一致', 'https://docs.github.com/en/copilot/concepts/copilot-surfaces/copilot-in-ides#references-to-matching-public-code'],
    ['GitHub Docs　使った量で決まる料金の予算', 'https://docs.github.com/en/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets'],
    ['文化庁　AIと著作権に関する考え方について（PDF）', 'https://www.bunka.go.jp/seisaku/bunkashingikai/chosakuken/pdf/94037901_01.pdf'],
    ['RSpec　本物のクラスを確認するテストダブル', 'https://rspec.info/features/3-13/rspec-mocks/verifying-doubles/'],
    ['RubyGems　gem search', 'https://guides.rubygems.org/command-reference/#gem-search'],
    ['Git　差分の範囲と --stat', 'https://git-scm.com/docs/git-diff'],
  ],
  review: ['18/2', '52/1', '79/0', '89/1', '91/1', '99/1'],
  environment:
    'Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、MySQL 8.4で実行しました。依頼文と差分は、説明のために教材で作った例です。生成AIの出力ではなく、特定の製品の性能も表しません。依頼文の4つの項目を組み合わせた16通りの差分を、それぞれ同じテストで実行しています。AIのレビューの指摘も教材で作った例で、指摘された条件を作って実行し、正しいかどうかを確かめました。イベントの一覧は、第99章でマージした変更を加えたアプリで表示しました。gemの名前は、2026年12月26日にRubyGems.orgで検索しました。エージェントの動作はシミュレーション、プルリクエストの数字とやり取りは架空の事例です。',
  glossary: [
    ['プロンプト', '生成AIに渡す文章です。作業の依頼、条件、参考にする資料などを書きます。', '100/0'],
    ['コーディングエージェント', 'リポジトリのファイルを読み書きし、テストなどのコマンドも実行する、開発用のAIのツールです。', '100/2'],
  ],
  load: () => import('./AiChange').then((m) => m.AiChange),
}
