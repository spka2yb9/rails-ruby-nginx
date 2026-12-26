# frozen_string_literal: true

# 写真を vips コマンドとActive Storageで縮小し、大きさと撮影場所を調べる。Dockerfile のイメージの中で実行する。/w は受け渡し用のディレクトリ。
ENV["DATABASE_URL"] = "sqlite3::memory:"
require "logger"
require "rails"
require "active_record/railtie"
require "active_job/railtie"
require "action_controller/railtie"
require "active_storage/engine"
require "ruby-vips"

class PhotoApp < Rails::Application
  config.root = "/tmp"
  config.load_defaults 8.1
  config.eager_load = false
  config.secret_key_base = "0" * 64
  config.logger = Logger.new(IO::NULL)
  config.active_job.queue_adapter = :test
  config.active_storage.service_configurations = { disk: { service: "Disk", root: "/tmp/storage" } }
  config.active_storage.service = :disk
end
PhotoApp.initialize!
Rails.application.routes.default_url_options = { host: "events.example.com", protocol: "https" }
ActiveRecord::Migration.verbose = false
ActiveRecord::MigrationContext.new([ActiveStorage::Engine.root.join("db/migrate").to_s]).migrate
ActiveRecord::Schema.define { create_table(:events) { |t| t.string :title } }
require_relative "event"
class ApplicationController < ActionController::Base; end

# スマートフォンの写真と同じように、撮影した場所の緯度を書き込む。
drawn = Vips::Image.new_from_file("/w/drawn.jpg")
drawn = drawn.mutate { |image| image.set_type!(GObject::GSTR_TYPE, "exif-ifd3-GPSLatitude", "35/1 42/1 0/1") }
drawn.write_to_file("/w/sky.jpg", Q: 90)
system("sh", File.join(__dir__, "shrink.sh"), chdir: "/w", exception: true)

def facts(path)
  image = Vips::Image.new_from_file(path)
  { width: image.width, height: image.height, bytes: File.size(path), latitude: image.get_fields.grep(/GPSLatitude$/).map { |f| image.get(f)[/\(([^)]*), Rational/, 1] }.first }
end

event = Event.create!(title: "夜の天体観測会")
event.photo.attach(io: File.open("/w/sky.jpg"), filename: "sky.jpg", content_type: "image/jpeg")
jobs = ActiveJob::Base.queue_adapter.enqueued_jobs.map { |job| job[:job].name }
started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
variant = event.photo.variant(:page).processed
seconds = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started
File.binwrite("/tmp/variant.webp", variant.image.blob.download)
html = ApplicationController.render(inline: File.read(File.join(__dir__, "photo.erb")), assigns: { event: })
puts JSON.generate(original: facts("/w/sky.jpg"), page: facts("/w/sky.webp"),
                   variant: { **facts("/tmp/variant.webp"), seconds: seconds.round(2), jobs: }, html: html.strip.gsub(%r{(redirect|proxy)/[^"]+/}, '\1/…/'), vips: Vips.version_string[/[\d.]+/])
