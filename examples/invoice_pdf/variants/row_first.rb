# frozen_string_literal: true

# create! にPDFの中身を渡す書き方。Active Storageは行をコミットした後でアップロードするので、失敗すると行だけが残る。
class InvoicePdfJob
  def perform(invoice_id)
    invoice = Invoice.find(invoice_id)
    return if InvoiceFile.exists?(invoice:)

    html = ApplicationController.render("invoices/pdf", layout: false, assigns: {invoice:})
    pdf = FerrumPdf.render_pdf(html:, pdf_options: {format: :A4})
    InvoiceFile.create!(invoice:, pdf: {io: StringIO.new(pdf), filename: "#{invoice.number}.pdf", content_type: "application/pdf"})
  end
end
