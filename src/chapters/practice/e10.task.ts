import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const overdue: RubyTask = {
  kind: 'ruby',
  file: 'lib/overdue_notices.rb',
  start: `# 督促する貸し出しを選ぶ
class OverdueNotices
  # 何回目の督促を、期限から何日後に送るか
  STAGES = { 1 => 7, 2 => 21 }

  # sent は、これまでに送った督促の履歴
  def initialize(loans, sent)
    @loans = loans
    @sent = sent
  end

  # today に送る督促を返す
  def on(today)
    @loans.filter_map do |loan|
      next if loan.returned

      stage = STAGES.key(today - loan.due)
      Notice.new(loan.id, loan.due, stage) if stage
    end
  end
end`,
  support: {
    file: 'lib/loan.rb',
    code: `# 日付は、6月1日を1とした番号で表す
Loan = Data.define(:id, :due, :returned)

# 貸し出しの番号、返却期限、何回目の督促か
Notice = Data.define(:loan_id, :due, :stage)`,
  },
  spec: {
    file: 'spec/lib/overdue_notices_spec.rb',
    code: `RSpec.describe OverdueNotices do
  let(:loan) { Loan.new(31, 5, false) }
  let(:notice) { Notice.new(31, 5, 1) }

  def on(today, loan, sent = [])
    OverdueNotices.new([loan], sent).on(today)
  end

  it "期限から7日後に、1回目を送る" do
    expect(on(12, loan)).to eq([notice])
  end

  it "7日目に実行できなければ、次の日に送る" do
    expect(on(13, loan)).to eq([notice])
  end

  it "履歴にある督促は、もう送らない" do
    expect(on(12, loan, [notice])).to eq([])
    expect(on(15, loan, [notice])).to eq([])
  end

  it "21日を過ぎたら、2回目だけを送る" do
    second = Notice.new(31, 5, 2)
    expect(on(27, loan)).to eq([second])
    expect(on(27, loan, [notice])).to eq([second])
  end

  it "期限を延長した本は、1回目から送る" do
    extended = Loan.new(31, 19, false)
    expect(on(26, extended, [notice]))
      .to eq([Notice.new(31, 19, 1)])
  end

  it "返却された本は督促しない" do
    returned = Loan.new(31, 5, true)
    expect(on(12, returned)).to eq([])
  end
end`,
  },
  answer: `# 督促する貸し出しを選ぶ
class OverdueNotices
  # 何回目の督促を、期限から何日後に送るか
  STAGES = { 1 => 7, 2 => 21 }

  # sent は、これまでに送った督促の履歴
  def initialize(loans, sent)
    @loans = loans
    @sent = sent
  end

  # today に送る督促を返す
  def on(today)
    @loans.filter_map do |loan|
      next if loan.returned

      late = today - loan.due
      stage = STAGES.select { |_, days| late >= days }.keys.max
      next unless stage

      notice = Notice.new(loan.id, loan.due, stage)
      notice unless @sent.include?(notice)
    end
  end
end`,
  others: [
    `class OverdueNotices
  STAGES = { 1 => 7, 2 => 21 }

  def initialize(loans, sent)
    @loans = loans
    @sent = sent
  end

  def on(today)
    late = @loans.reject(&:returned).select { |loan| today - loan.due >= STAGES[1] }
    late.map { |loan| Notice.new(loan.id, loan.due, today - loan.due >= STAGES[2] ? 2 : 1) } - @sent
  end
end`,
  ],
}

export const deliveries = [
  ['09:02', 'n-71', 'delivering', '09:01'],
  ['13:40', 'n-74', 'delivered', '13:38'],
  ['13:55', 'n-71', 'delivering', '09:01'],
]

