# frozen_string_literal: true

require_relative "../intake/trial"

# 持ち物のお知らせの編集画面を2つの書き方で作り、「表示の終了日」を足す変更を加える。
ActiveRecord::Schema.define do
  create_table :announcements do |t|
    t.references :event, null: false, foreign_key: true, index: {unique: true}
    t.string :body, null: false
  end
end
module Host; end
class Host::BaseController < ActionController::Base
  before_action { @event = Event.find(params[:event_id]) }
end

module Notes
  ROOT = File.join(__dir__, "notes")
  WAYS = %w[plain layered].freeze
  KEPT = "エラーのときも、入力した文を編集画面に残す"

  module_function

  def patch(way) = File.join(ROOT, "changes/#{way}.diff")

  # この画面のために作ったファイルと、その行数。
  def files(way)
    base = File.join(ROOT, way)
    Dir[File.join(base, "**/*.{rb,erb}")].sort.map { |file| {file: file.delete_prefix("#{base}/"), lines: File.readlines(file).size} }
  end

  def test(way, patches)
    db = ActiveRecord::Base.lease_connection
    Tables.reset
    examples = Trial.run(base: File.join(ROOT, way), spec: File.join(ROOT, "spec.rb"), patches:, tags: (["~ends_on"] if patches.empty?).to_a,
                         lib: "app/**/*.rb") do |dir|
      Object.const_set(:PLAIN, way == "plain")
      Dir[File.join(dir, "db/migrate/*.rb")].each do |file|
        load file
        File.basename(file, ".rb").sub(/\A\d+_/, "").camelize.constantize.new.exec_migration(ActiveRecord::Base.lease_connection, :up)
      end
      Event.has_one :announcement if PLAIN
      [PLAIN ? Announcement : AnnouncementRecord].each(&:reset_column_information)
      boot(dir)
    end
    db.remove_column(:announcements, :ends_on, if_exists: true)
    examples.map { |e| e.slice(:name, :passed) }
  end

  def boot(dir)
    ActionController::Base.allow_forgery_protection = false
    ActionController::Base.prepend_view_path(File.join(dir, "app/views"))
    # 募集ページ。お知らせの部分だけを表示する。
    Object.const_set(:EventsController, Class.new(ActionController::Base) do
      def show
        @event = Event.find(params[:id])
        @announcement = AnnouncementRepository.new.find(@event.id) unless PLAIN
      end
    end)
    MemberApp.routes.draw do
      resources :events, only: :show
      namespace :host do
        resources(:events, only: []) { resource :announcement, only: [:edit, :update] }
      end
    end
  end

  def run
    WAYS.to_h do |way|
      before, after = test(way, []), test(way, [patch(way)])
      bad = [before, after].map { |list| list.reject { |e| e[:passed] }.pluck(:name) }.uniq
      raise "#{way} #{bad}" unless bad == [way == "plain" ? [] : [KEPT]]

      [way, {files: files(way), change: Trial.numstat(patch(way)), examples: after}]
    end
  end
end
