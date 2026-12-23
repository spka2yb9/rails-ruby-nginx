# frozen_string_literal: true

# 団体の条件が付かない検索を防ぐ方法を、同じ間違いで試す。
# 画面に出すコードと実行するコードを同じにするため、文字列を評価する。
module Guards
  # default_scopeの条件の書き方。違いが出るのは、Current.organizationが未設定のとき。
  SCOPES = {
    "skip" => "default_scope { where(organization: Current.organization) if Current.organization }",
    "null" => "default_scope { where(organization: Current.organization) }",
    "raise" => "default_scope { where(organization: Current.organization || raise(\"団体が未設定です\")) }"
  }.freeze

  INSERT = "Reservation.insert({event_id: 7, account_id: 3, name: \"森\"})"
  # 普段の検索、条件の書き忘れ、ジョブへの渡し忘れ、別の団体のイベントへの登録
  CASES = {
    "where" => {
      "normal" => "Event.where(organization_id: 2).find(7)", "forget" => "Event.find(7)",
      "job" => "WeeklyDigestJob.new.perform(5)", "insert" => INSERT
    },
    "association" => {
      "normal" => "organization.events.find(7)", "forget" => "Event.find(7)",
      "job" => "WeeklyDigestJob.new.perform(5)", "insert" => INSERT
    },
    "default_scope" => {
      "normal" => "Event.find(7)", "forget" => "Event.find(7)", "job" => "Event.count",
      "insert" => INSERT, "unscoped" => "Event.unscoped.find(7)"
    },
    "foreign_key" => {
      "normal" => "Event.find(7)", "forget" => "Event.find(7)", "job" => "Event.count",
      "insert" => "Reservation.insert({organization_id: 2, event_id: 7, account_id: 3, name: \"森\"})"
    }
  }.freeze
  # 条件の付かない検索を、コードの文字列から探す正規表現
  LINT = {"where" => /\bEvent\./, "association" => /\bEvent\./, "default_scope" => /unscoped/, "foreign_key" => /\bEvent\./}.freeze

  module_function

  # 実行した結果と、最後に発行されたSQLを返す。
  def try(code)
    organization = Organization.find(2)
    sql = nil
    log = lambda do |*, payload|
      sql = payload[:sql].delete("`") unless payload[:name] == "SCHEMA" || payload[:sql].match?(/\A(BEGIN|COMMIT|ROLLBACK)/)
    end
    found = nil
    ActiveSupport::Notifications.subscribed(log, "sql.active_record") do
      found = eval(code, binding, __FILE__, __LINE__) # rubocop:disable Security/Eval
    end
    {code:, sql: sql&.sub(/ AS reservations_values.*/, ""), result: found.is_a?(Event) ? found.title : found.is_a?(Integer) ? "#{found}件" : "保存した"}
  rescue ActiveRecord::RecordNotFound, ArgumentError, RuntimeError, ActiveRecord::InvalidForeignKey => e
    {code:, sql: sql&.sub(/ AS reservations_values.*/, ""), error: e.class.name, message: e.message.lines.first.strip.delete("`")}
  end

  # 条件の付いた検索と、付いていない検索に、正規表現が一致するかを返す。
  def lint(method)
    codes = CASES[method]
    {normal: codes["normal"], forget: codes["unscoped"] || codes["forget"]}.transform_values { |code| code.match?(LINT[method]) }
  end
end
