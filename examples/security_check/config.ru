require_relative "boot"
Rails.application.assets.processor.process
map("/_test/ready") { run ->(_) { [200, {}, ["ok"]] } }
run Rails.application
