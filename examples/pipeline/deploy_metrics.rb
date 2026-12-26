# frozen_string_literal: true

# デプロイ1回分の記録。recovered_at は、失敗したときに影響がなくなった時刻。
Deploy = Data.define(:finished_at, :commits, :recovered_at) do
  def failed? = !recovered_at.nil?
end

class DeployMetrics
  def initialize(deploys, weeks:)
    @deploys = deploys
    @weeks = weeks
  end

  # デプロイの頻度　1週間あたりの回数
  def frequency = @deploys.size.fdiv(@weeks)

  # 変更のリードタイム　最初のコミットから本番に反映されるまで
  def lead_time
    median(@deploys.flat_map { |d| d.commits.map { d.finished_at - it } })
  end

  # 変更の失敗率　反映した後に、すぐに対応が必要になった割合
  def failure_rate = @deploys.count(&:failed?).fdiv(@deploys.size)

  # 復旧までの時間　反映してから、影響がなくなるまで
  def recovery_time
    median(@deploys.select(&:failed?).map { it.recovered_at - it.finished_at })
  end

  private

  def median(seconds)
    sorted = seconds.sort
    middle = sorted.size / 2
    return sorted[middle] if sorted.size.odd?

    sorted[middle - 1, 2].sum / 2.0 if sorted.any?
  end
end
