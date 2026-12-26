import type { RubyTask, SqlTask } from '../../labs/tasks'

export const report: RubyTask = {
  kind: 'ruby',
  file: 'lib/order_report.rb',
  start: `class OrderReport
  SLO = 0.995

  # lines は直近28日間のログ
  def initialize(lines)
    @lines = lines
  end

  # 注文の成功率（%）
  def success_rate
    good = @lines.count { |line| line.status < 400 }
    good / @lines.size * 100
  end

  # SLOを守りながら、あと何件まで失敗できるか
  def budget_left
    (@lines.size * (1 - SLO)).floor
  end

  # オンコール担当に電話するかどうか
  def alert?
    error_rate(60) >= 7.2
  end

  private

  # 直近の minutes 分に失敗した注文の割合（%）
  def error_rate(minutes)
    recent = @lines.select do |line|
      line.minutes_ago <= minutes
    end
    bad = recent.count { |line| line.status >= 500 }
    bad * 100.0 / recent.size
  end
end`,
  support: {
    file: 'ログの1行を表すクラス',
    code: `# request     "POST /orders" のような文字列
# status      ステータスコード
# minutes_ago 何分前のリクエストか
Line = Data.define(
  :request, :status, :minutes_ago
)`,
  },
  spec: {
    file: 'spec/lib/order_report_spec.rb',
    code: `RSpec.describe OrderReport do
  # 同じ注文を count 件並べる
  def orders(status, count, ago: 9000)
    line = Line.new("POST /orders", status, ago)
    [line] * count
  end

  let(:others) do
    [Line.new("GET /menus", 200, 3),
     Line.new("GET /up", 200, 1)] * 500
  end

  it "注文だけを数える" do
    lines = orders(303, 192) + orders(502, 8) +
            others
    expect(OrderReport.new(lines).success_rate)
      .to eq(96.0)
  end

  it "売り切れと入力の間違いは成功に数える" do
    lines = orders(303, 180) + orders(409, 15) +
            orders(422, 4) + orders(500, 1)
    expect(OrderReport.new(lines).success_rate)
      .to eq(99.5)
  end

  it "失敗した注文をエラーバジェットから引く" do
    lines = orders(303, 1988) + orders(504, 12)
    expect(OrderReport.new(lines).budget_left)
      .to eq(-2)
  end

  it "失敗が続いている間は電話する" do
    lines = orders(303, 90, ago: 40) +
            orders(500, 10, ago: 40) +
            orders(500, 2, ago: 2) + others
    report = OrderReport.new(lines)
    expect(report.alert?).to be(true)
  end

  it "5分以上前に復旧していれば電話しない" do
    lines = orders(500, 30, ago: 40) +
            orders(303, 20, ago: 2)
    report = OrderReport.new(lines)
    expect(report.alert?).to be(false)
  end
end`,
  },
  answer: `class OrderReport
  SLO = 0.995
  GOOD = [303, 409, 422].freeze

  # lines は直近28日間のログ
  def initialize(lines)
    @orders = lines.select do |line|
      line.request == "POST /orders"
    end
  end

  # 注文の成功率（%）
  def success_rate
    good = @orders.count { |line| good?(line) }
    good * 100.0 / @orders.size
  end

  # SLOを守りながら、あと何件まで失敗できるか
  def budget_left
    budget = (@orders.size * (1 - SLO)).floor
    budget - @orders.count { |line| !good?(line) }
  end

  # オンコール担当に電話するかどうか
  def alert?
    [60, 5].all? { |minutes| error_rate(minutes) >= 7.2 }
  end

  private

  def good?(line) = GOOD.include?(line.status)

  # 直近の minutes 分に失敗した注文の割合（%）
  def error_rate(minutes)
    recent = @orders.select do |line|
      line.minutes_ago <= minutes
    end
    bad = recent.count { |line| !good?(line) }
    bad * 100.0 / recent.size
  end
end`,
}
// 解説で触れる書き方。5つのテストは通るが、429や404も成功に数える。
report.others = [report.answer.replace('GOOD.include?(line.status)', 'line.status < 500')]

