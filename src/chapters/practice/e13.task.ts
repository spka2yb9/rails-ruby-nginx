import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const pipeline: ReviewTask = {
  kind: 'review',
  title: 'コンテナで動かし、mainから自動でデプロイする',
  diff: `@@ Dockerfile
+FROM ruby:3.4.13-slim
+WORKDIR /app
+ARG GEM_TOKEN
+ENV BUNDLE_GEMS__EXAMPLE__COM=$GEM_TOKEN
+COPY . .
+RUN apt-get update && \\
+    apt-get install -y --no-install-recommends \\
+      build-essential default-libmysqlclient-dev libyaml-dev pkg-config
+RUN bundle install
+CMD bin/rails db:migrate && bundle exec puma -C config/puma.rb
@@ .github/workflows/deploy.yml
+name: deploy
+on:
+  push:
+    branches: [main]
+jobs:
+  deploy:
+    runs-on: ubuntu-latest
+    steps:
+      - uses: actions/checkout@v7
+      - run: |
+          docker build --build-arg GEM_TOKEN=\${{ secrets.GEM_TOKEN }} \\
+            -t registry.example.com/shinsatsu:latest .
+          docker push registry.example.com/shinsatsu:latest
+      - run: bin/deploy staging
+      - run: bin/deploy production`,
  notes: [
    {
      line: 3,
      label: '必ず直す',
      text: 'トークンがイメージに残ります。docker history を実行すると、渡した値をそのまま読めます。次の行の ENV は、起動したコンテナの環境変数にも同じ値を残します。--mount=type=secret で、bundle install を実行する間だけ渡してください。すでにレジストリへ送っているなら、トークンも発行し直してください。',
    },
    {
      line: 5,
      label: '必ず直す',
      text: 'この差分には .dockerignore がありません。CIでビルドしても、チェックアウトした .git がイメージに入ります。ローカルでビルドすると、Gitに入れていない config/master.key やログまで入ります。コピーしないファイルを .dockerignore に書いてください。',
    },
    {
      line: 5,
      label: '提案',
      text: '画面の文言を1行変えただけで、下の行がすべて実行されます。先に Gemfile と Gemfile.lock だけをコピーし、bundle install の後でほかのファイルをコピーすると、gemが変わらない日は前の結果を使えます。',
    },
    {
      line: 8,
      label: '提案',
      text: 'コンパイルの道具が本番で動かすイメージにも残ります。ビルド用と実行用に分け、gemとアプリだけを実行用にコピーしてください。',
    },
    {
      line: 10,
      label: '必ず直す',
      text: 'コンテナを起動するたびに、マイグレーションを実行します。2つを同時に起動すると、片方が ConcurrentMigrationError で終わります。入れ替えを始める前に、1回だけ実行してください。',
    },
    {
      line: 10,
      label: '必ず直す',
      text: '文字列で書いた CMD はシェルを通るので、PID 1はシェルになり、docker stop のシグナルがPumaに届きません。10秒後に強制終了され、処理中の予約が失敗します。CMD ["bundle", "exec", "puma", "-C", "config/puma.rb"] のように配列で書いてください。',
    },
    {
      line: 10,
      label: '必ず直す',
      text: 'USER がないので、Pumaがrootで動きます。患者の情報を扱うサイトなので、侵入されたときにできることを減らします。専用のユーザーを作り、この行の前に USER を書いてください。',
    },
    {
      line: 17,
      label: '必ず直す',
      text: 'テストの結果を待たずにデプロイします。CIのワークフローに移し、needs でテストのジョブを指定してください。permissions も contents: read から始めます。',
    },
    {
      line: 20,
      label: '提案',
      text: 'v7 のようなタグは別のコミットに付け直せます。トークンを渡すジョブなので、コミットのSHAで固定してください。',
    },
    {
      line: 23,
      label: '必ず直す',
      text: 'latest だけでは、本番でどのコミットが動いているかを確認できません。次のイメージで上書きされるので、前のバージョンを指定して戻すこともできません。タグには github.sha を使ってください。',
    },
    {
      line: 25,
      label: 'よい点',
      text: '同じイメージをステージングと本番で使っています。ステージングで確認したものと同じ中身が本番で動きます。',
    },
    {
      line: 26,
      label: '必ず直す',
      text: 'ステージングを確認する前に、本番へ反映します。本番のジョブを分けて environment: production を付け、予約の案内メールを読んだ人が承認してから始めてください。デプロイが重ならないように、concurrency も付けます。',
    },
  ],
}

