require "csv"

class RosterImport < ActiveRecord::Base
  belongs_to :event
  belongs_to :uploaded_by, class_name: "Account"
  has_many :rows, -> { order(:line) }, class_name: "RosterImportRow", dependent: :delete_all

  #region attached
  has_one_attached :file
  #endregion

  #region check
  TYPES = %w[text/csv application/vnd.ms-excel].freeze
  validate :check_file, on: :create

  def check_file
    return errors.add(:file, "ファイルを選んでください") unless file.attached?
    errors.add(:file, "1MBまでのファイルを選んでください") if file.byte_size > 1.megabyte
    errors.add(:file, "CSVファイルを選んでください") unless TYPES.include?(file.content_type)
  end
  #endregion

  #region read
  class Unreadable < StandardError; end

  def read_rows!
    csv = CSV.new(text, headers: true)
    transaction do
      csv.each do |row|
        missing = %w[email name] - csv.headers
        raise Unreadable, "email と name の列が必要です" if missing.any?
        next if row.fields.compact.empty?
        rows.create!(line: csv.lineno, email: row["email"].to_s.strip,
                     name: row["name"].to_s.strip)
      end
    end
  rescue CSV::MalformedCSVError, EncodingError
    raise Unreadable, "CSVとして読めません"
  end
  #endregion

  #region text
  # UTF-8として読めなければ、日本語版のExcelが使うCP932として読む。先頭のBOMは取り除く。
  def text
    raw = file.download.force_encoding(Encoding::UTF_8)
    unless raw.valid_encoding?
      raw = raw.force_encoding(Encoding::CP932).encode(Encoding::UTF_8)
    end
    raw.delete_prefix("\uFEFF")
  end
  #endregion

  #region each
  def register_each!
    rows.where(state: "pending").each do |row|
      event.with_lock do
        row.update!(row.book) if row.reload.state == "pending"
      end
    end
    update!(state: "finished")
  end
  #endregion

  #region all
  def register_all!
    refused = []
    event.with_lock do
      next if reload.state == "finished"

      results = rows.map { |row| [row, row.book] }
      refused = results.select { |_, result| result[:state] == "refused" }
      raise ActiveRecord::Rollback if refused.any?

      results.each { |row, result| row.update!(result) }
      update!(state: "finished")
    end
    return if refused.empty?
    refused.each { |row, result| row.update!(result) }
    update!(state: "failed")
  end
  #endregion
end
