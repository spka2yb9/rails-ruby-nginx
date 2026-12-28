import type { ReviewTask, RubyTask, SqlTask } from '../../labs/tasks'

export const available: SqlTask = {
  kind: 'sql',
  tables: [
    {
      name: 'items',
      columns: ['id INTEGER PRIMARY KEY', 'name TEXT', 'quantity INTEGER'],
      rows: [
        [1, 'プロジェクター', 2],
        [2, 'ノートPC', 3],
        [3, '会議用スピーカー', 1],
        [4, '延長コード', 4],
      ],
    },
    {
      name: 'loans',
      columns: ['id INTEGER PRIMARY KEY', 'item_id INTEGER', 'member_id INTEGER', 'status TEXT'],
      rows: [
        [1, 1, 101, 'lent'],
        [2, 1, 102, 'reserved'],
        [3, 2, 101, 'returned'],
        [4, 2, 103, 'lent'],
        [5, 3, 102, 'returned'],
        [6, 3, 103, 'returned'],
      ],
    },
  ],
  start: `SELECT items.name,
       items.quantity - COUNT(loans.id) AS available
FROM items
JOIN loans ON loans.item_id = items.id
GROUP BY items.id
ORDER BY items.id;`,
  expected: {
    columns: ['name', 'available'],
    values: [
      ['プロジェクター', '0'],
      ['ノートPC', '2'],
      ['会議用スピーカー', '1'],
      ['延長コード', '4'],
    ],
  },
  ordered: true,
  answer: `SELECT items.name,
       items.quantity - COUNT(loans.id) AS available
FROM items
LEFT JOIN loans
  ON loans.item_id = items.id
  AND loans.status IN ('lent', 'reserved')
GROUP BY items.id
ORDER BY items.id;`,
}

export const unique: SqlTask = {
  kind: 'sql',
  tables: [
    {
      name: 'loans',
      columns: ['id INTEGER PRIMARY KEY', 'item_id INTEGER', 'member_id INTEGER', 'status TEXT'],
      rows: [
        [1, 1, 101, 'returned'],
        [2, 1, 101, 'returned'],
        [3, 1, 101, 'lent'],
        [4, 2, 102, 'lent'],
      ],
    },
  ],
  start: `CREATE UNIQUE INDEX index_loans_on_item_and_member
  ON loans (item_id, member_id);`,
  // 重複した行の追加はエラーにせず、追加しないで次へ進む。
  check: `INSERT OR IGNORE INTO loans (id, item_id, member_id, status) VALUES (5, 1, 101, 'lent');
INSERT OR IGNORE INTO loans (id, item_id, member_id, status) VALUES (6, 1, 102, 'lent');
UPDATE loans SET status = 'returned' WHERE id = 4;
INSERT OR IGNORE INTO loans (id, item_id, member_id, status) VALUES (7, 2, 102, 'lent');
SELECT id, item_id, member_id, status FROM loans ORDER BY id;`,
  expected: {
    columns: ['id', 'item_id', 'member_id', 'status'],
    values: [
      ['1', '1', '101', 'returned'],
      ['2', '1', '101', 'returned'],
      ['3', '1', '101', 'lent'],
      ['4', '2', '102', 'returned'],
      ['6', '1', '102', 'lent'],
      ['7', '2', '102', 'lent'],
    ],
  },
  answer: `ALTER TABLE loans
  ADD COLUMN lent_member_id INTEGER
  GENERATED ALWAYS AS (CASE WHEN status = 'lent' THEN member_id END) VIRTUAL;

CREATE UNIQUE INDEX index_loans_on_item_and_lent_member
  ON loans (item_id, lent_member_id);`,
  others: [
    `CREATE UNIQUE INDEX index_loans_on_item_and_member
  ON loans (item_id, member_id) WHERE status = 'lent';`,
  ],
}

