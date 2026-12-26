# 仮想マシンを起動するQEMUと、設定を渡すディスクイメージを作るgenisoimage
FROM ubuntu:24.04
RUN apt-get update -q && DEBIAN_FRONTEND=noninteractive apt-get install -yq --no-install-recommends qemu-system-x86 qemu-utils genisoimage && rm -rf /var/lib/apt/lists/*
