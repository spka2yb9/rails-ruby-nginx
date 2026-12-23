#region errors
zcat alb-*.log.gz |
  awk '$9 ~ /^5/ { sub(/[0-9]+$/, ":id", $14); print $5, $9, $13, $14 }' |
  sort | uniq -c
#endregion
#region people
zcat alb-*.log.gz | awk '$9 ~ /^5/ { print $14 }' | sort -u | wc -l
#endregion
#region unseen
urls() { zcat alb-*.log.gz | awk -v status="$1" '$9 == status { print $14 }' | sort -u; }
comm -23 <(urls 500) <(urls 200) | wc -l
#endregion