export const parcel: RubyTask = {
  kind: 'ruby',
  file: 'lib/parcel.rb',
  start: `# 配送会社の通知を受け取り、荷物の状態を更新する
class Parcel
  LABELS = {
    "shipped" => "発送しました",
    "delivering" => "配達中です",
    "brought_back" => "不在のため持ち帰りました",
    "delivered" => "配達しました"
  }

  def receive(event)
    @status = event.status
    :updated
  end

  # 利用者の画面に表示するメッセージ
  def label
    LABELS.fetch(@status)
  end
end`,
  support: {
    file: 'lib/event.rb',
    code: `# 配送会社から届いた通知。at は、荷物の状態が変わった時刻
Event = Data.define(:id, :status, :at)`,
  },
  spec: {
    file: 'spec/lib/parcel_spec.rb',
    code: `RSpec.describe Parcel do
  let(:parcel) { Parcel.new }

  # 6月18日の通知を渡す
  def receive(id, status, hour, minute)
    at = Time.new(2027, 6, 18, hour, minute)
    parcel.receive(Event.new(id, status, at))
  end

  it "古い通知が後から届いても、状態を戻さない" do
    receive("n-74", "delivered", 13, 38)
    result = receive("n-71", "delivering", 9, 1)
    expect(result).to eq(:ignored)
    expect(parcel.label).to eq("配達しました")
  end

  it "同じ通知の2回目は、何もしない" do
    first = receive("n-74", "delivered", 13, 38)
    second = receive("n-74", "delivered", 13, 38)
    expect([first, second])
      .to eq([:updated, :ignored])
  end

  it "持ち帰った荷物の再配達は、配達中に戻す" do
    receive("n-81", "delivering", 9, 1)
    receive("n-85", "brought_back", 10, 20)
    result = receive("n-90", "delivering", 16, 5)
    expect(result).to eq(:updated)
    expect(parcel.label).to eq("配達中です")
  end

  it "知らない状態が届いても、表示を変えない" do
    receive("n-71", "delivering", 9, 1)
    result = receive("n-73", "in_locker", 11, 30)
    expect(result).to eq(:unknown)
    expect(parcel.label).to eq("配達中です")
  end
end`,
  },
  answer: `# 配送会社の通知を受け取り、荷物の状態を更新する
class Parcel
  LABELS = {
    "shipped" => "発送しました",
    "delivering" => "配達中です",
    "brought_back" => "不在のため持ち帰りました",
    "delivered" => "配達しました"
  }

  def receive(event)
    return :unknown unless LABELS.key?(event.status)
    return :ignored if @changed_at && event.at <= @changed_at

    @status = event.status
    @changed_at = event.at
    :updated
  end

  # 利用者の画面に表示するメッセージ
  def label
    LABELS.fetch(@status)
  end
end`,
  others: [
    `class Parcel
  LABELS = {
    "shipped" => "発送しました",
    "delivering" => "配達中です",
    "brought_back" => "不在のため持ち帰りました",
    "delivered" => "配達しました"
  }

  def initialize
    @events = []
  end

  def receive(event)
    return :unknown unless LABELS.key?(event.status)
    return :ignored if @events.any? { |seen| seen.id == event.id }

    @events << event
    latest == event ? :updated : :ignored
  end

  def label = LABELS.fetch(latest.status)

  private

  def latest = @events.max_by(&:at)
end`,
  ],
}

export const update = `UPDATE parcels
SET status = 'delivered', changed_at = '2027-06-18 13:38:00'
WHERE id = 52 AND changed_at < '2027-06-18 13:38:00';`

