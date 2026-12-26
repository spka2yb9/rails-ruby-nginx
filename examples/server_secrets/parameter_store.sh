#region fetch
aws ssm get-parameters-by-path --path /events/production --with-decryption \
    --region ap-northeast-1 --cli-connect-timeout 5 --cli-read-timeout 5 \
    --output json |
  jq '.Parameters | map({ key: (.Name | sub(".*/"; "")), value: .Value })
    | from_entries' |
#endregion
