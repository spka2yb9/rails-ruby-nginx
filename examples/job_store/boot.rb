# frozen_string_literal: true

# Solid Queueを読み込み、第54〜58章と同じ予約アプリを起動する。ジョブは予約と同じデータベースに保存する。
require "rails"
require "active_record/railtie"
require "active_job/railtie"
require "solid_queue"
require_relative "../notices/boot"
require_relative "../confirmation_job/job"
ActiveJob::Base.queue_adapter = :solid_queue
