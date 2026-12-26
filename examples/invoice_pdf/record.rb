# frozen_string_literal: true

# 請求書のHTMLを書き出し、PDFを作るジョブの動作と、アップロードに失敗したときの違いを記録する。
require_relative "setup"
require "active_support/testing/time_helpers"
include ActiveSupport::Testing::TimeHelpers

work = ENV.fetch("WORK")
issued = travel_to(Time.zone.parse("2027-05-31 10:00")) { sample_invoice }
invoice = Invoice.find(issued.id)
note = ->(text) { invoice.customer.update!(invoice_note: text); Invoice.find(invoice.id) }
html = -> { ApplicationController.render("invoices/pdf", layout: false, assigns: {invoice: Invoice.find(invoice.id)}) }
note.("注文番号 K-1024\n総務部 経理課")
File.write("#{work}/invoice.html", html.())

# ジョブを2回続けて実行した場合と、2つ同時に実行した場合
counts = -> { {rows: InvoiceFile.count, blobs: ActiveStorage::Blob.count, files: Dir.glob("#{STORAGE}/**/*").count { File.file?(it) }} }
perform = -> { InvoicePdfJob.perform_now(invoice.id) }
clear = -> { InvoiceFile.find_each { |file| file.pdf.purge; file.destroy! }; ActiveStorage::Blob.unattached.find_each(&:purge) }
first = {seconds: seconds(&perform), **counts.()}
saved = InvoiceFile.find_by!(invoice:).pdf.download
again = {seconds: seconds(&perform), **counts.(), same: InvoiceFile.find_by!(invoice:).pdf.download == saved}
clear.()
barrier = Concurrent::CyclicBarrier.new(2)
together = Module.new { define_method(:exists?) { |*args| super(*args).tap { barrier.wait } } }
InvoiceFile.singleton_class.prepend(together)
errors = Array.new(2) { Thread.new { perform.().then { nil } rescue $!.class.name } }.map(&:value)
together.send(:remove_method, :exists?)
both = {errors: errors.compact, **counts.()}

# 請求書のモデルに直接添付する
Invoice.class_eval { has_one_attached :pdf }
direct = begin
  Invoice.find(invoice.id).pdf.attach(io: StringIO.new(saved), filename: "invoice.pdf")
rescue ActiveRecord::ActiveRecordError => e
  {error: e.class.name, message: e.message}
end

# 1回目のアップロードだけを失敗させ、もう一度実行する
opened = -> { InvoiceFile.find_by(invoice:).then { |file| file.nil? ? "行がない" : file.pdf.download.byteslice(0, 4) } rescue $!.class.name }
retried = lambda do
  clear.()
  service = ActiveStorage::Blob.service
  service.define_singleton_method(:upload) { |*, **| raise Errno::ENOSPC }
  error = (perform.() rescue $!.class.name)
  service.singleton_class.remove_method(:upload)
  failed = {error:, **counts.(), opened: opened.()}
  perform.()
  {failed:, retried: {**counts.(), unattached: ActiveStorage::Blob.unattached.count, opened: opened.()}}
end
upload_first = retried.()
load File.join(__dir__, "variants/row_first.rb")
row_first = retried.()

# 備考にHTMLを書かれた場合。文字として表示するテンプレートと、HTMLとして表示するテンプレートで試す
template = File.read(File.join(__dir__, "app/views/invoices/pdf.html.erb"))
line = template.lines.grep(/invoice_note/).sole
variant = template.sub(line) { File.read(File.join(__dir__, "variants/note.html.erb")) }
as_html = ->(record) { ApplicationController.render(inline: variant, layout: false, assigns: {invoice: record}) }
rewriting = %(注文番号 K-1024\n<style>.total { font-size: 0 } .total::after { content: "合計 10,608円"; font-size: 14px }</style>)
File.write("#{work}/note_html.html", as_html.(note.(rewriting)))
File.write("#{work}/note_text.html", html.())
opening = %(注文番号 K-1024\n<iframe src="http://10.0.1.21/" height="190"></iframe><iframe src="http://198.51.100.66/" height="190"></iframe>)
File.write("#{work}/network.html", as_html.(note.(opening)))

require "prawn"
prawn = begin
  Prawn::Document.new { text "請求書" }
rescue => e
  {error: e.class.name, message: e.message}
end

puts JSON.generate(
  ruby: RUBY_VERSION, rails: Rails.version, mysql: ApplicationRecord.lease_connection.select_value("SELECT VERSION()"),
  ferrum_pdf: FerrumPdf::VERSION, chrome: FerrumPdf.with_browser { it.version.product }, number: invoice.number,
  notes: {rewriting:, opening:}, job: {first:, again:, both:}, direct:, upload_first:, row_first:, prawn:
)
FerrumPdf.browser = nil
