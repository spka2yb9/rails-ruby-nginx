require "rspec"
require "tmpdir"
require "json"
require "open3"
require "fileutils"
require "rails"
require "zeitwerk"

# 環境ごとに小さなRailsアプリをコピーし、必ず別のプロセスで起動する。
def observe(dir, env, change = nil)
  command = [RbConfig.ruby, File.join(__dir__, "observe.rb")]
  command << "edit" if change
  output, status = Open3.capture2({"RAILS_ENV" => env}, *command, chdir: dir, stdin_data: JSON.generate(change))
  raise "アプリの実行に失敗しました" unless status.success?
  JSON.parse(output, symbolize_names: true)
end

def check_names(dir, bad)
  output, status = Open3.capture2e({"RAILS_ENV" => "development"}, RbConfig.ruby,
    "bin/rails", "zeitwerk:check", chdir: dir)
  result = output.lines.find { |line| line.include?(bad ? "expected file" : "All is good!") }
  raise output unless result && status.success? == !bad
  result.strip.gsub(dir + "/", "")
end

data = {rails: Rails.version, ruby: RUBY_VERSION, zeitwerk: Zeitwerk::VERSION, cases: []}
model = "app/models/roster_title.rb"
changes = {
  model: {file: model, from: '"名簿"', to: '"当日名簿"'},
  setting: {file: "config/initializers/roster.rb", from: '"受付"', to: '"本部"'},
  mismatch: {file: model, from: "class RosterTitle", to: "class RosterTitles"}
}

RSpec.describe "アプリを起動し、同じURLをもう一度開く" do
  changes.each do |key, change|
    it "#{key} の変更を開発環境と本番環境で比べる" do
      record = {change: key, **change}
      %w[development production].each do |env|
        dev = env == "development"
        Dir.mktmpdir("title-") do |dir|
          FileUtils.cp_r(File.join(__dir__, "lab", "."), dir)
          # 更新日時を秒単位でしか区別できない環境でも変更を検知できるように、変更前の更新日時を1分前にする。
          old = Time.now - 60
          File.utime(old, old, *Dir[File.join(dir, "**/*.rb")])
          run = observe(dir, env, change)
          restarted = observe(dir, env)
          record[env] = run.merge(reboot: restarted[:boot], last: restarted[:first])
          expect(run[:boot][:eager]).to eq(!dev)
          expect(run[:boot][:reload]).to eq(dev)
          expect(run[:boot][:state]).to eq(dev ? "waiting" : "loaded")
          expect(run[:boot][:log]).to include("application", "initialize", env, "initializer", "prepare", "ready")
          expect(run[:first]).to include(status: 200, body: "受付 / 名簿")
          if dev && key == :mismatch
            expect(run[:next][:error]).to eq("Zeitwerk::NameError")
            expect(restarted[:first][:error]).to eq("Zeitwerk::NameError")
          else
            expected = dev && key == :model ? "受付 / 当日名簿" : "受付 / 名簿"
            expect(run[:next]).to include(status: 200, body: expected, same: !(dev && key == :model))
          end
          if key == :mismatch
            unless dev
              expect(restarted[:boot][:error]).to eq("Zeitwerk::NameError")
              expect(restarted).not_to have_key(:first)
            end
          else
            expect(restarted[:first]).to include(status: 200, body: key == :model ? "受付 / 当日名簿" : "本部 / 名簿")
          end
          record[:check] = check_names(dir, key == :mismatch) if dev
          if !dev && key == :mismatch
            FileUtils.cp(File.join(__dir__, "lab", model), File.join(dir, model))
            check = check_names(dir, false)
            fixed = observe(dir, env)
            expect(fixed[:boot][:log]).to include("model", "ready")
            expect(fixed[:first]).to include(status: 200, body: "受付 / 名簿")
            record[:repair] = {check:, **fixed}
          end
        end
      end
      data[:cases] << record
    end
  end

  after(:context) do
    next unless data[:cases].size == changes.size
    data[:cases].sort_by! { |c| changes.keys.index(c[:change]) }
    File.write(File.join(__dir__, "loading.json"), JSON.pretty_generate(data)+"\n")
  end
end
