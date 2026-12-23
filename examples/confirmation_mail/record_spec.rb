# frozen_string_literal: true

require_relative "../notices/setup"

VIEWS = File.join(__dir__, "views")
HOST = {host: "events.example.com", protocol: "https"}.freeze
SERVER = SmtpServer.new
def settings(port) = {address: "127.0.0.1", port:, open_timeout: 2, read_timeout: 1}

data = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING, mail: Mail::VERSION.version,
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"), views: {}, drafts: {}, sends: [], deliveries: []}

RSpec.describe "予約確認メールを送信する", order: :defined do
  let(:log) { StringIO.new }
  let(:ticket) { BookingIntake.call(event: Event.find(7), account: Account.find(1), name: "伊藤", source: "web") }

  before do
    prepare_booking
    SERVER.reset
    ActionMailer::Base.smtp_settings = settings(SERVER.port)
    ActionMailer::Base.default_url_options = HOST
    ActionMailer::Base.raise_delivery_errors = true
    ActionMailer::Base.logger = Logger.new(log, level: :debug, formatter: ->(_, _, _, m) { m + "\n" })
  end

  # 実行するたびに変わる識別子と時刻を、固定の値に置き換える。
  def steady(text)
    text.gsub(/[0-9a-f]+_[0-9a-f-]+@[\w.-]+/, "a1b2c3@web01.mail").gsub(/^Date: .*/, "Date: Tue, 25 May 2027 21:04:00 +0900")
        .gsub(/--==_mimepart_\w+(-[0-9a-f]+)?/, "--==_mimepart_01").gsub(/\(\d+\.\d+ms\)/, "(12.3ms)").gsub(/\\"127\.0\.0\.1\\" port \d+/, "smtp.example.com:587")
  end

  def lines = steady(log.string).split("\n").grep(/\A(Delivered|Failed|Skipped)/)

  def screen(mail)
    {from: mail[:from].decoded, to: mail.to, subject: mail.subject,
     text: (mail.text_part || (mail unless mail.mime_type == "text/html"))&.decoded&.strip,
     html: (mail.html_part || (mail if mail.mime_type == "text/html"))&.decoded&.strip}
  end

  it "メールを作成しても、送信するまでSMTPサーバーには届かない" do
    mail = ReservationMailer.confirmed(ticket)
    built = [mail.processed? ? true : false, SERVER.inbox.size]
    mail.deliver_now
    expect([built, SERVER.inbox.size]).to eq([[false, 0], 1])
    received = Mail.new(SERVER.inbox.first.data)
    expect(received.parts.map(&:mime_type)).to eq(%w[text/plain text/html])
    data[:views][:both] = {**screen(received), source: steady(SERVER.inbox.first.data).gsub("\r\n", "\n")}
    data[:built] = {before: built.last, after: SERVER.inbox.size}
  end

  it "ログレベルを info にすると、送信のログは出力されない" do
    ActionMailer::Base.logger = Logger.new(log, level: :info)
    ReservationMailer.confirmed(ticket).deliver_now
    data[:quiet] = log.string
    expect(log.string).to eq("")
  end

  it "HTML形式だけのメールを送信する" do
    Dir.mktmpdir do |dir|
      FileUtils.mkdir_p(File.join(dir, "reservation_mailer"))
      FileUtils.cp(File.join(VIEWS, "reservation_mailer/confirmed.html.erb"), File.join(dir, "reservation_mailer"))
      mailer = Class.new(ReservationMailer)
      mailer.mailer_name = "reservation_mailer"
      mailer.view_paths = [dir]
      mailer.confirmed(ticket).deliver_now
    end
    received = Mail.new(SERVER.inbox.first.data)
    expect(received.mime_type).to eq("text/html")
    data[:views][:html] = {**screen(received), source: steady(SERVER.inbox.first.data).gsub("\r\n", "\n")}
  end

  it "日時、リンク、宛先を修正前と修正後で比べる" do
    zone = Time.zone
    Time.zone = "UTC"
    data[:drafts][:time] = {before: [screen(DraftMailer.time(ticket).message)], after: [screen(ReservationMailer.confirmed(ticket).message)]}
    Time.zone = zone
    data[:drafts][:tokyo] = DraftMailer.time(Reservation.find(ticket.id)).message.decoded.strip
    expect { DraftMailer.link(ticket).message }.to raise_error(ActionView::Template::Error) { |e| data[:drafts][:path] = e.message.sub(/ for an instance.*/, "") }
    ActionMailer::Base.default_url_options = {}
    expect { ReservationMailer.confirmed(ticket).message }.to raise_error(ActionView::Template::Error) { |e| data[:drafts][:missing] = e.message }
    [[2, "青木 葵"], [3, "森"]].each { |id, name| Event.find(7).reserve!(Account.find(id), name) }
    tickets = Event.find(7).reservations.confirmed.order(:id)
    data[:drafts][:to] = {before: [screen(DraftMailer.called_off(Event.find(7)).message)], after: tickets.map { |t| screen(EventMailer.called_off(t).message) }}
    expect(data[:drafts][:time][:before][0][:text]).to eq("開催日時　2027-08-21 10:00:00 UTC")
    expect(data[:drafts][:tokyo]).to eq("開催日時　2027-08-21 19:00:00 +0900")
    expect(data[:drafts][:to][:before][0][:to].size).to eq(3)
  end

  ANSWERS = {
    "accepted" => {},
    "unknown" => {"RCPT" => "550 5.1.1 No such user"},
    "busy" => {"RCPT" => "451 4.7.1 Try again later"},
    "closed" => {},
    "silent" => {"." => :silent}
  }.freeze

  ANSWERS.keys.product([true, false]).each do |answer, strict|
    it "SMTPサーバーのレスポンスが #{answer}、raise_delivery_errors が #{strict} の場合" do
      SERVER.reset(ANSWERS[answer])
      ActionMailer::Base.raise_delivery_errors = strict
      if answer == "closed"
        port = TCPServer.open("127.0.0.1", 0) { |s| s.addr[1] }
        ActionMailer::Base.smtp_settings = settings(port)
      end
      session = ActionDispatch::Integration::Session.new(MemberApp)
      session.post "/events/7/reservations", params: {account_id: 1, name: "伊藤"}
      row = {answer:, strict:, status: session.response.status, reservations: Reservation.confirmed.count,
             talk: SERVER.talk.reject { |_, line| line&.match?(/QUIT|221/) }, received: SERVER.inbox.size,
             log: lines}
      data[:sends] << row
      expect(row[:reservations]).to eq(1)
      expect(row[:status]).to eq(answer == "accepted" || !strict ? 303 : 500)
      expect(row[:received]).to eq(%w[accepted silent].include?(answer) ? 1 : 0)
    end
  end

  # SMTPサーバーが受け付けたメールを、宛先のメールサーバーに転送する。拒否されたら、差出人にバウンスメールを送信する。
  def relay(mail, target)
    Net::SMTP.start("127.0.0.1", target.port, "mail.example.test") { |smtp| smtp.send_message(mail.data, mail.from, mail.to) }
    "delivered"
  rescue Net::SMTPServerBusy
    "deferred"
  rescue Net::SMTPFatalError => e
    notice = "From: MAILER-DAEMON@mail.example.test\r\nTo: #{mail.from}\r\nSubject: Undelivered Mail Returned to Sender\r\n\r\n<#{mail.to.first}>: #{e.message.strip}"
    Net::SMTP.start("127.0.0.1", SERVER.port, "mail.example.test") { |smtp| smtp.send_message(notice, "", mail.from) }
    "bounced"
  end

  {"inbox" => {}, "gone" => {"RCPT" => "550 5.1.1 User unknown"}, "later" => {"RCPT" => "451 4.7.1 Greylisted"}, "junk" => {}}.each do |fate, answers|
    it "SMTPサーバーが受け付けた後の結果 #{fate}" do
      ReservationMailer.confirmed(ticket).deliver_now
      app = {received: SERVER.talk.reverse.find { |who, line| who == "server" && line.include?("queued") }.last, log: lines}
      target = SmtpServer.new(answers)
      first = SERVER.inbox.first
      history = [relay(first, target)]
      if history == ["deferred"]
        target.reset
        history << relay(first, target)
      end
      back = SERVER.inbox.drop(1).map { |m| {to: m.to, body: m.data.split("\r\n\r\n", 2).last.strip} }
      data[:deliveries] << {fate:, reservations: Reservation.confirmed.count, **app, history:, target: target.inbox.size, back:}
      expect(history).to eq({"inbox" => %w[delivered], "gone" => %w[bounced], "later" => %w[deferred delivered], "junk" => %w[delivered]}[fate])
      target.close
    end
  end

  #region spec
  it "本人にだけ、日本時間の開催日時とリンクを送信する" do
    ActionMailer::Base.delivery_method = :test

    ReservationMailer.confirmed(ticket).deliver_now

    mail = ActionMailer::Base.deliveries.last
    expect(mail.to).to eq(["ito@example.test"])
    [mail.text_part, mail.html_part].map(&:decoded).each do |body|
      expect(body).to include("8月21日（土）19:00（日本時間）")
      expect(body).to include("https://events.example.com/reservations/#{ticket.id}")
    end
  end
  #endregion

  after(:all) do
    text = JSON.pretty_generate(data) + "\n"
    raise "実行記録にホスト名が残っています" if text.include?(Socket.gethostname)
    File.write(File.join(__dir__, "records.json"), text)
  end
end
