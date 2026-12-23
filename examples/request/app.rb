require "rails"
require "logger"
require "stringio"
require "fileutils"

# 第12〜17章のアプリに、この章で調べる設定だけを追加して起動する。
RAILS_LOG = StringIO.new
ActiveSupport.on_load(:before_initialize) do |app|
  app.config.hosts = ["events.test"]
  app.config.log_tags = [:request_id]
  app.config.consider_all_requests_local = false
  app.config.action_dispatch.show_exceptions = :all
  # Railsの初期化では、この処理より前に標準のロガーが設定されている。
  Rails.logger = ActiveSupport::TaggedLogging.new(
    Logger.new(RAILS_LOG, level: :info, formatter: ->(_, _, _, message) { "#{message}\n" })
  )
  public_dir = app.root.join("public")
  FileUtils.mkdir_p(public_dir)
  public_dir.join("guide.txt").write("受付は18時30分からです。\n")
  public_dir.join("404.html").write("<title>ページが見つかりません</title>\n")
  public_dir.join("500.html").write("<title>処理を完了できませんでした</title>\n")
end

require_relative "../member_setup"
require_relative "../investigation/roster" # 第25章の修正前と修正後のクラス
require_relative "roster_controller"

# /events/past でどのアクションが呼び出されるかを調べるための、小さなコントローラー。
class EventsController < ActionController::Base
  def show = render(plain: params[:id])
  def past = render(plain: "過去のイベント")
end

MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  patch "/reservations/:id", to: "reservations#update"
  get "/events/:event_id/roster", to: "roster#show"
end

# このディレクトリのファイルのパスを、ふだんのRailsアプリでのパスに置き換えてログに出力する。
Rails.backtrace_cleaner.add_filter do |line|
  line.sub(%r{\A.*/request/(?=roster_controller\.rb)}, "app/controllers/")
      .sub(%r{\A.*/investigation/(?=roster\.rb)}, "app/models/")
end