export const indexes: SqlTask = {
  kind: 'sql',
  tables: [
    {
      name: 'orders',
      columns: ['id INTEGER PRIMARY KEY', 'company_id INTEGER', 'deliver_on TEXT', 'status TEXT', 'ordered_at TEXT', 'menu TEXT'],
      rows: [
        [195988, 12, '2027-06-30', 'delivered', '2027-06-30 00:39', '日替わり'],
        [197948, 12, '2027-07-01', 'cooked', '2027-07-01 00:52', 'のり弁当'],
        [197971, 11, '2027-07-01', 'accepted', '2027-07-01 00:58', '幕の内'],
        [197988, 28, '2027-07-01', 'accepted', '2027-07-01 00:59', '日替わり'],
        [198012, 12, '2027-07-02', 'accepted', '2027-07-01 23:26', '幕の内'],
      ],
    },
  ],
  start: `CREATE INDEX by_company ON orders (company_id);
CREATE INDEX by_deliver_on ON orders (deliver_on);
CREATE INDEX by_status ON orders (status);`,
  // インデックスのカラムの順番から、4つの検索が読む行を判定する。
  check: `WITH parts AS (
  SELECT l.name AS name, i.name AS part
  FROM pragma_index_list('orders') AS l, pragma_index_info(l.name) AS i
  ORDER BY l.name, i.seqno
), lists AS (
  SELECT group_concat(part, ',') || ',' AS list FROM parts GROUP BY name
), searches (no, search, best, sorted) AS (
  VALUES (1, '会社の注文履歴', 'company_id,deliver_on,%', ''),
         (2, '調理場の一覧', 'deliver_on,status,ordered_at,%', 'deliver_on,status,%'),
         (2, '調理場の一覧', 'status,deliver_on,ordered_at,%', 'status,deliver_on,%'),
         (3, '6月分の請求', 'company_id,deliver_on,%', ''),
         (4, '先週の日ごとの件数', 'deliver_on,%', '')
)
SELECT search AS "調べること",
  CASE WHEN SUM(EXISTS (SELECT 1 FROM lists WHERE list LIKE best)) > 0 THEN '必要な行だけを読む'
       WHEN SUM(EXISTS (SELECT 1 FROM lists WHERE list LIKE sorted)) > 0 THEN '必要な行だけを読み、並べ替える'
       ELSE '余分な行も読む' END AS "結果"
FROM searches GROUP BY no
UNION ALL
SELECT 'インデックスの数', COUNT(*) FROM lists;`,
  expected: {
    columns: ['調べること', '結果'],
    values: [
      ['会社の注文履歴', '必要な行だけを読む'],
      ['調理場の一覧', '必要な行だけを読む'],
      ['6月分の請求', '必要な行だけを読む'],
      ['先週の日ごとの件数', '必要な行だけを読む'],
      ['インデックスの数', '2'],
    ],
  },
  answer: `CREATE INDEX by_company_deliver_on
  ON orders (company_id, deliver_on);
CREATE INDEX by_deliver_on_status
  ON orders (deliver_on, status, ordered_at);`,
}

/** 記述の課題で渡す資料 */
export const peak = `平日の9時58分から10時まで（ロードバランサーのログ）
  注文　　　　　　1秒に 8件。Railsの処理は1件0.3秒
  メニューの表示　1秒に60件。Railsの処理は1件0.1秒

サーバー
  アプリ　app01 と app02 の2台。スレッドは1台10本、料金は1台1時間120円
  MySQL 　コネクションの上限は60本。アプリは1台10本、Sidekiqは5本、
  　　　　作業用に5本を使う。締め切り前のCPU使用率は18%

直近28日間の注文
  40,000件。SLOは成功率99.5%以上で、許容できる失敗は200件。残りは46件`
