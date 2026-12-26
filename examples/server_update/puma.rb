# frozen_string_literal: true

bind "tcp://127.0.0.1:9292"
workers 2
threads 5, 5
preload_app!
