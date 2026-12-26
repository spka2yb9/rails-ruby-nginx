# frozen_string_literal: true

require "digest"
require "rubygems/package"
require "socket"
require "time"
require "zlib"

# RubyGems.orgの代わりに、このPCの中だけで動かす配布サーバー。Compact Indexという形式で、バージョンの一覧と.gemを返す。
class GemServer
  Release = Data.define(:version, :file, :published_at)
  attr_reader :url

  def initialize
    @releases = []
    @socket = TCPServer.new("127.0.0.1", 0)
    @url = "http://127.0.0.1:#{@socket.addr[1]}"
    @thread = Thread.new { loop { reply(@socket.accept) } }
  end

  def publish(version, file, published_at) = @releases = @releases.reject { _1.version == version } + [Release.new(version:, file:, published_at:)]

  def stop
    @thread.kill
    @socket.close
  end

  private

  def release(version) = @releases.find { _1.version == version }

  def info
    lines = @releases.map do |r|
      "#{r.version} |checksum:#{Digest::SHA256.file(r.file).hexdigest},created_at:#{r.published_at.utc.iso8601}"
    end
    "---\n#{lines.join("\n")}\n"
  end

  def body(path)
    case path
    when "/versions" then "created_at: 2027-01-01T00:00:00Z\n---\nname_badge #{@releases.map(&:version).join(",")} #{Digest::MD5.hexdigest(info)}\n"
    when "/info/name_badge" then info
    when %r{\A/gems/name_badge-(.+)\.gem\z} then File.binread(release($1).file)
    # gem fetch が使う一覧とgemの情報
    when "/specs.4.8.gz" then Zlib.gzip(Marshal.dump(@releases.map { ["name_badge", Gem::Version.new(_1.version), "ruby"] }))
    when %r{\A/quick/Marshal\.4\.8/name_badge-(.+)\.gemspec\.rz\z}
      Zlib::Deflate.deflate(Marshal.dump(Gem::Package.new(release($1).file).spec))
    end
  end

  def reply(client)
    path = client.gets.split[1]
    nil until client.gets == "\r\n"
    found = body(path)
    text = found || "not found"
    client.write "HTTP/1.1 #{found ? "200 OK" : "404 Not Found"}\r\nContent-Length: #{text.bytesize}\r\nConnection: close\r\n\r\n", text
  ensure
    client.close
  end
end
