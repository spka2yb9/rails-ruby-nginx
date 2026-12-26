#region hash
pid=$(systemctl show -p MainPID --value puma.service)
tr '\0' '\n' < /proc/$pid/environ | grep '^DB_PASSWORD=' | sha256sum | cut -c1-12
#endregion
