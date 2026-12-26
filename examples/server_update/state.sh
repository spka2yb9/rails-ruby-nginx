# いまのプロセス、パッケージ、カーネルの状態を1つのファイルに書く。使い方　state <名前>
state() {
  local pid; pid=$(systemctl show -p MainPID --value puma.service)
  {
    echo "puma $pid $(stat -c %Y "/proc/$pid")"
    dpkg-query -W -f='package ${Package} ${Version}\n' libssl3t64 libc6 linux-image-virtual
    grep -oE '/usr/lib/\S+/lib(ssl|crypto|c)\.so\S*( \(deleted\))?' "/proc/$pid/maps" | sort -u | sed 's/^/map /'
    echo "kernel $(uname -r)"
    if [[ -e /var/run/reboot-required ]]; then sort -u /var/run/reboot-required.pkgs | sed 's/^/reboot /'; fi
    needrestart -b
  } > "/srv/out/$1.state" 2>&1
}
