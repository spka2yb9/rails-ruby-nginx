# frozen_string_literal: true

# すでにメモが保存されているテーブルを暗号化し、続けて鍵を新しくする。途中の状態を、3通りのコードと3通りの鍵で読む。
require_relative "app"
Plain, Encrypted, Migrating, Deterministic, Changed = Array.new(5) { Module.new }
CODES = {plain: Plain, encrypted: Encrypted, migrating: Migrating}.each { |name, space| space.module_eval(File.read(model_file(name))) }
{deterministic: Deterministic, changed: Changed}.each { |name, space| space.module_eval(File.read(model_file(name))) }

def shown(ticket)
  ticket.note
rescue ActiveRecord::Encryption::Errors::Base => error
  "#{error.class} (#{error.message})"
end
def read(space) = space::Reservation.order(:id).map { |ticket| [ticket.id, shown(ticket)] }
def left = ActiveRecord::Base.lease_connection.select_value(%q(SELECT COUNT(*) FROM reservations WHERE note NOT LIKE '{"p":%'))
def state = {raw: raw_notes, read: CODES.transform_values { |space| read(space) }, left:}
def use_keys(*names)
  ActiveRecord::Encryption.configure(primary_key: KEYS.values_at(*names), **OTHER_KEYS, support_sha1_for_non_deterministic_encryption: false)
end

NOTES.each { |name, note| Plain::Reservation.create!(name:, note:) }
states = {before: state}
Migrating::Reservation.create!(name: "参加者4", note: "星座早見盤も借りたい")
states[:during] = state

sql = []
watch = ActiveSupport::Notifications.subscribe("sql.active_record") { |event| sql << event.payload[:sql] }
#region encrypt_all
Migrating::Reservation.where.not(note: nil).find_each do |reservation|
  reservation.with_lock { reservation.encrypt }
end
#endregion
ActiveSupport::Notifications.unsubscribe(watch)
states[:after] = state

# 前のコードへ戻す準備。平文に直してから encrypts を付ける前のコードで読み、続きのためにもう一度暗号化する。
Migrating::Reservation.where.not(note: nil).find_each(&:decrypt)
reverted = {raw: raw_notes, read: read(Plain), left:}
Migrating::Reservation.where.not(note: nil).find_each(&:encrypt)

# 鍵の更新。予約番号1〜4は古い鍵、5は新しい鍵を加えた後に保存する。
use_keys(:old, :new)
Encrypted::Reservation.create!(name: "参加者5", note: "寝袋を借りたい")
settings = {old: %i[old], both: %i[old new], new: %i[new]}
keys = settings.transform_values { |names| use_keys(*names); read(Encrypted).values_at(0, 4) }
unnoticed = read(Migrating).first.last # 新しい鍵だけの設定で、移行用のオプションを残したまま読む
use_keys(:old, :new)
Encrypted::Reservation.where.not(note: nil).find_each(&:encrypt)
use_keys(:new)
rotated = read(Encrypted).values_at(0, 4)

# 暗号化の方法を変えるとき。deterministic: true で保存した値を、付けるのをやめたモデルで読む。
use_keys(:old)
ticket = Deterministic::Reservation.create!(name: "参加者6", note: "防寒着を借りたい")
scheme = {without: Encrypted, with: Changed}.transform_values { |space| shown(space::Reservation.find(ticket.id)) }

# deterministic: true の鍵を2つ並べる。モデルは最初に使った鍵を持ち続けるので、設定を変えてから読み込み直す。
ActiveRecord::Encryption.config.deterministic_key = %w[c d].map { |letter| letter * 32 }
(TwoKeys = Module.new).module_eval(File.read(model_file(:deterministic)))
fixed_key = begin
  TwoKeys::Reservation.where(note: "双眼鏡を借りたい").ids
rescue ActiveRecord::Encryption::Errors::Configuration => error
  error.message
end

# varchar(255) のカラムに、何文字までの日本語のメモを保存できるか。
long = "ぜんそくがあるので、吸入器を持って行きます。発作が出たときは、付き添いの家族に電話してください。電話番号は受付で渡します。階段はゆっくりなら上れます。"
def save_note(text)
  Encrypted::Reservation.create!(name: "参加者7", note: text)
  nil
rescue ActiveRecord::ValueTooLong => error
  "#{error.class}: #{error.message}"
end
lengths = (1..long.size).map { |size| [size, ActiveRecord::Encryption.encryptor.encrypt(long.first(size)).size] }
too_long = lengths.find { |_, size| size > 255 }.first
column = {
  sizes: lengths.values_at(7, 20, 50, 51, 74), limit: too_long - 1,
  fits: save_note(long.first(too_long - 1)), error: save_note(long.first(too_long))
}
ActiveRecord::Schema.define { change_column :reservations, :note, :text }
Encrypted::Reservation.reset_column_information
column[:after_text] = save_note(long)

# 鍵を設定していない環境で保存したとき。
ActiveRecord::Encryption.configure(primary_key: nil, deterministic_key: nil, key_derivation_salt: nil)
missing_key = begin
  save_note("寝袋を借りたい")
rescue ActiveRecord::Encryption::Errors::Configuration => error
  error.message
end

puts JSON.generate({states:, encrypt_sql: sql.grep(/\AUPDATE/), reverted:, keys:, unnoticed:, rotated:, scheme:, fixed_key:, missing_key:, column:})
