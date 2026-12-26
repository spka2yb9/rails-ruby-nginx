# frozen_string_literal: true

# 準備で作るレコードの数を変えて、同じ4件のテストを実行する。
require "fileutils"
require "json"
require "open3"
require "tmpdir"

HERE = __dir__
data = {rspec: Gem.loaded_specs["rspec-core"].version.to_s, test_prof: Gem.loaded_specs["test-prof"].version.to_s}
Dir.mktmpdir("slow-specs-") do |dir|
  FileUtils.cp_r("#{HERE}/../test_runs/project/.", dir)
  FileUtils.rm(Dir["#{dir}/spec/models/*"])
  FileUtils.cp("#{HERE}/roster.rb", "#{dir}/app/models/")
  %w[before after].each do |way|
    FileUtils.cp("#{HERE}/#{way}_spec.rb", "#{dir}/spec/models/roster_spec.rb")
    run = lambda do |env, *args|
      env = {"COUNT_TO" => "#{dir}/count", **env}
      out, err, status = Open3.capture3(env, "bundle", "exec", "rspec", "-r", "#{HERE}/count.rb", "--order", "defined", *args, chdir: dir)
      raise out + err unless status.success?
      out
    end
    run.call({}) # 1回目はファイルの読み込みが遅いので、記録しない。
    out = run.call({}, "--profile", "3")
    factories = run.call({"FPROF" => "1"}, "-r", "test-prof")
    data[way] = {inserts: File.read("#{dir}/count").to_i, seconds: out[/Finished in ([\d.]+) seconds/, 1].to_f,
                 profile: out[/^Top 3.*?(?=^Finished)/m].strip, factories: factories[/ Factories usage.*?(?=^Finished|\z)/m].strip}
  end
end
File.write("#{HERE}/records.json", JSON.pretty_generate(data) + "\n")
puts data.to_yaml if data.respond_to?(:to_yaml)
puts data["before"][:profile], data["before"][:factories], data["after"][:profile], data["after"][:factories]
