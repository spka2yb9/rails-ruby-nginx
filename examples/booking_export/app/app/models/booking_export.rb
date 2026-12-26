class BookingExport < ApplicationRecord
  #region const
  PART = 10_000
  class AlreadySaved < StandardError; end
  #endregion

  belongs_to :account
  has_one_attached :file
  has_many_attached :parts

  #region request
  # 出力するイベントを、依頼を受けた時点で決めておく
  def self.request!(account, year)
    event_ids = account.hosted_events.in_fiscal_year(year).ids
    total = Reservation.where(event_id: event_ids).count
    create!(account:, event_ids:, total:)
  end

  def reservations
    Reservation.where(event_id: event_ids).includes(:event)
  end
  #endregion

  #region stalled
  # 件数が10分間増えていない依頼。強制終了やエンキュー漏れで止まっている
  scope :stalled, -> do
    where(state: %w[requested running], updated_at: ..10.minutes.ago)
  end
  #endregion

  #region parts
  # 保存済みの部分の続きから、1万件ずつファイルに保存する
  def write_rest
    reservations.find_in_batches(batch_size: PART, start: last_id + 1) do |rows|
      save_part(rows)
    end
  end

  def save_part(rows)
    csv = rows.map { |reservation| BookingCsv.line(reservation) }.join
    csv = BookingCsv.head + csv if last_id.zero?
    part = ActiveStorage::Blob.create_and_upload!(
      io: StringIO.new(csv), filename: "part.csv"
    )
    with_lock do
      raise AlreadySaved if last_id >= rows.first.id
      parts.attach(part)
      update!(last_id: rows.last.id, written: written + rows.size)
    end
  end

  # 部分を順番につなげて、1つのファイルにする
  def join_parts
    whole = ActiveStorage::Blob.compose(
      parts.blobs.order(:id),
      filename: "reservations.csv", content_type: "text/csv"
    )
    file.attach(whole)
  end
  #endregion

  #region viewable
  # 出力したイベントを、今もすべて担当しているか
  def viewable?
    file.attached? && (event_ids - account.hosted_events.ids).empty?
  end
  #endregion
end
