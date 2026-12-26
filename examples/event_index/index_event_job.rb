# frozen_string_literal: true

#region job
class IndexEventJob < ApplicationJob
  # 接続できないときと、エラーのレスポンスが返ったときにリトライする。
  retry_on Faraday::Error, OpenSearch::Transport::Transport::ServerError,
           wait: :polynomially_longer, attempts: 10

  def perform(id)
    event = Event.find_by(id:)
    event ? EventIndex.save(event) : EventIndex.delete(id)
  end
end
#endregion

class Event
  #region callback
  after_commit { IndexEventJob.perform_later(id) }
  #endregion
end