export const change: ReviewTask = {
  kind: 'review',
  title: '督促の予定をリポジトリで管理する',
  diff: `@@ config/crontab
+# サーバーの時刻はUTC。日本時間の毎朝9時に実行する
+0 0 * * * /srv/library/current/bin/cron loans:remind
@@ bin/deploy
 for host in app01 app02; do
   ssh "$host" /srv/library/current/bin/restart
+  ssh "$host" crontab /srv/library/current/config/crontab
 done
@@ lib/tasks/loans.rake
+namespace :loans do
+  desc "返却期限を過ぎた人に督促メールを送る"
+  task remind: :environment do
+    notices = OverdueNotices.new(Loan.unreturned, SentNotice.notices)
+    notices.on(Date.today).each do |notice|
+      loan = Loan.find(notice.loan_id)
+      next unless loan.member.accepts_news?
+
+      OverdueMailer.remind(loan, notice.stage).deliver_now
+      SentNotice.create!(notice.to_h)
+    rescue => error
+      Rails.logger.error(error.message)
+    end
+    puts "督促メールを送信しました"
+  end
+end
@@ app/mailers/overdue_mailer.rb
 class OverdueMailer < ApplicationMailer
+  def remind(loan, stage)
+    @loan = loan
+    @stage = stage
+    mail to: loan.member.email,
+         subject: "『#{loan.book.title}』の返却期限が過ぎています"
+  end
 end`,
  notes: [
    {
      line: 2,
      label: 'よい点',
      text: '環境を準備する bin/cron を絶対パスで指定しています。日本時間をコメントに残しているので、時刻を変える人が9時間ずらし忘れる間違いも防げます。',
    },
    {
      line: 6,
      label: '必ず直す',
      text: 'app01 と app02 の両方に同じ予定が登録されます。どちらも同じ時刻に履歴を読むので、督促が2通ずつ届きます。登録するサーバーを1台に決め、履歴のテーブルには、貸し出しの番号、返却期限、何回目かの組のユニークインデックスも追加してください。',
    },
    {
      line: 13,
      label: '提案',
      text: 'サーバーの時刻はUTCなので、Date.today は日本時間の9時になるまで前の日を返します。今の予定なら同じ日付ですが、実行を8時に変えると1日ずれます。Date.current を使ってください。日付を引数で渡せると、別の日の結果も確認できます。',
    },
    {
      line: 15,
      label: '必ず直す',
      text: 'お知らせの配信を停止した人に、督促が届かなくなります。督促は本を借りている人に必要な連絡なので、この行は削除してください。止めるのは、宛先が存在しないと分かったメールアドレスだけです。',
    },
    {
      line: 17,
      label: '必ず直す',
      text: '送信した直後にタスクが止まると、履歴の行が保存されません。もう一度実行すると、同じ人に2通目が届きます。先に送信する予定を1人1行で保存し、送信はジョブに任せてください。',
    },
    {
      line: 19,
      label: '必ず直す',
      text: '全員への送信に失敗しても、タスクは終了ステータス0で終わり、bin/cron は担当者に通知しません。1人の失敗で全体を止めない方針には賛成です。失敗した件数を数え、最後に1件でもあれば abort で終えてください。ログには貸し出しの番号も必要です。',
    },
    {
      line: 22,
      label: '提案',
      text: '日付、対象の件数、送信した件数、失敗した件数を表示してください。このメッセージだけでは、対象が0件でも40件でも同じ表示になります。成功した時刻も保存すると、実行されなかった日に気づけます。',
    },
    {
      line: 31,
      label: '質問',
      text: '件名に本の題名を入れることは、図書館に確認しましたか。件名はスマートフォンの通知にも表示されるので、家族や同僚の目に入ります。何を借りたかを知られたくない人もいます。題名をログインした後の画面で確認してもらう方法を相談してください。',
    },
  ],
}

export const counts = [
  ['1回目', '期限から7日以上、21日未満', '69件'],
  ['2回目', '期限から21日以上たち、1回目を送った履歴がある', '35件'],
  ['2回目', '4月1日より前に期限を過ぎ、履歴がない', '6,360件（うち1年以上前が5,204件）'],
  ['合計', '', '6,464件'],
]

export const request = `督促が直ったそうで助かります。明日の朝から動かしてください。
1年以上返していない人には、電話もかけようと思います。
名前と電話番号の一覧をExcelで開けるファイルにして、
このメールに添付してもらえますか。`

