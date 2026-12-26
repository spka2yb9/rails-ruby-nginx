import type { ChapterInfo } from '../../lesson'

const git = 'https://git-scm.com/docs/'
const github = 'https://docs.github.com/en/'
export const chapter: ChapterInfo = {
  id: '19',
  nav: 'Gitでのマージ',
  part: '本人と主催者の操作を分ける',
  title: '並行して進めた変更をGitで統合する',
  intro:
    '2人が同じメソッドを同時に変更しました。別々のブランチで進めた変更をマージし、コンフリクトを直します。pushで同僚のコミットが外れたときの戻し方と、不具合が入ったコミットの探し方も試します。',
  sections: ['ブランチとマージ', 'コンフリクトの解消', 'リベースとfixup', '書き換えた後のpush', '取り消しと復旧', '原因のコミットの特定'],
  terms: [
    'Git ブランチ branch HEAD 親コミット ハッシュ値 git switch -c git commit -am マージ git merge fast-forward 早送り マージコミット --no-ff git log --graph --all git status プルリクエスト ブランチの切り替え',
    'コンフリクト 競合 conflict コンフリクトマーカー <<<<<<< HEAD git log --merge git diff --check leftover conflict marker git merge --abort git add git show 両方の変更を取り込む db/schema.rb version Gemfile.lock git checkout main -- bin/rails db:migrate bundle install NoMethodError メソッド名の変更 git grep',
    'リベース git rebase --continue --abort -i --autosquash fixup pick squash コミットをまとめる リポジトリ リモート origin push fetch リモート追跡ブランチ origin/main',
    'pull --rebase --no-rebase pull.rebase fatal: Need to specify how to reconcile divergent branches. [rejected] non-fast-forward error: failed to push some refs --force --force-with-lease --force-if-includes stale info cherry-pick 強制push 履歴の書き換え',
    '取り消し git revert -m 1 Already up to date git reset --soft --mixed --hard HEAD~1 --amend git reflog HEAD@{1} 復旧 復元 git branch -r --contains 間違えて main にコミット',
    'git bisect start run reset skip 二分探索 終了ステータス 125 --error-exit-code 回帰 並び順 updated_at 原因 スカッシュマージ Squash and merge ブランチの運用 flaky detached HEAD',
  ],
  sources: [
    ['git merge', git + 'git-merge'],
    [
      'db/schema.rb のコンフリクト',
      'https://guides.rubyonrails.org/active_record_migrations.html#schema-dumps-and-source-control',
    ],
    ['git rebase', git + 'git-rebase'],
    ['git push の --force-with-lease', git + 'git-push#Documentation/git-push.txt---force-with-lease'],
    ['git pull', git + 'git-pull'],
    ['git revert', git + 'git-revert'],
    ['git reset', git + 'git-reset'],
    ['git reflog', git + 'git-reflog'],
    ['git bisect run', git + 'git-bisect#_bisect_run'],
    ['プルリクエストのマージの方法', github + 'pull-requests/reference/pull-request-merges'],
    [
      '保護されたブランチ',
      github +
        'repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches',
    ],
  ],
  review: ['15/1', '18/0', '18/1'],
  environment:
    '実習はすべて、git 2.56.1、Ruby 3.4.8、Active Record 8.1.2、MySQL 8.4で実行した記録です。一時ディレクトリに共有リポジトリと2人分のローカルリポジトリを作り、作者と日時を固定してコマンドを実行しました。テストではモデルだけを読み込んでいます。CIの結果は、共有リポジトリのブランチを新しく取得して同じテストを実行したもので、GitHub Actionsは使っていません。db/schema.rbのコンフリクトには第6章と同じRails 8.1.2のアプリを、Gemfile.lockにはBundler 2.6.9を使いました。出力からは所要時間、日時の行、エディターの説明のコメントを省き、共有リポジトリのURLを架空のものに置き換えました。',
  glossary: [
    ['ブランチ', '1つのコミットを指す名前です。コミットすると、今のブランチが新しいコミットへ進みます。', '19/0'],
    ['HEAD', 'Gitで、どのブランチで作業しているかの記録です。', '19/0'],
    ['親コミット', '1つ前のコミットです。Gitは親コミットを順にたどって履歴を表示します。', '19/0'],
    ['マージコミット', '2つのブランチの変更を合わせた、親を2つ持つコミットです。', '19/0'],
    ['fast-forward', 'マージするときに新しいコミットを作らず、ブランチを相手と同じコミットへ進めることです。', '19/0'],
    ['プルリクエスト', 'ブランチの変更をレビューしてからマージする、GitHubの機能です。', '19/0'],
    [
      'コンフリクト',
      '2つのブランチが同じ行などを違う内容に変更していて、Gitが自動でまとめられない状態です。',
      '19/1',
    ],
    ['リベース', '自分のコミットの変更を、別のコミットの後に1つずつ適用し直すことです。ハッシュ値が変わります。', '19/2'],
    [
      'リモート追跡ブランチ',
      '最後に通信したときに、共有リポジトリのブランチが指していたコミットの記録です。origin/main のように表示されます。',
      '19/2',
    ],
    ['cherry-pick', '指定したコミットの変更を、今のブランチに新しいコミットとして追加するGitのコマンドです。', '19/3'],
    ['reflog', 'ローカルリポジトリでHEADなどが指したコミットの記録です。外れたコミットを探すときに使います。', '19/4'],
    ['二分探索', '範囲の中央を調べ、候補を半分に減らすことを繰り返す探し方です。git bisect が使います。', '19/5'],
  ],
  load: () => import('./Merge').then((m) => m.Merge),
}
