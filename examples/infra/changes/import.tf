#region import
import {
  to = aws_security_group.db
  id = "SG_ID"
}
#endregion

resource "aws_security_group" "db" {
  name        = "events-db"
  description = "database"
  vpc_id      = aws_vpc.main.id
}
