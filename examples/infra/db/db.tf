#region db
variable "db_password" {
  type      = string
  sensitive = true
}

resource "aws_db_instance" "main" {
  identifier                = "events-production"
  engine                    = "mysql"
  engine_version            = "8.4"
  instance_class            = "db.m7g.large"
  allocated_storage         = 100
  username                  = "admin"
  password                  = var.db_password
  final_snapshot_identifier = "events-production-final"
}
#endregion
