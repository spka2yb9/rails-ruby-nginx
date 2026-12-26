# frozen_string_literal: true

# Sidekiqが読み込むファイル。LAB_WAY で作成の方法を、LAB_STOP で止める位置（シグナルと、書き終えた件数）を指定する。
require "rails"
require "sidekiq/rails"
require_relative "app/config/environment"
load File.join(__dir__, "ways/scratch.rb") if ENV["LAB_WAY"] == "scratch"

# 読み込んだ予約の件数を、そのたびにファイルへ書き足す。強制終了しても残る。
ActiveSupport::Notifications.subscribe("instantiation.active_record") do |*, payload|
  File.write(ENV.fetch("READ_LOG"), "#{payload[:record_count]}\n", mode: "a") if payload[:class_name] == "Reservation"
end

signal, at = ENV["LAB_STOP"].to_s.split("@")
# TERMの後は、Sidekiqが待つ時間の上限に達するまで、ジョブを終わらせない。
halt = -> { Process.kill(signal, Process.pid); sleep 10 }
if at == "upload"
  # 4つ目の部分をアップロードした直後、記録する前に止める。
  uploads = 0
  ActiveSupport::Notifications.subscribe("service_upload.active_storage") { halt.call if (uploads += 1) == 4 }
elsif signal
  BookingExport.after_update_commit { halt.call if written == at.to_i && saved_change_to_written? }
end
