# frozen_string_literal: true

# docker history の出力を読み、ベースイメージ、aptで入れたもの、gem、アプリに分けて、大きさをMB単位で合計する。
require "json"
totals = Hash.new(0)
$stdin.each_line do |line|
  size, command = line.split(" ", 2)
  kind = case command
         when /bundle install|\/gems/ then "gem"
         when /default-libmysqlclient-dev|libmariadb3/ then "apt"
         when /COPY (\. \.|\/app)|useradd|WORKDIR|--chown/ then "app"
         else "base"
         end
  totals[kind] += size.to_i
end
puts JSON.generate(totals.transform_values { |bytes| (bytes / 1_000_000.0).round(-1) })
