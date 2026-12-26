# frozen_string_literal: true

# 第18章「Gitの差分」のコマンドを、本物のgitで実行する。リポジトリは一時ディレクトリに作り、終わると削除する。
require_relative "../merge/world"

EVENT = "app/models/event.rb"
RESERVATION = "app/models/reservation.rb"
SPEC = "spec/models/event_spec.rb"

world = World.new
root = world.dir(:deadline)
write = lambda do |path, text|
  FileUtils.mkdir_p(File.dirname("#{root}/#{path}"))
  File.write("#{root}/#{path}", text)
end
commit = ->(message, minute) { world.prepare(:deadline, "git add . && git commit -qF - <<'MESSAGE'\n#{message}MESSAGE", minute:) }

FileUtils.mkdir_p(root)
world.prepare(:deadline, "git init -q")
write[EVENT, <<~RUBY]
  class Event < ApplicationRecord
    has_many :reservations

    def reserve!(account, name)
      with_lock do
        confirmed = reservations.confirmed
        raise Reservation::Conflict if confirmed.count >= capacity

        reservations.create!(account: account, name: name)
      end
    end
  end
RUBY
write[RESERVATION, <<~RUBY]
  class Reservation < ApplicationRecord
    class Closed < StandardError; end
    class Conflict < StandardError; end

    belongs_to :event
    scope :confirmed, -> { where(status: "confirmed") }

    def change!(actor:, action:, name: nil)
      with_lock do
        raise Conflict unless status == "confirmed"
      end
    end
  end
RUBY
commit["予約の受付と変更を追加する\n", 1]

world.edit(:deadline, EVENT, "  has_many :reservations\n", <<~'RUBY'.gsub(/^(?=.)/, "  "))
  has_many :reservations

  def open_for_changes?(now = Time.current)
    now < closes_at
  end
RUBY
world.edit(:deadline, EVENT, "    with_lock do\n", "    with_lock do\n      raise Reservation::Closed unless open_for_changes?\n")
world.edit(:deadline, RESERVATION, "    with_lock do\n", "    with_lock do\n      raise Closed unless event.open_for_changes?\n")
write[SPEC, <<~RUBY]
  RSpec.describe Event do
    it "18時ちょうどの変更を受け付けない" do
      expect(event.open_for_changes?(event.closes_at)).to eq(false)
    end
  end
RUBY
commit[<<~TEXT, 2]
  前日の18時に予約の変更を締め切る

  主催者が18時に名簿の印刷を始める。18時ちょうどの変更も受け付けると、
  印刷した名簿と当日の参加者が合わなくなる。
TEXT
decided = world.prepare(:deadline, "git rev-parse --short HEAD")

world.edit(:deadline, EVENT, "    end\n  end\nend\n", <<~'RUBY')
      end
    end

    def roster
      reservations.confirmed.order(:id)
    end
  end
RUBY
commit["名簿に予約中の人だけを載せる\n", 3]

record = lambda do |command|
  out, code = world.run(:deadline, command)
  abort "失敗しました　#{command}\n#{out}" unless code.zero?
  {cmd: command, out:}
end
log = record["git log --oneline -- #{EVENT}"]
show = record["git show #{decided} -- #{EVENT}"]
world.edit(:deadline, EVENT, "    now < closes_at\n", "    now <= closes_at\n")
puts JSON.pretty_generate({log:, show:, grep: record["git grep -n 'open_for_changes?'"], diff: record["git diff -- #{EVENT}"], stat: record["git diff --stat"]})
