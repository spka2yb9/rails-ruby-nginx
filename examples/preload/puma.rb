# frozen_string_literal: true

bind "tcp://127.0.0.1:9292"
workers Integer(ENV.fetch("WORKERS", 2))
threads Integer(ENV.fetch("THREADS", 1)), Integer(ENV.fetch("THREADS", 1))
preload_app! ENV["PRELOAD"] == "1"
before_worker_boot { |index| File.write("workers.tsv", "#{Process.pid}\t#{index}\n", mode: "a") }

if ENV["START"] == "worker"
  #region hook
  before_worker_boot do
    Stock.connect
    Vacancy.start
  end
  #endregion
end
