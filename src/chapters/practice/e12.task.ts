import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const migration: ReviewTask = {
  kind: 'review',
  title: '返却場所をIDで保存する',
  diff: `@@ db/migrate/20261224090000_use_station_id_in_rides.rb
+class UseStationIdInRides < ActiveRecord::Migration[8.1]
+  def up
+    add_column :rides, :station_id, :bigint, null: false
+
+    Ride.find_each do |ride|
+      station = Station.find_by!(name: ride.station_name)
+      ride.update!(station_id: station.id)
+    end
+
+    add_foreign_key :rides, :stations
+    remove_column :rides, :station_name
+  end
+end
@@ app/models/ride.rb
 class Ride < ApplicationRecord
+  belongs_to :station
 end`,
  notes: [
    {
      line: 2,
      label: '必ず直す',
      text: '最初に lock_wait_timeout を短くしてください。rides を使う集計などが続いていると、ALTER TABLE はその終了を待ち、後から届いた貸し出しと返却も待たされます。5秒で失敗するようにしておけば、受付はすぐに元に戻ります。',
    },
    {
      line: 3,
      label: '必ず直す',
      text: 'NOT NULL で追加すると、station_id を知らない前のバージョンの INSERT がエラーになります。貸し出し中は、返却する駐輪場もまだ決まっていません。NULL を許可してください。',
    },
    {
      line: 3,
      label: 'よい点',
      text: '型を stations の主キーと同じ bigint にしています。型が違うと、外部キーを追加できません。',
    },
    {
      line: 5,
      label: '必ず直す',
      text: '300万件を1件ずつ更新するので、終わるまでデプロイが先へ進みません。マイグレーションではカラムを追加するだけにして、既存の行に値を入れる処理は別に用意し、件数を区切って実行してください。',
    },
    {
      line: 6,
      label: '必ず直す',
      text: '名前が stations にない行が1件でもあると、find_by! が例外を発生させて止まります。MySQLでは追加したカラムがそのまま残るので、もう一度実行すると、今度は最初の add_column が失敗します。先に名前の一覧を調べ、変換できない行の扱いを決めてください。',
    },
    {
      line: 10,
      label: '必ず直す',
      text: '外部キーの追加が終わるまで、rides への書き込みが待たされます。別のマイグレーションに分け、復元したデータベースで時間を測ってから、実行する日時を決めてください。',
    },
    {
      line: 11,
      label: '必ず直す',
      text: 'この時点では、前のバージョンがまだ station_name を読み書きしています。削除すると貸し出しと返却が500エラーになり、前のバージョンに戻しても直りません。どのサーバーも station_name を使わなくなってから、別のデプロイで削除してください。',
    },
    {
      line: 16,
      label: '必ず直す',
      text: 'belongs_to は、関連先のレコードがなければ保存を失敗させます。貸し出し中は station_id が空なので、自転車を貸し出せなくなります。optional: true を付けてください。',
    },
  ],
}

