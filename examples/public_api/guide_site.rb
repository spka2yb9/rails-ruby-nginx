# 市民講座の案内サイトが、APIのレスポンスから画面に出す文を作る処理。書き方を2つ用意した。
module GuideSite
  #region loose
  # 使う項目だけを取り出し、エラーの理由は code で判定する。
  def self.by_code(body)
    return "予約番号 #{body["reservation"]["id"]}" if body["reservation"]

    case body["error"]["code"]
    when "full" then "満席でした。ほかの日をお選びください"
    when "closed" then "受付は終了していました"
    else "申し込めませんでした"
    end
  end
  #endregion

  #region strict
  # 項目の組み合わせと文が、最初に見たレスポンスと同じであることを前提にする。
  def self.by_text(body)
    case body.deep_symbolize_keys
    in {reservation: {id: Integer => id, event_id: _, name: _, status: _, **nil}}
      "予約番号 #{id}"
    in {error: {message: "満席です"}}
      "満席でした。ほかの日をお選びください"
    in {error: {message: "受付は終了しました"}}
      "受付は終了していました"
    end
  end
  #endregion
end
