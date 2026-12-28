#region agents
zcat alb-*.log.gz | awk -F'"' '{ print $4 }' |
  sort | uniq -c | sort -rn | head -3
#endregion
#region weeks
zcat alb-*.log.gz | grep Googlebot | grep -c '/events?from='
#endregion
#region last_week
zcat alb-*.log.gz | grep -oE '/events[?]from=[0-9-]+' | sort | tail -1
#endregion
#region sources
zcat alb-*.log.gz | grep Googlebot | awk '{ sub(/:.*/, "", $4); print $4 }' |
  sort | uniq -c | sort -rn | head -3
#endregion
