# frozen_string_literal: true

require_relative "member_setup"

CLOSES_AT = Time.zone.local(2027, 8, 20, 18)
PASSWORD = SecureRandom.hex(18)
MEMBERS = {
  ruby: RUBY_VERSION, rails: Rails.version, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
  rspec: RSpec::Core::Version::STRING, date: Date.today.iso8601
}

%w[owner visitor host other mori].each_with_index do |role, index|
  Account.create!(id: index + 101, email: "#{role}@example.test", password: PASSWORD)
end
[7, 8].each do |id|
  Event.create!(id: id, organizer_id: id + 96, capacity: id == 7 ? 2 : 6, closes_at: CLOSES_AT)
end
["青木 葵", "伊藤"].each_with_index do |name, index|
  Reservation.create!(id: index + 1, event_id: 7, account_id: index + 101, name: name,
                      note: index.zero? ? "双眼鏡を借りたい" : nil)
end

RSpec.describe "本人と主催者の予約操作", order: :defined do
  include ActiveSupport::Testing::TimeHelpers

  around do |example|
    # どのテストも同じ2件の予約から始める。テスト中の変更はロールバックし、次のテストに残さない。
    ActiveRecord::Base.transaction(joinable: false) do
      travel_to CLOSES_AT - 60
      example.run
      raise ActiveRecord::Rollback
    end
  ensure
    travel_back
  end

  let(:owner) { Account.find(101) }
  let(:event) { Event.find(7) }
  let(:ticket) { Reservation.find(1) }

  def browser
    ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
  end

  def form_token(client)
    client.get "/form"
    expect(client.response.status).to eq(200)
    client.response.body
  end

  def sign_in(client, role = "owner", password: PASSWORD)
    client.post "/login", params: {email: "#{role}@example.test", password: password,
                                   authenticity_token: form_token(client)}
    expect(client.response.status).to eq(204)
  end

  def identity(client)
    client.get "/me"
    client.response.status
  end

  it "ログアウトは操作した端末だけ、パスワード再設定は本人のすべての端末を無効にする" do
    a, b = browser, browser
    states = []
    snapshot = -> { states << {a: identity(a), b: identity(b), active: Login.count} }
    snapshot.call
    #region devices
    sign_in(a)
    expect(identity(a)).to eq(200)
    expect(identity(b)).to eq(401)
    #endregion
    expect(a.response.body).to eq("101")
    snapshot.call
    sign_in(b)
    snapshot.call
    a.delete "/logout", params: {authenticity_token: form_token(a)}
    expect(a.response.status).to eq(204)
    snapshot.call
    sign_in(a)
    owner.replace_password!(SecureRandom.hex(18))
    snapshot.call
    expect(states.map(&:values)).to eq([[401,401,0],[200,401,1],[200,200,2],[401,200,1],[401,401,0]])
    MEMBERS[:devices] = states
  end

  it "認証に失敗したらログインさせず、有効期限が切れたログインも使えない" do
    client = browser
    client.post "/login", params: {email: owner.email, password: SecureRandom.hex(18),
                                   authenticity_token: form_token(client)}
    expect(client.response.status).to eq(401)
    expect(Login.count).to eq(0)
    sign_in(client)
    expect(client.response.headers["Set-Cookie"]).to match(/secure/i).and match(/httponly/i)
    travel_to Time.current + 2.hours
    expect(identity(client)).to eq(401)
  end

  it "関連付けを解除しようとするUPDATEと、本人のログインだけを削除するDELETEを区別する" do
    a, other = browser, browser
    sign_in(a)
    sign_in(other, "visitor")
    #region locate_delete
    sources = [owner.logins, Login.where(account_id: owner.id)].map do |records|
      method = records.method(:delete_all)
      file, line = method.source_location
      [method.owner.name, File.basename(file), line]
    end
    #endregion
    expect(sources.map(&:first)).to eq(["ActiveRecord::Associations::CollectionProxy", "ActiveRecord::Relation"])
    MEMBERS[:logout_sources] = sources
    statements = []
    collect = ->(_, _, _, _, payload) do
      sql = payload[:sql].delete("`")
      statements << sql if sql.match?(/\A(?:UPDATE|DELETE FROM) logins /)
    end
    ActiveSupport::Notifications.subscribed(collect, "sql.active_record") do
      expect { owner.logins.delete_all }.to raise_error(ActiveRecord::NotNullViolation)
      expect(Login.count).to eq(2)
      owner.replace_password!(SecureRandom.hex(18))
    end
    expect(statements.first).to start_with("UPDATE logins")
    expect(statements.last).to start_with("DELETE FROM logins")
    expect(identity(a)).to eq(401)
    expect(identity(other)).to eq(200)
    expect(Login.pluck(:account_id)).to eq([102])
    MEMBERS[:logout_sql] = statements
  end

  it "ログイン済みでもCSRFトークンのない変更は受け付けない" do
    client = browser
    sign_in(client)
    expect {
      client.patch "/reservations/1", params: {reservation: {name: "青木"}}
    }.not_to change { ticket.reload.name }
    expect(client.response.status).to eq(422)
    MEMBERS[:csrf] = client.response.status
  end

  it "本人、ほかの参加者、2人の主催者、未ログインのユーザーで3つの操作を確認する" do
    expected = {"owner"=>[200,404,204], "visitor"=>[404,404,404], "host"=>[404,200,404],
                "other"=>[404,404,404], "guest"=>[401,401,401]}
    MEMBERS[:access] = expected.map do |role, statuses|
      client = browser
      sign_in(client, role) unless role == "guest"
      client.get "/reservations/1"
      detail = client.response.status
      expect(client.response.body).to eq(detail == 200 ? ticket.name : "")
      client.get "/events/7/roster"
      roster = client.response.status
      if roster == 200
        expect(JSON.parse(client.response.body)).to eq([[1, ticket.name], [2, "伊藤"]])
      else
        expect(client.response.body).to eq("")
      end
      before = [ticket.reload.name, BookingChange.count]
      client.patch "/reservations/1", params: {reservation: {name: "青木", account_id: 102},
                                               authenticity_token: form_token(client)}
      after = [ticket.reload.name, BookingChange.count]
      result = [detail, roster, client.response.status]
      expect(result).to eq(statuses)
      expect(after).to eq(role == "owner" ? ["青木",1] : before)
      expect(ticket.account_id).to eq(101)
      {role: role, status: result, writes: after.last - before.last}
    end
  end

  it "別の参加者がURLを直接指定しても氏名やメモを返さない" do
    client = browser
    #region denial
    sign_in(client, "visitor")
    client.get "/reservations/1"
    expect(client.response.status).to eq(404)
    expect(client.response.body).to be_empty
    client.get "/reservations/2"
    expect(client.response.status).to eq(200)
    #endregion
  end

  it "締め切りの直前、ちょうど、直後の保存結果を確認する" do
    client = browser
    sign_in(client)
    MEMBERS[:clock] = [-1, 0, 1].map do |offset|
      travel_to CLOSES_AT + offset
      expected = offset.negative? ? 204 : 409
      before = BookingChange.count
      client.patch "/reservations/1", params: {reservation: {name: "変更#{offset}"},
                                               authenticity_token: form_token(client)}
      expect(client.response.status).to eq(expected)
      expect(BookingChange.count - before).to eq(expected == 204 ? 1 : 0)
      expect(ticket.reload.name).to eq("変更-1")
      {seconds: offset, local: Time.current.strftime("%H:%M:%S"), utc: Time.current.utc.strftime("%H:%M:%S"),
       status: client.response.status, open: event.open_for_changes?, writes: BookingChange.count - before}
    end
    #region exact
    travel_to event.closes_at do
      expect(event.open_for_changes?).to be(false)
    end
    #endregion
  end

  #region table
  [
    ["17:59:59", true],
    ["18:00:00", false],
    ["18:00:01", false]
  ].each do |time, open|
    it "8月20日の#{time}の判定は#{open}になる" do
      now = Time.zone.parse("2027-08-20 #{time}")
      expect(event.open_for_changes?(now)).to be(open)
    end
  end
  #endregion

  it "変更とキャンセルでは予約番号を変えず、再申し込みでは新しい予約番号を発行する" do
    client = browser
    sign_in(client)
    snapshot = -> {
      {active: event.reservations.confirmed.order(:id).ids, capacity: event.capacity,
       rows: event.reservations.order(:id).pluck(:id, :status),
       log: BookingChange.order(:id).pluck(:reservation_id, :action, :actor_id)}
    }
    timeline = [snapshot.call]
    client.patch "/reservations/1", params: {reservation: {name: "青木"}, authenticity_token: form_token(client)}
    expect(client.response.status).to eq(204)
    timeline << snapshot.call
    client.post "/reservations/1/cancel", params: {authenticity_token: form_token(client)}
    expect(client.response.status).to eq(204)
    timeline << snapshot.call
    #region cancelled
    expect(ticket.reload.status).to eq("cancelled")
    expect(event.reservations.confirmed.ids).to eq([2])
    replacement = event.reserve!(owner, "青木")
    expect(replacement.id).not_to eq(ticket.id)
    #endregion
    timeline << snapshot.call
    expect(timeline.last[:active].size).to eq(2)
    expect(timeline.last[:log].map(&:second)).to eq(%w[renamed cancelled booked])
    MEMBERS[:timeline] = timeline
  end

  it "締め切り後、キャンセル済み、満席のときは予約も履歴も増やさない" do
    expect { event.reserve!(owner, "青木") }.to raise_error(Reservation::Conflict)
    ticket.change!(actor: owner, action: "cancelled")
    expect { ticket.change!(actor: owner, action: "cancelled") }.to raise_error(Reservation::Conflict)
    event.reserve!(Account.find(105), "森")
    expect { event.reserve!(owner, "青木") }.to raise_error(Reservation::Conflict)
    travel_to CLOSES_AT
    expect { event.reserve!(owner, "青木") }.to raise_error(Reservation::Closed)
    expect(BookingChange.count).to eq(2)
  end

  it "履歴を保存できない場合は、先に変更した名前もロールバックする" do
    #region rollback
    before = ticket.name
    expect {
      ticket.change!(actor: Account.new, action: "renamed", name: "青木")
    }.to raise_error(ActiveRecord::NotNullViolation)
    expect(ticket.reload.name).to eq(before)
    expect(BookingChange.count).to eq(0)
    #endregion
  end

  it "貸し出しメモを削除しても名簿と変更履歴は変わらない" do
    ticket.change!(actor: owner, action: "renamed", name: "青木")
    client = browser
    sign_in(client, "host")
    snapshot = -> {
      client.get "/events/7/roster"
      expect(client.response.status).to eq(200)
      {note: ticket.reload.note.present?, roster: JSON.parse(client.response.body),
       audit: BookingChange.pluck(:reservation_id, :actor_id, :action)}
    }
    before = snapshot.call
    ticket.update!(note: nil)
    expect(before).to eq(note: true, roster: [[1, "青木"], [2, "伊藤"]], audit: [[1, 101, "renamed"]])
    expect(snapshot.call).to eq(before.merge(note: false))
    expect(ticket.reload.note).to be_nil
  end

  it "名前に引用符があっても、同じ名前の別の人の予約を含めない" do
    ticket.update!(name: "岸 O'Neil")
    Reservation.find(2).update!(name: "岸 O'Neil")
    #region lookup
    params = ActionController::Parameters.new(name: "岸 O'Neil")
    value = params.expect(:name)
    results = owner.reservations.where(name: value)
    expect(results.ids).to eq([1])
    #endregion
    expect(Reservation.where(name: value).order(:id).ids).to eq([1, 2])
    nested = ActionController::Parameters.new(name: ["岸 O'Neil"])
    expect { nested.expect(:name) }.to raise_error(ActionController::ParameterMissing)
  end

  it "ログのフィルターで個人情報を隠し、上限を超えたリクエストに429を返す" do
    #region filter
    filter = ActiveSupport::ParameterFilter.new(MemberApp.config.filter_parameters)
    input = {reservation: {name: ticket.name, note: ticket.note}, event_id: 7}
    masked = filter.filter(input)
    #endregion
    expect(masked).to eq(reservation: {name: "[FILTERED]", note: "[FILTERED]"}, event_id: 7)
    client = browser
    sign_in(client)
    statuses = 3.times.map do
      client.get "/checks"
      client.response.status
    end
    other = browser
    sign_in(other, "visitor")
    other.get "/checks"
    expect(other.response.status).to eq(200)
    travel_to Time.current + 61.seconds
    client.get "/checks"
    statuses << client.response.status
    expect(statuses).to eq([200, 200, 429, 200])
    MEMBERS[:privacy] = {masked: masked, limits: statuses}
  end

  it "名前を変更できない場合は履歴も追加しない" do
    client = browser
    sign_in(client)
    expect {
      client.patch "/reservations/1", params: {reservation: {name: ""}, authenticity_token: form_token(client)}
    }.not_to change { [ticket.reload.name, BookingChange.count] }
    expect(client.response.status).to eq(422)
    stranger = browser
    sign_in(stranger, "visitor")
    stranger.post "/reservations/1/cancel", params: {authenticity_token: form_token(stranger)}
    expect(stranger.response.status).to eq(404)
    expect(ticket.reload.status).to eq("confirmed")
  end

  # 3つの条件を実際に比較する。間違った条件では、失敗メッセージも記録する。
  def compare(value, expected)
    expect(value).to eq(expected)
    {actual: value, expected: expected, failure: nil}
  rescue RSpec::Expectations::ExpectationNotMetError => error
    {actual: value, expected: expected, failure: error.message.strip}
  end

  it "締め切りと名簿の変更を分けてレビューする" do
    ticket.change!(actor: owner, action: "cancelled")
    travel_to CLOSES_AT
    now = Time.current
    plans = %w[inclusive unfiltered fixed].map do |variant|
      open = variant == "inclusive" ? now <= event.closes_at : event.open_for_changes?(now)
      scope = variant == "unfiltered" ? event.reservations : event.reservations.confirmed
      {variant: variant, deadline: compare(open, false), roster: compare(scope.order(:id).ids, [2])}
    end
    expect(plans.map { |p| [p[:deadline][:failure].nil?, p[:roster][:failure].nil?] })
      .to eq([[false, true], [true, false], [true, true]])
    MEMBERS[:review] = plans
  end
end

RSpec.configure do |config|
  config.after(:suite) do
    next unless RSpec.world.all_examples.all? { |e| e.execution_result.status == :passed }
    next unless %i[devices logout_sources logout_sql csrf access clock timeline privacy review].all? { |key| MEMBERS.key?(key) }
    File.write(File.join(__dir__, "member_records.json"), JSON.pretty_generate(MEMBERS) + "\n")
  end
end
