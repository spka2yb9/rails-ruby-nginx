#region db
aws rds describe-db-instances --db-instance-identifier events-production |
  grep StorageEncrypted
#endregion
#region bucket
aws s3api get-bucket-encryption --bucket events-rosters | grep SSEAlgorithm
#endregion
#region users
aws iam get-credential-report --query Content --output text |
  base64 -d | cut -d, -f 1,4,8,9,14
#endregion
