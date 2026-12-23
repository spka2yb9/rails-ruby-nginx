# frozen_string_literal: true

# 第3〜5章。章ごとにルーティングを分け、同じパスに対するレスポンスを比較する。
class NoticesController < ActionController::Base
  #region text
  def show
    render plain: "夜の天体観測会"
  end
  #endregion

  def page
    @title = "夜の天体観測会"
    @schedule = "8月21日 19:00〜21:00"
    render inline: "<h1><%= @title %></h1><p><%= @schedule %></p>"
  end

  def escaped
    @title = "月と星 <入門> & 観望会"
    render inline: "<h1><%= @title %></h1>"
  end
end

def notice_routes(action)
  routes = ActionDispatch::Routing::RouteSet.new
  routes.draw { get "/events/7", to: "notices##{action}" }
  routes
end

# 第7章以降。URLのイベントIDでイベントを検索する。
class EventsController < ActionController::Base
  #region find
  def show
    @event = Event.find(params[:id])
    render inline: "<h1><%= @event.title %></h1><p><%= @event.schedule %></p>"
  rescue ActiveRecord::RecordNotFound
    render plain: "イベントが見つかりません", status: 404
  end
  #endregion
end

# 第10〜11章の予約フォームと名簿。第9章の簡易版とは別のコントローラーにし、同じURLで実行する。
module Desk
  class ReservationsController < ActionController::Base
    prepend_view_path File.join(__dir__, "views")
    #region retry
    def create
      @event = Event.find(params[:event_id])
      input = params.expect(reservation: [:name, :note])
      @reservation = @event.reservations.build(input)
      if @reservation.save
        redirect_to "/reservations/#{@reservation.id}", status: :see_other
      else
        render :new, status: 422
      end
    end
    #endregion

    #region roster
    def index
      event = Event.find(params[:event_id])
      @reservations = event.reservations.order(:id)
    end
    #endregion
  end
end

DESK = ActionDispatch::Routing::RouteSet.new
DESK.draw do
  get "/events/:id", to: "events#show"
  post "/events/:event_id/reservations", to: "desk/reservations#create"
  get "/events/:event_id/reservations", to: "desk/reservations#index"
  get "/reservations/:id", to: "reservations#show"
end

RSpec.describe "募集ページと主催者による予約の登録", order: :defined do
  let(:http) { ActionDispatch::Integration::Session.new(DESK) }

  def request_record(app, path)
    session = ActionDispatch::Integration::Session.new(app)
    session.get path
    { path: path, status: session.response.status, body: session.response.body }
  end

  it "一致するルートがあれば200、なければ404を返す" do
    routes = notice_routes(:show)
    found = request_record(routes, "/events/7")
    missing = request_record(routes, "/event/7")
    expect(found).to include(status: 200, body: "夜の天体観測会")
    expect(missing[:status]).to eq(404)
    DATASET[:routes] = [found, missing]
  end

  it "ERBでタイトルの記号をエスケープして出力する" do
    escaped = request_record(notice_routes(:escaped), "/events/7")
    expect(escaped[:body]).to include("&lt;入門&gt; &amp; 観望会")
    DATASET[:escape] = escaped
  end

  def display_check(action, path)
    http = ActionDispatch::Integration::Session.new(notice_routes(action))
    http.get path
    result = {path: path, status: http.response.status, body: http.response.body}
    begin
      #region display
      expect(http.response.status).to eq(200)
      expect(http.response.body).to include("夜の天体観測会")
      expect(http.response.body).to include("8月21日 19:00〜21:00")
      #endregion
      result.merge(failure: nil)
    rescue RSpec::Expectations::ExpectationNotMetError => error
      result.merge(failure: error.message.strip)
    end
  end

  it "RSpecの失敗メッセージで、ステータスコードの違いと日時の不足を区別できる" do
    trials = [display_check(:show, "/events/7"), display_check(:show, "/event/7"), display_check(:page, "/events/7")]
    expect(trials[0][:failure]).to include("8月21日")
    expect(trials[1][:failure]).to include("404")
    expect(trials[2][:failure]).to be_nil
    DATASET[:specs] = trials
  end

  it "イベントをIDで検索し、レコードがない場合だけ404を返す" do
    DATASET[:events] = Event.order(:id).map { |e| e.attributes.slice("id", "title", "schedule", "capacity") }
    DATASET[:lookup] = [7, 8, 99].map do |id|
      sql = []
      result = record_sql(sql) { request_record(DESK, "/events/#{id}") }
      expect(result[:status]).to eq(id == 99 ? 404 : 200)
      expect(sql.first[:sql]).to include("events.id = #{id}")
      result.merge(id: id, sql: sql.first[:sql])
    end
  end

  it "名前が空欄ならメモを残して再表示し、名前を入力して送信すると1件保存する" do
    Reservation.delete_all
    path = "/events/7/reservations"
    input = {name: "", note: "双眼鏡を借りたい", event_id: 8}
    #region correction
    expect {
      http.post path, params: {reservation: input}
    }.not_to change(Reservation, :count)
    expect(http.response.status).to eq(422)
    expect(http.response.body).to include("双眼鏡を借りたい")
    #endregion
    expect(http.response.body).to include('for="guest"', 'id="guest"', 'aria-describedby="name-error"')
    expect(http.response.body).not_to include('data-remote')
    first = {status: http.response.status, body: http.response.body, count: Reservation.count}
    expect {
      http.post path, params: {reservation: input.merge(name: "青木 葵")}
    }.to change(Reservation, :count).by(1)
    expect(http.response.status).to eq(303)
    expect(Reservation.last.event_id).to eq(7)
    DATASET[:correction] = [first, {status: http.response.status, count: Reservation.count, event_id: Reservation.last.event_id}]
  end

  it "主催者の名簿に別のイベントの予約を含めない" do
    Reservation.create!(event_id: 8, name: "森")
    Reservation.create!(event_id: 7, name: "伊藤")
    sql = []
    record_sql(sql) { http.get "/events/7/reservations" }
    expect(http.response.status).to eq(200)
    expect(http.response.body).to include("青木 葵", "伊藤")
    expect(http.response.body).not_to include("森")
    expect(http.response.body.index("青木 葵")).to be < http.response.body.index("伊藤")
    DATASET[:roster] = {rows: rows, body: http.response.body, sql: sql.map { |query| query[:sql] }}
  end
end
