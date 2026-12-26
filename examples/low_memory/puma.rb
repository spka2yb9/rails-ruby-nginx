# frozen_string_literal: true

bind "tcp://127.0.0.1:9292"
workers Integer(ENV.fetch("WORKERS"))
threads 5, 5
preload_app!
