# frozen_string_literal: true

# projectのテストを、実行する範囲、時刻、同時に動く別の実行、コードを変えながら実行し、出力を記録する。
# 起動時間を短くするため、gemだけを読み込んだプロセスをforkし、その中でRSpecを実行する。
require "fileutils"
require "json"
require "open3"
require "tmpdir"
%w[rails active_record/railtie active_support/all action_controller/railtie action_dispatch/testing/integration
   mysql2 bcrypt rspec/core rspec/expectations rspec/mocks factory_bot].each { |lib| require lib }
ActiveRecord::Base

HERE = __dir__
SEED = 3 # 4件の失敗がすべて起きる順番になるシード。
SPECS = {"deadline" => "event_spec.rb", "roster" => "roster_registration_spec.rb",
         "notice" => "booking_notice_spec.rb", "intake" => "booking_intake_spec.rb"}.freeze
CLOCKS = {"morning" => "2027-08-20 09:00:00 +09:00", "night" => "2027-08-20 20:30:00 +09:00"}.freeze

def project(patch = nil)
  dir = Dir.mktmpdir("flaky-")
  FileUtils.cp_r("#{HERE}/project/.", dir)
  FileUtils.cp("#{HERE}/../intake/gathered/booking_intake.rb", "#{dir}/app/models/")
  if patch
    out, status = Open3.capture2e("git", "apply", "#{HERE}/#{patch}", chdir: dir)
    raise out unless status.success?
  end
  dir
end

# 前の実行で追加された行と、連番の値を残さない。
def clear_tables
  client = Mysql2::Client.new(host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "recorder",
                              password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording")
  client.query("SET FOREIGN_KEY_CHECKS = 0")
  client.query("SHOW TABLES", as: :array).each { |t,| client.query("TRUNCATE TABLE #{t}") }
  client.close
end

def start(dir, args, env = {})
  out = "#{dir}/output-#{rand(1 << 30)}"
  pid = fork do
    ENV.update({"CLOCK" => CLOCKS["morning"], **env})
    Dir.chdir(dir)
    $stdout.reopen(out, "w")
    $stderr.reopen("#{out}.err", "w")
    $PROGRAM_NAME = "rspec" # rspecコマンドと同じように、ファイルの指定がなければspecを探す。
    helpers = ["#{HERE}/clock.rb", *("#{HERE}/overlap.rb" if ENV["OVERLAP"])]
    RSpec.configure { |config| config.backtrace_exclusion_patterns << %r{test_runs/} }
    exit! RSpec::Core::Runner.run([*helpers.flat_map { |h| ["-r", h] }, *args])
  end
  [pid, out]
end

# 所要時間と、続けて出力される空行を取り除く。
def finish((pid, out))
  Process.wait(pid)
  text = File.read(out).gsub(/^Finished in .*\n/, "").strip.gsub(/\n{3,}/, "\n\n")
  raise "#{text}\n#{File.read("#{out}.err")}" unless text.match?(/\d+ examples?, \d+ failures?$/)
  text
end

def failed_in(text) = SPECS.select { |_, file| text.match?(/^rspec .*#{file}/) }.keys

# 同時に動く別の実行は、最初の実行が待っている間にすべて終わる。
def overlapped(dir, args, env, point, other_env = {})
  Dir.mktmpdir("overlap-") do |signal|
    first = start(dir, args, {**env, "OVERLAP" => signal, "OVERLAP_POINT" => point})
    until File.exist?("#{signal}/waiting")
      raise File.read("#{first[1]}.err") + File.read(first[1]) if Process.wait(first[0], Process::WNOHANG)
      sleep 0.02
    end
    other = finish(start(dir, ["spec/models/event_spec.rb"], other_env))
    File.write("#{signal}/go", "")
    [finish(first), other]
  end
end

dir = project
data = {seed: SEED, seeds: [], runs: [], fixed: nil, bisect: nil}
(1..8).each do |seed|
  clear_tables
  data[:seeds] << {seed:, failed: failed_in(finish(start(dir, ["--seed", seed.to_s])))}
end

%w[all alone].each do |scope|
  CLOCKS.each do |clock, time|
    [false, true].each do |other|
      targets = scope == "all" ? {nil => ["--seed", SEED.to_s]} : SPECS.transform_values { |f| ["spec/models/#{f}"] }
      targets.each do |target, args|
        clear_tables
        env = {"CLOCK" => time}
        point = scope == "all" || target == "intake" ? "call" : "context"
        text, rest = other ? overlapped(dir, args, env, point) : finish(start(dir, args, env))
        data[:runs] << {scope:, clock:, other:, target:, command: ["bundle exec rspec", *args].join(" "),
                        failed: failed_in(text), output: text.gsub(/^Randomized with seed \d+\n?/) { scope == "all" ? $& : "" }.strip,
                        rest: rest&.gsub(/^Randomized with seed \d+\n?/, "")&.strip}
      end
    end
  end
end

fixed = project("fixed.diff")
clear_tables
text, rest = overlapped(fixed, ["--seed", SEED.to_s], {"CLOCK" => CLOCKS["night"]}, "call", {"TEST_ENV_NUMBER" => "2"})
data[:fixed] = {output: text, rest: rest.gsub(/^Randomized with seed \d+\n?/, "").strip}
raise text if failed_in(text).any?

# 失敗の再現に必要なテストを探す。ここだけは通常のrspecコマンドで実行する。
out, = Open3.capture2({"CLOCK" => CLOCKS["morning"]}, "bundle", "exec", "rspec", "-r", "#{HERE}/clock.rb", "--seed", SEED.to_s, "--bisect", chdir: dir)
data[:bisect] = out.gsub(/ ?\([\d.]+ (milli)?seconds?\)/, "").gsub(/ in [\d.]+ (milli)?seconds?\./, ".").gsub(" -r #{HERE}/clock.rb", "").gsub("-r #{HERE}/clock.rb ", "")
[dir, fixed].each { |d| FileUtils.remove_entry(d) }
File.write("#{HERE}/records.json", JSON.pretty_generate(data) + "\n")
puts "テストの実行#{data[:runs].size + data[:seeds].size + 1}回を記録しました"
