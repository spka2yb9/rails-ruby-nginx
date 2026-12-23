# frozen_string_literal: true

require "fileutils"
require "json"
require "net/http"
require "open3"
require "openssl"
require "time"

WORK = ENV.fetch("LAB_WORK")
SHARED = "/srv/events/shared"
LOG = "#{SHARED}/log/production.log"
JOURNAL = "#{WORK}/journal.log"
# 書き込み権限を調べられるように、管理者の権限を外してから実行する。
PLAIN = %w[setpriv --inh-caps=-all --ambient-caps=-all --bounding-set=-all].freeze

def wait(what)
  deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + 20
  until (value = yield)
    abort "タイムアウトしました　#{what}\n#{File.read(JOURNAL)}" if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline
    sleep 0.05
  end
  value
end
def get(path) = Net::HTTP.get_response(URI("http://127.0.0.1:9392#{path}")).code.to_i

# 認証局と、有効な証明書、期限切れの証明書を作る。
authority_key = OpenSSL::PKey::RSA.new(2048)
issue = lambda do |subject, key, days, issuer = nil|
  OpenSSL::X509::Certificate.new.tap do |c|
    c.version, c.serial = 2, rand(1 << 60)
    c.subject = OpenSSL::X509::Name.parse("/CN=#{subject}")
    c.issuer = issuer ? issuer.subject : c.subject
    c.public_key = key.public_key
    c.not_before, c.not_after = Time.now - 90 * 86_400, Time.now + days * 86_400
    extend = OpenSSL::X509::ExtensionFactory.new(issuer || c, c)
    c.add_extension(issuer ? extend.create_extension("subjectAltName", "DNS:#{subject}") : extend.create_extension("basicConstraints", "CA:TRUE", true))
    c.sign(authority_key, "SHA256")
  end
end
authority = issue.("lab", authority_key, 90)
File.write("#{WORK}/authority.pem", authority.to_pem)
{"valid" => 80, "expired" => -1}.each do |name, days|
  key = OpenSSL::PKey::RSA.new(2048)
  File.write("#{WORK}/#{name}.pem", issue.("maps.example.net", key, days, authority).to_pem)
  File.write("#{WORK}/#{name}.key", key.to_pem)
end
ENV["SSL_CERT_FILE"] = "#{WORK}/authority.pem"
ENV["RAILS_LOG_FILE"] = LOG

# 記録を取った日時とPIDを、7月10日の出来事に合わせた値に置き換える。
plain = lambda do |text, worker|
  text.gsub(/\/proc\/#{worker}\b/, "/proc/2431").gsub(/ \w{3} [ \d]\d \d\d:\d\d /, " Jul 10 12:31 ")
      .gsub(/after \d+ ms/, "after 1 ms").sub(/notAfter=(.+)/) { Time.parse($1) < Time.now ? "notAfter=Jul  9 15:00:00 2027 GMT" : "notAfter=Sep 30 15:00:00 2027 GMT" }
end
cases = %w[disk permission files name refused certificate]
data = cases.to_h do |name|
  FileUtils.rm_rf("/srv/events")
  FileUtils.mkdir_p(["#{SHARED}/log", "#{SHARED}/tmp/maps"])
  FileUtils.touch(LOG)
  File.write(JOURNAL, "")
  host = name == "name" ? "map.example.net" : "maps.example.net"
  server = spawn("ruby", "same_error/map_server.rb", WORK, name == "certificate" ? "expired" : "valid") unless name == "refused"
  sleep 0.6 if server
  File.chmod(0o555, "#{SHARED}/tmp/maps") if name == "permission"
  start = lambda do
    pid = spawn({"MAP_SERVICE_URL" => "https://#{host}"}, *PLAIN, "bundle", "exec", "puma", "-w", "1", "-C", "full_disk/puma.rb", "same_error/config.ru",
                out: [JOURNAL, "a"], err: %i[child out], rlimit_nofile: 1024)
    wait("Puma") { get("/up") == 200 rescue nil }
    [pid, `pgrep -f '^puma: cluster worker'`.strip]
  end
  puma, worker = start.()
  get("/hold") if name == "files"
  if name == "disk"
    File.open(LOG, "a") { |f| loop { f.syswrite("x" * 4096) } } rescue nil
  end
  status = get("/reservations/5003")
  written = File.readlines(LOG, chomp: true).map { |l| l.sub(/\A\[[\h-]+\] ?/, "") }
  error = written.grep(/\A[A-Z]\w+(::\w+)+ \(/).first || File.readlines(JOURNAL, chomp: true).grep(/failed/).first
  checks = {
    disk: "df -h --output=size,used,avail,pcent,target /srv",
    permission: "ls -ld #{SHARED}/tmp/maps",
    files: "ls /proc/#{worker}/fd | wc -l; grep 'open files' /proc/#{worker}/limits",
    name: "getent hosts #{host}",
    refused: "curl -sS -o /dev/null -w '%{http_code}\\n' https://#{host}/",
    certificate: "openssl s_client -connect #{host}:443 </dev/null 2>/dev/null | openssl x509 -noout -enddate 2>&1"
  }.transform_values do |command|
    out, result = Open3.capture2e(*PLAIN, "bash", "-c", command)
    {command: plain.(command, worker), output: plain.(out.strip, worker), exit: result.exitstatus}
  end
  # 原因を残したままPumaを起動し直し、同じ画面を開く。
  Process.kill(:TERM, puma)
  Process.wait(puma)
  puma, worker = start.()
  restarted = get("/reservations/5003")
  Process.kill(:TERM, puma)
  Process.wait(puma)
  Process.kill(:KILL, server) && Process.wait(server) if server
  [name, {status:, error: error.sub(/:\z/, ""), checks:, restarted:}]
end
File.write("same_error/records.json", JSON.pretty_generate(data) + "\n")
