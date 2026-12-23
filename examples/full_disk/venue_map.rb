# frozen_string_literal: true

#region map
# 会場の地図。地図サービスから取得した画像をファイルに保存し、2回目からはファイルを読む。
class VenueMap
  STORE = ActiveSupport::Cache::FileStore.new("/srv/events/shared/tmp/maps")

  def self.data_url(event)
    image = STORE.fetch("map/#{event.id}", expires_in: 1.day) do
      MapService.fetch(event.place)
    end
    "data:image/png;base64,#{Base64.strict_encode64(image)}"
  end
end
#endregion

#region service
module MapService
  def self.fetch(place)
    uri = URI("#{ENV.fetch("MAP_SERVICE_URL")}/images?#{{q: place}.to_query}")
    Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https",
                    open_timeout: 2, read_timeout: 2) do |http|
      http.get(uri.request_uri).tap(&:value).body
    end
  end
end
#endregion
