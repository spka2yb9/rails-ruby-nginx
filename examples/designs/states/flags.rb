class FlagImport < ActiveRecord::Base
  self.table_name = "flag_imports"

  #region flags
  def start! = update!(running: true)
  def finish! = update!(running: false, finished: true)
  def fail! = update!(running: false, failed: true)

  def label
    return "処理中" if running
    return "失敗" if failed
    return "完了" if finished

    "待機中"
  end
  #endregion
end
