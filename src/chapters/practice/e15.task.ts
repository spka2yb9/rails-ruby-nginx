import type { ReviewTask, RubyTask, SqlTask } from '../../labs/tasks'

export const job = `class ChargeFeesJob < ApplicationJob
  def perform(month)
    FeePayment.where(month: month).find_each do |payment|
      CardPayment.charge(payment.reference, payment.amount)
      payment.update!(status: "paid")
    end
  end
end`

export const mismatch: SqlTask = {
  kind: 'sql',
  tables: [
    {
      name: 'fee_payments',
      columns: ['id INTEGER PRIMARY KEY', 'reference TEXT', 'status TEXT'],
      rows: [
        [1017, 'fee-17', 'paid'],
        [1041, 'fee-41', 'paid'],
        [1088, 'fee-88', 'paid'],
        [1173, 'fee-173', 'paid'],
        [1205, 'fee-205', 'paid'],
        [1400, 'fee-400', 'pending'],
        [1401, 'fee-401', 'pending'],
      ],
    },
    {
      name: 'charges',
      columns: ['id TEXT PRIMARY KEY', 'reference TEXT', 'status TEXT'],
      rows: [
        ['ch_17', 'fee-17', 'succeeded'],
        ['ch_41', 'fee-41', 'succeeded'],
        ['ch_88', 'fee-88', 'failed'],
        ['ch_173', 'fee-173', 'succeeded'],
        ['ch_190', 'fee-17', 'refunded'],
        ['ch_214', 'fee-41', 'succeeded'],
        ['ch_261', 'fee-88', 'succeeded'],
        ['ch_346', 'fee-173', 'succeeded'],
        ['ch_378', 'fee-205', 'failed'],
        ['ch_573', 'fee-400', 'succeeded'],
      ],
    },
  ],
  start: `SELECT p.reference, p.status,
       COUNT(c.id) AS payments
FROM fee_payments p
JOIN charges c ON c.reference = p.reference
GROUP BY p.id
HAVING COUNT(c.id) > 1
ORDER BY p.id;`,
  expected: {
    columns: ['reference', 'status', 'payments', 'problem'],
    values: [
      ['fee-41', 'paid', '2', '重複'],
      ['fee-173', 'paid', '2', '重複'],
      ['fee-205', 'paid', '0', '未払い'],
      ['fee-400', 'pending', '1', '記録漏れ'],
    ],
  },
  ordered: true,
  answer: `SELECT p.reference, p.status,
       COUNT(c.id) AS payments,
       CASE
         WHEN COUNT(c.id) > 1 THEN '重複'
         WHEN COUNT(c.id) = 1 THEN '記録漏れ'
         ELSE '未払い'
       END AS problem
FROM fee_payments p
LEFT JOIN charges c
  ON c.reference = p.reference
  AND c.status = 'succeeded'
GROUP BY p.id
HAVING COUNT(c.id) <> CASE p.status WHEN 'paid' THEN 1 ELSE 0 END
ORDER BY p.id;`,
}

export const refund: RubyTask = {
  kind: 'ruby',
  file: 'lib/refund_duplicates.rb',
  start: `class RefundDuplicates
  def initialize(service)
    @service = service
  end

  # references: 照合で見つかった世帯
  # expected: 返金する予定の件数
  # dry_run: 真なら、対象を返すだけで返金しない
  def run(references, expected: nil, dry_run: false)
    targets = []
    references.each do |reference|
      charge = @service.charges(reference).last
      @service.refund(charge)
      targets << charge
    end
    { targets: targets, failed: [] }
  end
end`,
  support: {
    file: 'lib/card_payment.rb',
    code: `# 決済サービスの代わり。メモリの中だけで動く
class CardPayment
  Timeout = Class.new(StandardError)

  # references: 世帯ごとの支払いのID（古い順）
  def initialize(references)
    @references = references
    @refunded = []
  end

  # まだ返金していない支払いのIDを、古い順に返す
  def charges(reference)
    @references.fetch(reference) - @refunded
  end

  # 支払いを1件返金する
  def refund(id)
    if id == @failing
      @failing = nil
      raise Timeout, "レスポンスが届きません"
    end
    @refunded << id
  end

  # 指定した支払いの返金を、1回だけ失敗させる
  def timeout_on(id) = @failing = id

  # 返金していない支払いを、全部の世帯から集める
  def paid
    @references.values.flatten - @refunded
  end
end`,
  },
  spec: {
    file: 'spec/lib/refund_duplicates_spec.rb',
    code: `RSpec.describe RefundDuplicates do
  let(:service) do
    CardPayment.new(
      "fee-5" => %w[ch_5 ch_178 ch_574],
      "fee-17" => %w[ch_17],
      "fee-41" => %w[ch_41 ch_214]
    )
  end

  def run(**options)
    RefundDuplicates.new(service)
      .run(%w[fee-5 fee-17 fee-41], **options)
  end

  it "最初の支払いだけを残して返金する" do
    expect(run(expected: 3)[:targets])
      .to eq(%w[ch_178 ch_574 ch_214])
    expect(service.paid)
      .to eq(%w[ch_5 ch_17 ch_41])
  end

  it "dry_run では、対象を返すだけで返金しない" do
    result = run(dry_run: true)
    expect(result[:targets].size).to eq(3)
    expect(service.paid.size).to eq(6)
  end

  it "予定の件数がないか違えば、1件も返金しない" do
    expect { run }
      .to raise_error(/3件/)
    expect { run(expected: 2) }
      .to raise_error(/3件/)
    expect(service.paid.size).to eq(6)
  end

  it "失敗した支払いを返し、残りの返金を続ける" do
    service.timeout_on("ch_178")
    expect(run(expected: 3)[:failed])
      .to eq(%w[ch_178])
    expect(service.paid)
      .to eq(%w[ch_5 ch_178 ch_17 ch_41])
  end

  it "もう一度実行すると、残りだけを返金する" do
    service.timeout_on("ch_178")
    run(expected: 3)
    expect(run(expected: 1)[:targets])
      .to eq(%w[ch_178])
    expect(run(expected: 0)[:targets]).to eq([])
    expect(service.paid)
      .to eq(%w[ch_5 ch_17 ch_41])
  end
end`,
  },
  answer: `class RefundDuplicates
  def initialize(service)
    @service = service
  end

  # references: 照合で見つかった世帯
  # expected: 返金する予定の件数
  # dry_run: 真なら、対象を返すだけで返金しない
  def run(references, expected: nil, dry_run: false)
    targets = references.flat_map do |reference|
      @service.charges(reference).drop(1)
    end
    return { targets: targets, failed: [] } if dry_run

    if targets.size != expected
      raise "対象は#{targets.size}件です（予定: #{expected.inspect}）"
    end

    failed = []
    targets.each do |charge|
      @service.refund(charge)
    rescue CardPayment::Timeout
      failed << charge
    end
    { targets: targets, failed: failed }
  end
end`,
}

