#!/usr/bin/env bash
# 使い捨てのUbuntu 24.04の仮想マシンを起動し、中で inside.sh をrootとして実行して、/srv/out の中身を取り出す。
# 使い方　LAB_IMAGE=<Ubuntu 24.04のイメージ> bash virtual_machine/run.sh <inside.shのあるディレクトリ> <作業ディレクトリ>
# イメージは https://cloud-images.ubuntu.com/minimal/releases/noble/release/ の ubuntu-24.04-minimal-cloudimg-amd64.img を使う。
# Dockerと /dev/kvm が必要。LAB_RUBY=1 ならRubyとgemも渡す。LAB_GEMFILE には、ほかに渡すgemを書いたGemfileの場所を指定する。LAB_FILES には、ほかに渡すファイルを、先頭の / を除いて空白区切りで並べる。LAB_REBOOT=1 なら、中で再起動しても仮想マシンを終わらせない。作業ディレクトリに slow.raw があれば、1秒に10MBまで読み書きできるディスクとして /dev/vde に付ける。
set -euo pipefail
tools=$(cd "$(dirname "$0")" && pwd)
image=$(realpath "${LAB_IMAGE:?LAB_IMAGE にUbuntu 24.04のイメージの場所を指定してください}")
lab=$(realpath "$1") work=$(realpath "$2")
docker image inspect rails-lab-qemu >/dev/null 2>&1 || docker build -q -t rails-lab-qemu "$tools"
mkdir -p "$work/lab"; cp "$lab"/* "$work/lab/"
if [[ -n "${LAB_RUBY:-}" ]]; then
  cp "$tools"/../waiting_tools/{no_database.rb,Gemfile,Gemfile.lock} "$work/lab/"
  (unset BUNDLE_PATH; BUNDLE_GEMFILE="$tools/../waiting_tools/Gemfile" ruby "$tools/files.rb") > "$work/files"
  if [[ -n "${LAB_GEMFILE:-}" ]]; then BUNDLE_GEMFILE="$LAB_GEMFILE" ruby "$tools/files.rb" >> "$work/files"; fi
  if [[ -n "${LAB_FILES:-}" ]]; then printf '%s\n' $LAB_FILES >> "$work/files"; fi
  tar -cf "$work/lab.tar" --exclude='*.o' -C / -T "$work/files"
  tar -rf "$work/lab.tar" -C "$work" lab
else
  tar -cf "$work/lab.tar" -C "$work" lab
fi
for f in user-data meta-data; do [[ -e "$work/$f" ]] || cp "$tools/$f" "$work/"; done
truncate -s 64M "$work/out.raw"
box() { docker run --rm --user "$(id -u):$(id -g)" -v "$work:/w" -v "$image:/image:ro" -w /w "$@"; }
box rails-lab-qemu sh -c 'qemu-img create -q -f qcow2 -b /image -F qcow2 disk.qcow2 8G && genisoimage -quiet -output seed.iso -volid cidata -joliet -rock user-data meta-data'
drives=(-drive file=disk.qcow2,if=virtio -drive file=seed.iso,if=virtio,format=raw,readonly=on -drive file=lab.tar,if=virtio,format=raw,readonly=on -drive file=out.raw,if=virtio,format=raw)
if [[ -e "$work/slow.raw" ]]; then drives+=(-drive file=slow.raw,if=virtio,format=raw,throttling.bps-total=10485760); fi
if [[ -z "${LAB_REBOOT:-}" ]]; then drives+=(-no-reboot); fi
box --name "${LAB_NAME:-rails-lab-vm}" --device /dev/kvm rails-lab-qemu timeout "${LAB_LIMIT:-600}" qemu-system-x86_64 \
  -enable-kvm -cpu host -smp 2 -m 2048 -display none -serial file:/w/console.log -monitor none \
  "${drives[@]}" -netdev user,id=n -device virtio-net-pci,netdev=n
tar -xf "$work/out.raw" -C "$work"
