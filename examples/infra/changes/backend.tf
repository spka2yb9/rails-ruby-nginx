#region backend
terraform {
  backend "s3" {
    bucket       = "events-terraform"
    key          = "production.tfstate"
    region       = "ap-northeast-1"
    use_lockfile = true
  }
}
#endregion
