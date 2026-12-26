# frozen_string_literal: true

# 仮想マシンの中でRailsを動かすために必要なファイルを、1行に1つ出力する。Rubyと、Gemfileに書いたgemだけを選ぶ。
require "bundler/setup"
root = RbConfig::CONFIG["prefix"]
gems = Bundler.load.specs.reject { |s| s.full_gem_path.include?("/lib/ruby/3.4.0") }
files = %w[bin/ruby bin/bundle bin/puma lib/ruby/3.4.0].map { |f| "#{root}/#{f}" } + Dir["#{root}/lib/libruby*"]
files += gems.flat_map { |s| [s.full_gem_path, s.loaded_from, s.extension_dir] }
files += Dir["#{Bundler.bundle_path}/bin/*"]
puts files.uniq.select { |f| File.exist?(f) }.map { |f| f.delete_prefix("/") }
