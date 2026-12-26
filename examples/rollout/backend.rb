# 記録用。Capistranoのコマンドを、SSHで接続する代わりに、サーバー名に対応する分離した環境の中で実行する。
class LabBackend < SSHKit::Backend::Local
  def initialize(host, &block)
    SSHKit::Backend::Abstract.instance_method(:initialize).bind_call(self, host, &block)
  end

  private

  def execute_command(cmd)
    address = File.read("#{ENV.fetch('LAB_WORK')}/#{host.hostname}/address")
    command = cmd.to_command.gsub("127.0.0.1:9292", "#{address}:9292")
    wrapped = "#{ENV.fetch('LAB_WORK')}/on-#{host.hostname} #{command.shellescape}"
    cmd.define_singleton_method(:to_command) { wrapped }
    # 終了ステータスを、SSHで実行したときと同じ番号にする。
    cmd.define_singleton_method(:exit_status=) { |status| super(status > 255 ? status >> 8 : status) }
    super
  end
end
set :sshkit_backend, LabBackend