export const rollout: RubyTask = {
  kind: 'ruby',
  file: 'app/models/rollout.rb',
  start: `class Rollout
  # rules: 機能の名前と、公開する条件
  #   percentage: 公開する家族の割合
  #   stopped: 表示を止めた診療科
  def initialize(rules)
    @rules = rules
  end

  # 表示するなら true、しないなら false を返す
  def show?(name, patient, department)
    rule = @rules.fetch(name)
    patient.id % 100 < rule[:percentage]
  end
end`,
  support: {
    file: 'app/models/patient.rb',
    code: `# family_id は、一緒に予約する家族の番号。
# 1人だけで使う患者にも付いている
Patient = Struct.new(:id, :family_id, :staff)

# Zlib.crc32 の代わり。
# 同じ文字列なら、いつも同じ0〜99の整数を返す。
# 計算の方法は、課題を解くためには読まなくてよい
module Bucket
  def self.of(text)
    start = 2_166_136_261
    hash = text.bytes.reduce(start) do |h, b|
      ((h ^ b) * 16_777_619) % 2**32
    end
    hash % 100
  end
end`,
  },
  spec: {
    file: 'spec/models/rollout_spec.rb',
    code: `RSpec.describe Rollout do
  def patient(family_id, id: 1, staff: false)
    Patient.new(id, family_id, staff)
  end

  def rollout(percentage, stopped: [])
    rule = { percentage: percentage,
             stopped: stopped }
    Rollout.new(interview: rule, reminder: rule)
  end

  def show?(target, patient, department = "内科")
    target.show?(:interview, patient, department)
  end

  # 1,000家族のうち、内科で表示する家族
  def families(percentage, name = :interview)
    (1..1000).select do |id|
      rollout(percentage)
        .show?(name, patient(id), "内科")
    end
  end

  it "同じ家族の患者には同じ結果を返す" do
    results = (1..100).map do |id|
      show?(rollout(10), patient(7, id: id))
    end
    expect(results.uniq.size).to eq(1)
  end

  it "割合を増やしても、前の家族は外れない" do
    size = families(10).size
    expect(size).to be_between(80, 120)
    expect(families(10) - families(50)).to eq([])
  end

  it "機能が違えば、選ばれる家族も変わる" do
    both = families(10) & families(10, :reminder)
    expect(both.size).to be < 30
  end

  it "職員には割合が0でも表示する" do
    nurse = patient(7, staff: true)
    expect(show?(rollout(0), nurse)).to eq(true)
  end

  it "止めた診療科では職員にも表示しない" do
    nurse = patient(7, staff: true)
    stopped = rollout(100, stopped: ["小児科"])
    expect(show?(stopped, nurse, "小児科"))
      .to eq(false)
    expect(show?(stopped, nurse)).to eq(true)
  end

  it "登録していない機能は表示しない" do
    result = rollout(100)
      .show?(:chat, patient(7), "内科")
    expect(result).to eq(false)
  end
end`,
  },
  answer: `class Rollout
  # rules: 機能の名前と、公開する条件
  #   percentage: 公開する家族の割合
  #   stopped: 表示を止めた診療科
  def initialize(rules)
    @rules = rules
  end

  # 表示するなら true、しないなら false を返す
  def show?(name, patient, department)
    rule = @rules[name]
    return false if rule.nil?
    return false if rule[:stopped].include?(department)
    return true if patient.staff

    Bucket.of("#{name}-#{patient.family_id}") < rule[:percentage]
  end
end`,
}
