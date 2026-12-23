# frozen_string_literal: true

#region stop
module StopAccess
  # 止めると消える記録を、先にファイルに保存する。
  def self.save(client, path)
    logins = client.organizer.logins.order(:id)
    File.write(path, {token_digest: client.token_digest, logins:}.to_json)
  end

  # 漏れたトークンを使えなくする。新しいトークンは、再開するときに発行する。
  def self.token(client) = client.update!(token_digest: nil)

  # パスワードを変え、ログイン記録をすべて削除する。処理の中身は第12章。
  def self.account(account) = account.replace_password!(SecureRandom.base58(24))
end
#endregion
