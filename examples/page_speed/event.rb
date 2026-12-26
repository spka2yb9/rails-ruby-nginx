class Event < ActiveRecord::Base
  #region photo
  has_one_attached :photo do |photo|
    photo.variant :page, resize_to_fill: [1200, 900], format: :webp,
                         saver: { quality: 80, strip: true }, preprocessed: true
  end
  #endregion
end
