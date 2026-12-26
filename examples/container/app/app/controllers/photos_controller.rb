class PhotosController < ApplicationController
  skip_forgery_protection

  # Active Storageの保存先を、サーバーのディスクにした場合と同じように、storage/ に保存する
  def create
    path.binwrite(params.expect(:photo).read)
    head :created
  end

  def show
    path.exist? ? send_file(path, type: "image/png", disposition: "inline") : head(:not_found)
  end

  private

  def path = Rails.root.join("storage", "event-#{params[:event_id].to_i}.png")
end
