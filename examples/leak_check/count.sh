#region digest
printf '%s' "$BOOKING_API_TOKEN" | sha256sum
#endregion
#region requests
zcat alb-*.log.gz |
  awk '$14 ~ /\/(api|host)\/|\/roster$/ {
    split($4, from, ":"); sub(/.*:443/, "", $14)
    print from[1], $9, substr($13, 2), $14 }' |
  sort | uniq -c
#endregion
#region keep
sha256sum alb-*.log.gz > SHA256SUMS
#endregion
#region check
sha256sum --check SHA256SUMS
#endregion
