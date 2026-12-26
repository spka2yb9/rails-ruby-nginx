# frozen_string_literal: true

# HTMLをPDFにして、かかった時間、ChromeとRubyのメモリ、取り出した文字を記録する。フォントの設定は FONTCONFIG_FILE で変える。
# 使い方　ruby render.rb <HTML> <PDFの保存先>
require "json"
require "ferrum_pdf"
require "pdf/reader"
require_relative "config/ferrum_pdf"

html = File.read(ARGV[0])
pdf = nil
times = Array.new(4) do
  from = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  pdf = FerrumPdf.render_pdf(html:, pdf_options: {format: :A4})
  (Process.clock_gettime(Process::CLOCK_MONOTONIC) - from).round(2)
end
File.binwrite(ARGV[1], pdf)
# 共有しているページを使っているプロセスの数で割った、メモリの使用量（PSS）の合計
# 調べている間に終わったプロセスは数えない
read = ->(path) { File.read(path) rescue "" }
family = ->(pid) { [pid, *Dir.glob("/proc/#{pid}/task/*/children").flat_map { read.(it).split }.flat_map(&family)] }
pss = ->(pid) { read.("/proc/#{pid}/smaps_rollup")[/^Pss: +(\d+)/, 1].to_i / 1024 }
chrome = FerrumPdf.with_browser { family.(it.process.pid.to_s) }.map(&pss).select(&:positive?)
reader = PDF::Reader.new(ARGV[1])
letter = FerrumPdf.render_pdf(html:).then { PDF::Reader.new(StringIO.new(it)).pages.first.attributes[:MediaBox] }
text = reader.pages.map(&:text).join("\n").squeeze("\n")
puts JSON.generate(times:, bytes: pdf.bytesize, processes: chrome.size, chrome_mb: chrome.sum, ruby_mb: pss.(Process.pid),
                   box: reader.pages.first.attributes[:MediaBox], default_box: letter, pages: reader.page_count,
                   fonts: reader.pages.first.fonts.values.map { "#{it[:Subtype]} #{it[:BaseFont]}".strip }.tally, total: text[/合計 .+円/], text:)
FerrumPdf.browser = nil
