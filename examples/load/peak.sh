#region peak
grep 'POST /events/[0-9]*/reservations' access.log |
  cut -d' ' -f4 | sort | uniq -c | sort -rn | head -3
#endregion