export const backfill: RubyTask = {
  kind: 'ruby',
  file: 'lib/station_backfill.rb',
  start: `class StationBackfill
  # stations: 駐輪場の名前とIDの対応
  # size: 1回に読み込む件数
  # stop: 真を返したら、次の件数を読み込まずに終わる
  def initialize(table, stations, size: 1000,
                 stop: -> { false })
    @table = table
    @stations = stations
    @size = size
    @stop = stop
  end

  # 更新した件数と、変換できなかった行のIDを返す
  def run
    updated = 0
    @table.pending.each do |ride|
      id = @stations.fetch(ride.station_name)
      updated += @table.update([ride.id],
                               station_id: id)
    end
    { updated: updated, unknown: [] }
  end
end`,
  support: {
    file: 'lib/ride_table.rb',
    code: `# ridesテーブルの代わり。
# pending と update を1回呼び出すと、
# SQLを1回実行したことになる
class RideTable
  Ride = Struct.new(:id, :station_name,
                    :station_id)
  attr_reader :sizes

  def initialize(*rows)
    @rides = rows.map { |row| Ride.new(*row) }
    @sizes = []
  end

  # station_id が空の行を、IDの順に読み込む。
  # after より大きいIDを、limit 件まで返す
  def pending(after: 0, limit: nil)
    rows = @rides.select do |ride|
      ride.station_id.nil? && ride.id > after
    end
    rows = rows.first(limit) if limit
    @sizes << rows.size
    rows.map(&:dup)
  end

  # IDが一致し、station_id が空の行だけを更新する。
  # name を渡すと、今もその名前の行だけに絞る。
  # 更新した件数を返す
  def update(ids, station_id:, name: nil)
    @interrupt&.call(@rides)
    @interrupt = nil
    rows = @rides.select do |ride|
      ids.include?(ride.id) &&
        ride.station_id.nil? &&
        (name.nil? || ride.station_name == name)
    end
    rows.each do |ride|
      ride.station_id = station_id
    end
    rows.size
  end

  # 最初の更新の直前に、ほかの処理を割り込ませる
  def interrupt(&block) = @interrupt = block

  def station_ids = @rides.map(&:station_id)
end`,
  },
  spec: {
    file: 'spec/lib/station_backfill_spec.rb',
    code: `RSpec.describe StationBackfill do
  let(:stations) do
    { "駅前" => 1, "駅前駐輪場" => 1, "市役所" => 2 }
  end
  let(:table) do
    RideTable.new([1, "駅前"], [2, "駅前駐輪場"],
                  [3, "旧図書館"], [4, "市役所"])
  end

  def run(**options)
    StationBackfill
      .new(table, stations, **options).run
  end

  def ids = table.station_ids

  it "対応のない名前は残し、行のIDを返す" do
    expect(run).to eq(updated: 3, unknown: [3])
    expect(ids).to eq([1, 1, nil, 2])
  end

  it "1回に読み込む件数を、size 以下にする" do
    run(size: 2)
    expect(table.sizes.max).to eq(2)
    expect(ids).to eq([1, 1, nil, 2])
  end

  it "途中で止めても、次の実行で続きを更新する" do
    answers = [false, true]
    run(size: 2, stop: -> { answers.shift })
    expect(ids).to eq([1, 1, nil, nil])

    run(size: 2)
    expect(ids).to eq([1, 1, nil, 2])
  end

  it "読み込んだ後に名前が訂正された行を更新しない" do
    table.interrupt do |rides|
      rides[0].station_name = "市役所"
    end
    run
    expect(ids[0]).to be_nil
  end
end`,
  },
  answer: `class StationBackfill
  # stations: 駐輪場の名前とIDの対応
  # size: 1回に読み込む件数
  # stop: 真を返したら、次の件数を読み込まずに終わる
  def initialize(table, stations, size: 1000,
                 stop: -> { false })
    @table = table
    @stations = stations
    @size = size
    @stop = stop
  end

  # 更新した件数と、変換できなかった行のIDを返す
  def run
    updated = 0
    unknown = []
    last_id = 0
    until @stop.call
      rides = @table.pending(after: last_id, limit: @size)
      break if rides.empty?

      rides.group_by(&:station_name).each do |name, group|
        ids = group.map(&:id)
        if @stations.key?(name)
          updated += @table.update(ids, station_id: @stations[name], name: name)
        else
          unknown.concat(ids)
        end
      end
      last_id = rides.last.id
    end
    { updated: updated, unknown: unknown }
  end
end`,
}

export const canary = `10分間の集計          リクエスト  500番台  1秒を超えた
  app01（v13）          1,240件      0件      41件
  app02（v12）          1,212件      0件       8件
  app03（v12）          1,228件      0件      10件

確認用の自転車
  貸し出し 成功   返却 成功   領収メール 届かない

リトライ待ちのジョブ
  更新する前   2件  Net::ReadTimeout（メールの配信サービス）
  更新した後  19件  上の2件と、
                    ActiveJob::UnknownJobClassError が17件
                    Failed to instantiate job, class \`ReceiptJob\` doesn't exist`