export const checkout: RubyTask = {
  kind: 'ruby',
  file: 'app/models/checkout.rb',
  start: `class Checkout
  Unavailable = Class.new(StandardError)

  def self.call(unit_id, member_id)
    unit = Unit.find(unit_id)
    raise Unavailable if unit.status != "available"

    Unit.where(id: unit_id)
        .update_all(status: "lent")
    Loan.create!(unit_id:, member_id:)
  end
end`,
  support: {
    file: 'UnitとLoanの代わりのコード',
    code: `class Unit
  ROWS = {}
  Scope = Struct.new(:id, :conditions)

  # ほかの処理が実行されるタイミングを再現する。
  # 登録した処理を1回だけ実行する。
  def self.meanwhile(&block) = @other = block
  def self.run_other
    other, @other = @other, nil
    other&.call
  end

  # 行を読み取る。その直後に、ほかの処理が実行される。
  def self.find(id)
    unit = new(id)
    run_other
    unit
  end

  def self.where(id:, **conditions)
    Scope.new(id, conditions)
  end

  attr_reader :status

  def initialize(id)
    @id = id
    @status = ROWS.fetch(id)[:status]
  end

  # 行をロックし、最新の内容を読み直す。
  # その後でブロックを実行する。
  def with_lock
    @status = ROWS.fetch(@id)[:status]
    yield
  end

  def update!(changes)
    ROWS.fetch(@id).update(changes)
  end
end

class Unit::Scope
  # 条件に合う行を1つのUPDATEで更新する。
  # 更新した行数を返す。
  def update_all(changes)
    Unit.run_other
    row = Unit::ROWS.fetch(id)
    match = conditions.all? do |column, value|
      row[column] == value
    end
    return 0 unless match

    row.update(changes)
    1
  end
end

class Loan
  ALL = []

  def self.create!(**values) = ALL << values
end`,
  },
  spec: {
    file: 'spec/models/checkout_spec.rb',
    code: `RSpec.describe Checkout do
  before do
    Unit::ROWS[17] = { status: "available" }
    Loan::ALL.clear
  end

  it "空いている備品を貸し出す" do
    Checkout.call(17, 101)
    expect(Unit::ROWS[17][:status]).to eq("lent")
    expect(Loan::ALL)
      .to eq([{ unit_id: 17, member_id: 101 }])
  end

  it "貸し出し中の備品は貸し出さない" do
    Unit::ROWS[17] = { status: "lent" }
    expect { Checkout.call(17, 101) }
      .to raise_error(Checkout::Unavailable)
    expect(Loan::ALL).to be_empty
  end

  it "途中でほかの人に貸し出されたら、記録を増やさない" do
    Unit.meanwhile do
      Unit::ROWS[17] = { status: "lent" }
      Loan.create!(unit_id: 17, member_id: 102)
    end
    expect { Checkout.call(17, 101) }
      .to raise_error(Checkout::Unavailable)
    expect(Loan::ALL)
      .to eq([{ unit_id: 17, member_id: 102 }])
  end
end`,
  },
  answer: `class Checkout
  Unavailable = Class.new(StandardError)

  def self.call(unit_id, member_id)
    updated = Unit.where(id: unit_id, status: "available")
                  .update_all(status: "lent")
    raise Unavailable if updated == 0

    Loan.create!(unit_id:, member_id:)
  end
end`,
  others: [
    `class Checkout
  Unavailable = Class.new(StandardError)

  def self.call(unit_id, member_id)
    unit = Unit.find(unit_id)
    unit.with_lock do
      raise Unavailable if unit.status != "available"

      unit.update!(status: "lent")
      Loan.create!(unit_id:, member_id:)
    end
  end
end`,
  ],
}

export const bulk: ReviewTask = {
  kind: 'review',
  title: '備品をまとめて貸し出せるようにする',
  diff: `@@ app/models/bulk_checkout.rb
+class BulkCheckout
+  LimitExceeded = Class.new(StandardError)
+  LIMIT = 5
+
+  def self.call(unit_ids, member)
+    count = member.loans.where(status: "lent").count + unit_ids.size
+    raise LimitExceeded if count > LIMIT
+
+    Unit.transaction do
+      unit_ids.each { |id| Checkout.call(id, member.id) }
+      Notice.lent(member, unit_ids)
+    end
+  rescue ActiveRecord::Deadlocked
+    retry
+  end
+end
@@ spec/models/bulk_checkout_spec.rb
+  it "3台をまとめて貸し出す" do
+    BulkCheckout.call([31, 12, 25], member)
+    expect(member.loans.where(status: "lent").count).to eq(3)
+  end`,
  notes: [
    {
      line: 6,
      label: '必ず直す',
      text: 'トランザクションの外で、ロックせずに数えています。3台借りている人が2つの画面から2台ずつ同時に申し込むと、どちらも5台以内と判定され、7台になります。member.with_lock の中で数えてから貸し出してください。備品の行をロックしても、2つの申し込みで選んだ備品が違えば、互いに待ちません。',
    },
    {
      line: 10,
      label: '必ず直す',
      text: '渡された順に更新しています。[12, 31] と [31, 12] の申し込みが同時に届くと、互いに相手のロックを待ってデッドロックになります。unit_ids.sort.each にして、順番をそろえてください。',
    },
    {
      line: 11,
      label: '必ず直す',
      text: 'コミットする前に通知を送っています。この後でロールバックされても、送った通知は取り消せません。リトライすると、もう一度送られます。コミットした後に1回だけ送ってください。',
    },
    {
      line: 13,
      label: 'よい点',
      text: 'トランザクションの外側で例外を処理しているので、リトライすると最初の1台からやり直します。ロールバックされた分が抜けたまま続くことはありません。',
    },
    {
      line: 14,
      label: '必ず直す',
      text: 'リトライの回数に上限がなく、間隔も空けていません。デッドロックが続くと、リクエストが終わらなくなります。3回で例外を呼び出し元に伝え、待ち時間を少しずつ延ばしてください。',
    },
    {
      line: 20,
      label: '提案',
      text: '成功する場合しか確認していません。1台がすでに貸し出し中のときに、残りの2台も貸し出されないことと、通知が送られないことも確認してください。',
    },
  ],
}