export const postmortem: ReviewTask = {
  kind: 'review',
  title: 'ポストモーテムの下書き',
  diff: `@@ docs/postmortems/2026-10-27.md
+# 11月分の月謝を2回請求した
+
+## 影響
+多くの世帯に、月謝を2回請求した。
+
+## 経緯
+9:05 請求のジョブがタイムアウトし、リトライで先頭の世帯からやり直した
+9:14 ジョブを停止した
+11:30 返金が終わった
+
+## 原因と条件
+ジョブを書いた担当者が、リトライの動作を理解していなかった。
+
+## うまくいったこと
+保護者からの電話で、すぐに気づけた。
+
+## 再発防止策
+- 決済のコードは、必ず2人でレビューする
+- 決済の監視を強化する（11月中）
+- 1世帯ごとのジョブに分け、冪等キーを付ける
+  担当: 決済担当　期限: 11月13日
+  確認: テスト環境で同じ請求を2回送り、支払いが1件のままになる`,
  notes: [
    {
      line: 4,
      label: '必ず直す',
      text: '「多くの」では、影響の大きさが分かりません。照合で確認した172世帯と合計の2,236,000円を書いてください。返金がいつ終わったかと、未払いだった3世帯に連絡したことも影響に含めます。',
    },
    {
      line: 8,
      label: '必ず直す',
      text: '9時5分から14分までに、誰が何に気づき、何を根拠に停止を決めたのかが分かりません。9時10分の電話と、9時13分に比べた2つの件数を加えてください。気づくまでの時間と、止めるまでの時間を分けて計算できるようになります。',
    },
    {
      line: 12,
      label: '必ず直す',
      text: '担当者の理解を原因にすると、対策は「よく勉強する」になります。640世帯を1つのジョブで処理していたこと、請求済みかどうかを調べずに先頭からやり直すこと、レスポンスが届かない場合のテストがないことを書いてください。',
    },
    {
      line: 15,
      label: '必ず直す',
      text: '電話がなければ、気づくのはもっと遅れていました。「運がよかったこと」に移し、請求の件数が支払い済みの世帯の数を大きく超えても通知が届かなかったことを、原因と条件に加えてください。うまくいったことには「2つの件数を比べ、1分で停止を決めた」と書けます。',
    },
    {
      line: 18,
      label: '必ず直す',
      text: '2人で見ても、同じ見落としは起こります。どの状態になれば完了なのかも決まっていません。レビューを続けるなら「途中で失敗したら、どこからやり直すか」のように、調べる項目を書いてください。',
    },
    {
      line: 19,
      label: '必ず直す',
      text: '何を監視し、どうなったら誰に連絡するのかを決めてください。たとえば、請求の件数が支払い済みの世帯の数より10件以上多くなったら、決済担当に電話をかけます。担当者と、通知が届くことを確認する方法も書きます。',
    },
    {
      line: 20,
      label: 'よい点',
      text: '仕組みを変える対策になっています。担当、期限、完了を確認する方法もそろっているので、終わったかどうかをほかの人が確かめられます。',
    },
  ],
}
