#region db
variable "db_password" {
  type      = string
  ephemeral = true
}

resource "aws_db_instance" "main" {
  identifier                = "events-production"
  engine                    = "mysql"
  engine_version            = "8.4"
  instance_class            = "db.m7g.large"
  allocated_storage         = 100
  username                  = "admin"
  password_wo               = var.db_password
  password_wo_version       = 1
  final_snapshot_identifier = "events-production-final"
}
#endregion
