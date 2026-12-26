for no in $(seq -f 'E%02g' 1 78); do
  curl -sL -o /dev/null -w "%{num_redirects} %{http_code} $no %{url_effective}\n" \
    --connect-to yoyaku.satoyama.example:443:events.example.com:443 \
    "https://yoyaku.satoyama.example/walk.php?no=$no"
done > moved.txt
cut -d ' ' -f 1,2 moved.txt | sort | uniq -c
