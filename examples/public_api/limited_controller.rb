# レート制限だけを試すコントローラー。数える単位を変えて比べる。
module Api::V1::Limited
  STORE = ActiveSupport::Cache::MemoryStore.new

  class ByAddress < Api::V1::BaseController
    #region address
    rate_limit to: 2, within: 1.minute, store: STORE, with: -> { too_many }
    #endregion
    def create = head(:created)
  end

  class ByClient < Api::V1::BaseController
    #region client
    rate_limit to: 2, within: 1.minute, by: -> { @client.id }, store: STORE,
               with: -> { too_many }
    #endregion
    def create = head(:created)
  end

  class Api::V1::BaseController
    #region too_many
    private def too_many
      response.headers["Retry-After"] = "60"
      refuse(429, "too_many_requests")
    end
    #endregion
  end
end
