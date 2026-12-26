# 申し込みに添付された書類。ファイルは、アプリのサーバーのディスクに保存する
class Document < ApplicationRecord
  belongs_to :enrollment

  def path
    Rails.root.join("storage/documents", file_name).to_s
  end
end