export const exporting: RubyTask = {
  kind: 'ruby',
  file: 'app/models/loan_export.rb',
  start: `# 貸し出しを何件かずつ読み、CSVのファイルに分けて保存する
class LoanExport
  # record は、どこまで進んだかの記録
  def initialize(loans, storage, record, size: 1000)
    @loans = loans
    @storage = storage
    @record = record
    @size = size
  end

  # 途中で止まったら、もう一度呼び出して続きを作る
  def run
    loop do
      last = @loans.last_id
      rows = @loans
        .read(@record.last_id, last, @size)
      break if rows.empty?

      @record.update!(last_id: rows.last.id)
      number = @storage.files.size + 1
      @storage.save("part-#{number}.csv", csv(rows))
    end
    @record.update!(state: "finished")
  end

  private

  def csv(rows) = rows.map(&:to_csv).join
end`,
  support: {
    file: 'lib/export_parts.rb',
    code: `# loan_exports テーブルの1行の代わり。止まっても残る。
# parts と until_id は、まだ使っていないカラム
Record = Struct.new(
  :state,   # running か finished
  :last_id, # ここまで出力した
  :parts,   # 保存したファイルの数
  :until_id # 出力する最後のID
) do
  # 渡した値を、1つのSQLでまとめて保存する
  def update!(**values)
    values.each { |key, value| self[key] = value }
  end
end

# ファイルの保存先の代わり。同じ名前で保存すると上書きする
class Storage
  attr_reader :files, :count

  def initialize
    @files = {}
    @count = 0
  end

  def save(name, csv)
    @count += 1
    @files[name] = csv
  end
end

# loans テーブルの代わり
class Loans
  def initialize(rows) = @rows = rows

  # 一番新しい貸し出しのID
  def last_id = @rows.last.id

  # after の次から last までを、limit 件まで読む
  def read(after, last, limit)
    ids = (after + 1)..last
    @rows.select { |row| ids.cover?(row.id) }
      .first(limit)
  end
end

# 貸し出し1件。shelf は本の分類
Loan = Data.define(:id, :shelf) do
  def to_csv = "#{id},#{shelf}\\n"
end`,
  },
  spec: {
    file: 'spec/models/loan_export_spec.rb',
    code: `Stopped = Class.new(StandardError)

# 2回目に保存する直前か直後に、デプロイで止まる
class DeployDuring
  def initialize(storage, timing)
    @storage = storage
    @timing = timing
    @calls = 0
  end

  def files = @storage.files

  def save(name, csv)
    @calls += 1
    stop = @calls == 2
    raise Stopped if stop && @timing == :before
    @storage.save(name, csv)
    raise Stopped if stop
  end
end

# 2つ目のファイルを保存し、記録した直後に止まる
class StoppedRecord < Record
  attr_accessor :storage

  def update!(**)
    super
    raise Stopped if storage.count == 2
  end
end

RSpec.describe LoanExport do
  let(:rows) do
    (1..7).map { |id| Loan.new(id, "文学") }
  end
  let(:loans) { Loans.new(rows) }
  let(:storage) { Storage.new }
  let(:record) { Record.new("running", 0, 0) }

  # 3件ずつのファイルに分ける
  def run(target = storage, saved = record)
    LoanExport.new(loans, target, saved, size: 3)
      .run
  end

  def stop(timing)
    target = DeployDuring.new(storage, timing)
    expect { run(target) }.to raise_error(Stopped)
    expect(record.state).to eq("running")
  end

  # 保存したファイルに書かれているID
  def ids
    storage.files.values.join.lines.map(&:to_i)
  end

  it "3件ずつのファイルに分け、最後に完了にする" do
    run
    expect(storage.files.size).to eq(3)
    expect(ids).to eq([1, 2, 3, 4, 5, 6, 7])
    expect(record.state).to eq("finished")
  end

  it "保存する直前に止まっても、1件も抜けない" do
    stop(:before)
    run
    expect(ids).to eq([1, 2, 3, 4, 5, 6, 7])
  end

  it "保存した直後に止まっても、重複しない" do
    stop(:after)
    run
    expect(ids).to eq([1, 2, 3, 4, 5, 6, 7])
  end

  it "記録した直後に止まっても、抜けも重複もない" do
    stopped = StoppedRecord.new("running", 0, 0)
    stopped.storage = storage
    expect { run(storage, stopped) }
      .to raise_error(Stopped)
    # 残った記録を読み直して再開する
    run(storage, Record.new(*stopped))
    expect(ids).to eq([1, 2, 3, 4, 5, 6, 7])
  end

  it "再開したら、続きのファイルだけを保存する" do
    stop(:before)
    expect { run }
      .to change { storage.count }.by(2)
  end

  it "止まっている間に増えた貸し出しは入れない" do
    stop(:before)
    rows << Loan.new(8, "歴史")
    run
    expect(ids).to eq([1, 2, 3, 4, 5, 6, 7])
  end
end`,
  },
  answer: `# 貸し出しを何件かずつ読み、CSVのファイルに分けて保存する
class LoanExport
  # record は、どこまで進んだかの記録
  def initialize(loans, storage, record, size: 1000)
    @loans = loans
    @storage = storage
    @record = record
    @size = size
  end

  # 途中で止まったら、もう一度呼び出して続きを作る
  def run
    last = @record.until_id || @loans.last_id
    @record.update!(until_id: last)
    loop do
      rows = @loans
        .read(@record.last_id, last, @size)
      break if rows.empty?

      number = @record.parts + 1
      @storage.save("part-#{number}.csv", csv(rows))
      @record.update!(last_id: rows.last.id, parts: number)
    end
    @record.update!(state: "finished")
  end

  private

  def csv(rows) = rows.map(&:to_csv).join
end`,
  others: [
    `class LoanExport
  def initialize(loans, storage, record, size: 1000)
    @loans, @storage, @record, @size = loans, storage, record, size
  end

  def run
    @record.until_id ||= @loans.last_id
    until (rows = @loans.read(@record.last_id, @record.until_id, @size)).empty?
      @storage.save("loans-#{rows.first.id}.csv", rows.map(&:to_csv).join)
      @record.update!(last_id: rows.last.id)
    end
    @record.update!(state: "finished")
  end
end`,
  ],
}
