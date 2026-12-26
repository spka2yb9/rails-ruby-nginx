# frozen_string_literal: true

# db02 を db01 のレプリカにして、2台を使うRailsアプリを用意する。
ENV["RAILS_ENV"] = "production"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_dispatch/testing/integration"
require "active_support/all"
require "json"
require "open3"
require "securerandom"
require "tmpdir"

SELECTOR = ARGV.first == "selector"
# レプリケーションのユーザーに使えるパスワードは32文字まで
REPL = ENV.fetch("LAB_PASSWORD")[0, 32]
def mysql(server, sql)
  out, error, status = Open3.capture3("docker", "exec", "-i", "-e", "MYSQL_PWD", ENV.fetch(server), "mysql", "-uroot",
                                      "--default-character-set=utf8mb4", stdin_data: sql)
  status.success? ? out.force_encoding("UTF-8") : abort("#{server}　#{sql}\n#{error}")
end
def row(server, sql)
  head, values = mysql(server, sql).lines(chomp: true).map { |line| line.split("\t", -1) }
  head.zip(values).to_h
end
def catch_up
  now = row("DB01", "SHOW BINARY LOG STATUS")
  waited = mysql("DB02", "SELECT SOURCE_POS_WAIT('#{now["File"]}', #{now["Position"]}, 60)").lines.last.strip
  abort "db02に反映されませんでした\n#{mysql("DB02", "SHOW REPLICA STATUS\\G")}" if %w[NULL -1].include?(waited)
end
def start_replica = mysql("DB02", "START REPLICA USER = 'repl' PASSWORD = '#{REPL}'")
def connect_replica
  mysql("DB01", <<~SQL)
    CREATE DATABASE events_production;
    CREATE USER repl@'%' IDENTIFIED BY '#{REPL}';
    GRANT REPLICATION SLAVE ON *.* TO repl@'%';
    RESET BINARY LOGS AND GTIDS;
  SQL
  source = row("DB01", "SHOW BINARY LOG STATUS")
  mysql("DB02", <<~SQL)
    CREATE DATABASE events_production;
    CHANGE REPLICATION SOURCE TO SOURCE_HOST = 'db01', SOURCE_SSL = 1,
      SOURCE_LOG_FILE = '#{source["File"]}', SOURCE_LOG_POS = #{source["Position"]};
  SQL
  start_replica
end

class ReplicaApp < Rails::Application
  config.root = Dir.mktmpdir("replica-").tap { |dir| at_exit { FileUtils.remove_entry(dir) } }
  config.load_defaults 8.1
  config.secret_key_base = SecureRandom.hex(64)
  config.time_zone = "Tokyo"
  config.hosts.clear
  config.eager_load = false
  config.consider_all_requests_local = false
  config.action_controller.default_protect_from_forgery = false
  config.logger = Logger.new(IO::NULL)
  shared = {"adapter" => "mysql2", "host" => "127.0.0.1", "username" => "root", "password" => ENV["LAB_PASSWORD"], "database" => "events_production"}
  databases = {"primary" => shared.merge("port" => ENV["LAB_PORT"].to_i), "primary_replica" => shared.merge("port" => ENV["DB02_PORT"].to_i, "replica" => true)}
  config.define_singleton_method(:database_configuration) { {Rails.env => databases} }
  if SELECTOR
    #region selector
    config.active_record.database_selector = { delay: 2.seconds }
    config.active_record.database_resolver =
      ActiveRecord::Middleware::DatabaseSelector::Resolver
    config.active_record.database_resolver_context =
      ActiveRecord::Middleware::DatabaseSelector::Resolver::Session
    #endregion
  end
end
