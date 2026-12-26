# frozen_string_literal: true

#region job
class InvoicePdfJob < ApplicationJob
  def perform(invoice_id)
    invoice = Invoice.find(invoice_id)
    return if InvoiceFile.exists?(invoice:)

    html = ApplicationController.render(
      "invoices/pdf", layout: false, assigns: {invoice:}
    )
    pdf = FerrumPdf.render_pdf(html:, pdf_options: {format: :A4})
    blob = ActiveStorage::Blob.create_and_upload!(
      io: StringIO.new(pdf),
      filename: "#{invoice.number}.pdf",
      content_type: "application/pdf"
    )
    InvoiceFile.create!(invoice:, pdf: blob)
  end
end
#endregion
