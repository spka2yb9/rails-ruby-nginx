class StateImport < ActiveRecord::Base
  self.table_name = "state_imports"
  class InvalidMove < StandardError; end

  #region state
  MOVES = {"uploaded" => %w[running], "running" => %w[finished failed],
           "failed" => %w[running], "finished" => []}.freeze
  LABELS = {"uploaded" => "待機中", "running" => "処理中",
            "failed" => "失敗", "finished" => "完了"}.freeze
  validates :state, inclusion: {in: MOVES.keys}

  def start! = move_to!("running")
  def finish! = move_to!("finished")
  def fail! = move_to!("failed")
  def label = LABELS.fetch(state)

  private def move_to!(to)
    with_lock do
      unless MOVES.fetch(state).include?(to)
        raise InvalidMove, "#{state} から #{to} には変更できません"
      end

      update!(state: to)
    end
  end
  #endregion
end
