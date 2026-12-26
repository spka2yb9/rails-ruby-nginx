#region group
resource "aws_security_group" "app" {
  name        = "events-app"
  description = "app servers"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_ingress_rule" "app_http" {
  security_group_id = aws_security_group.app.id
  description       = "from load balancer"
  cidr_ipv4         = "10.0.0.0/24"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}
#endregion

#region servers
locals {
  app_servers = ["app01", "app02"]
}

resource "aws_instance" "app" {
  for_each = toset(local.app_servers)

  ami                    = "ami-0abcdef1234567890"
  instance_type          = "t3.medium"
  subnet_id              = aws_subnet.app.id
  vpc_security_group_ids = [aws_security_group.app.id]
  tags                   = { Name = each.key }
}

resource "aws_lb_target_group_attachment" "app" {
  for_each = toset(local.app_servers)

  target_group_arn = aws_lb_target_group.app.arn
  target_id        = aws_instance.app[each.key].id
}
#endregion

#region target_group
resource "aws_lb_target_group" "app" {
  name     = "events-app"
  port     = 80
  protocol = "HTTP"
  vpc_id   = aws_vpc.main.id

  health_check {
    path              = "/ready"
    healthy_threshold = 3
  }
}
#endregion
