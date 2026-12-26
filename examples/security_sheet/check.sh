#region db
aws rds describe-db-instances --db-instance-identifier events-production |
  grep StorageEncrypted
#endregion
#region bucket
aws s3api get-bucket-encryption --bucket events-rosters | grep SSEAlgorithm
#endregion
