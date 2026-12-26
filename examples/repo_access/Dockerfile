# 記録用。SSHで接続できるサーバーと、Gitのリポジトリを置くサーバーの両方に使う。
FROM ubuntu:24.04
RUN apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends openssh-server git >/dev/null && rm -rf /var/lib/apt/lists/*
RUN useradd -m -s /bin/bash deploy && useradd -m -s /usr/bin/git-shell git \
  && install -d -o deploy -g deploy /srv/events && mkdir -p /run/sshd
CMD ["/usr/sbin/sshd", "-D", "-e", "-o", "PasswordAuthentication=no", "-o", "KbdInteractiveAuthentication=no"]
