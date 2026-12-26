import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '74',
  nav: 'フィーチャーフラグ',
  part: 'デプロイとサーバーの構成を自動化する',
  title: 'フィーチャーフラグで公開する相手を切り替える',
  intro:
    '申し込み画面の新しいチェックボックスを、デプロイした後に、主催者、会員の1割、全員の順に公開します。問題が見つかったら、デプロイせずに止めます。止めた後も残る画面とジョブの扱い、使い終わったフラグを削除する順番も、実行した記録で比べます。',
  sections: ['デプロイと公開の分離', '公開する相手', '公開の停止', 'テストと削除'],
  terms: [
    'フィーチャーフラグ フィーチャートグル 機能フラグ feature flag 環境変数 features テーブル helper_method デプロイとリリースの分離 ダークローンチ',
    'rand crc32 ハッシュ 割合 パーセンテージ カナリアリリース 段階的な公開 Flipper enable_percentage_of_actors enable_group Flipper UI A/Bテスト 会員の1割',
    'フラグをオフにする Rails.cache.fetch expires_in キャッシュ 422 params.expect 開いたままの画面 待っているジョブ retry_job 変更の記録',
    'オンとオフのテスト context before 組み合わせ 期限 消し忘れ 技術的負債 キルスイッチ features.yml DELETE Knight Capital 名前の再利用',
  ],
  sources: [
    ['Martin Fowler　Feature Toggles', 'https://martinfowler.com/articles/feature-toggles.html'],
    ['Flipper　公開する相手の指定', 'https://www.flippercloud.io/docs/features'],
    ['Flipper　会員の割合', 'https://www.flippercloud.io/docs/features/percentage-of-actors'],
    ['Flipper　読み取りの最適化', 'https://www.flippercloud.io/docs/optimization'],
    ['Flipper UI', 'https://www.flippercloud.io/docs/ui'],
    ['Rubyリファレンス　Zlib.crc32', 'https://docs.ruby-lang.org/ja/latest/method/Zlib/m/crc32.html'],
    ['Rails API　retry_job', 'https://api.rubyonrails.org/classes/ActiveJob/Exceptions.html'],
  ],
  review: ['21/1', '70/2', '71/4', '72/2', '73/4'],
  environment:
    'Ruby 3.4.8、Rails 8.1.2、Puma 7.2.0、MySQL 8.4、Flipper 1.5.1、RSpec 3.13で実行しました。app01〜app03の代わりに、同じマシンで3つのPumaを起動しました。環境変数の切り替えでは、Pumaを止め、新しい値を渡して起動し直しました。キャッシュはサーバーごとに別のメモリに保存し、時刻を1秒ずつ進めて調べました。ジョブはSidekiqを使わず、Active Jobのテスト用のキューから取り出して実行しました。randの結果は、記録を取り直しても同じになるように、乱数の種を固定しています。公開する相手を広げる条件と、届いた問い合わせは、教材で用意した架空のものです。Knight Capitalの事例は、アメリカの証券取引委員会が2013年10月16日に出した命令（Release No. 34-70694）で確認しました。',
  glossary: [
    ['フィーチャーフラグ', 'デプロイした機能を使えるようにするかどうかを、コードを変えずに切り替える仕組みです。', '74/0'],
    ['Flipper', 'フィーチャーフラグの保存、判定、変更をまとめたgemです。', '74/1'],
    ['キルスイッチ', '問題が起きたときに、処理を止めるためのフラグです。公開が終わった後も残します。', '74/3'],
  ],
  load: () => import('./FeatureFlag').then((m) => m.FeatureFlag),
}
