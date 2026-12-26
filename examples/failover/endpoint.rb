# frozen_string_literal: true

require "socket"

# DBの接続先の名前（エンドポイント）の代わりに、アプリからの接続をDBに中継する。
# 名前が指すサーバーが変わると、新しい接続だけが変更後のDBにつながる。
class Endpoint
  attr_reader :port
  # 新しい接続をつなぐDBのポート。nil なら、接続を受け付けても応答しない。
  attr_accessor :target

  def initialize(target)
    @target = target
    @pairs = []
    listen
  end

  def listen
    @listener = TCPServer.new("127.0.0.1", @port || 0)
    @port ||= @listener.addr[1]
    @accepting = Thread.new(@listener) do |listener|
      loop { join(listener.accept) }
    rescue IOError, Errno::EBADF
      nil
    end
  end

  # 新しい接続を拒否する。
  def refuse = @listener.close

  # 開いている接続をすべて閉じる。
  def cut = @pairs.each { |pair| pair[:sockets].each { |s| s.close unless s.closed? } }.clear

  # 開いている接続を閉じずに、データを流すのをやめる。
  def silence = @pairs.each { |pair| pair[:silent] = true }

  private

  def join(client)
    pair = {sockets: [client], silent: target.nil?}
    @pairs << pair
    return unless target

    database = TCPSocket.new("127.0.0.1", target)
    pair[:sockets] << database
    [[client, database], [database, client]].each do |from, to|
      Thread.new do
        loop { from.readpartial(65_536).then { |data| to.write(data) unless pair[:silent] } }
      rescue IOError, SystemCallError
        [client, database].each { |s| s.close unless s.closed? } unless pair[:silent]
      end
    end
  end
end
