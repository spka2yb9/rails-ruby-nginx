# 仮想マシンの中で読み込む。値そのものは残さず、前の値（before）か新しい値（after）かだけを記録する。
label() {
  for name in before after; do [[ $1 == "$(sha256sum < /srv/values/$name | cut -d' ' -f1)" ]] && { echo $name; return; }; done
  echo none
}
in_file() { [[ -e /run/events/secrets.env ]] || { echo none; return; }; label "$(sh -c '. /run/events/secrets.env; printf %s "$DB_PASSWORD"' | sha256sum | cut -d' ' -f1)"; }
in_puma() { label "$(curl -s --max-time 2 http://127.0.0.1:9292/up)"; }
in_manager() { cat /srv/values/current; }
ready() { for _ in {1..150}; do [[ $(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:9292/up) == 200 ]] && return 0; sleep 0.2; done; return 1; }
# state 場面の名前
state() {
  jq -n --arg manager "$(in_manager)" --arg file "$(in_file)" --arg puma "$(in_puma)" \
    --arg active "$(systemctl show -p ActiveState --value puma.service)" '$ARGS.named' > "/srv/out/$1.json"
}
