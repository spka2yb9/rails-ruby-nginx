# frozen_string_literal: true

# 架空の地図サービス。引数に指定した証明書を使い、127.0.20.1の443番ポートで待ち受ける。
require "openssl"
require "socket"

directory, name = ARGV
context = OpenSSL::SSL::SSLContext.new
context.cert = OpenSSL::X509::Certificate.new(File.read("#{directory}/#{name}.pem"))
context.key = OpenSSL::PKey.read(File.read("#{directory}/#{name}.key"))
server = OpenSSL::SSL::SSLServer.new(TCPServer.new("127.0.20.1", 443), context)
image = "x" * 180_000
loop do
  client = server.accept
  client.gets("\r\n\r\n")
  client.write("HTTP/1.1 200 OK\r\ncontent-length: #{image.bytesize}\r\nconnection: close\r\n\r\n", image)
  client.close
rescue OpenSSL::SSL::SSLError, Errno::ECONNRESET, Errno::EPIPE
  nil
end
