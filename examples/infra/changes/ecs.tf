resource "aws_ecs_cluster" "main" {
  name = "events"
}

resource "aws_ecs_task_definition" "app" {
  family                = "events"
  network_mode          = "awsvpc"
  container_definitions = jsonencode([{ name = "app", image = "events:1", memory = 512, essential = true }])
}

#region service
resource "aws_ecs_service" "app" {
  name            = "events"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.app.arn
  desired_count   = 2

  network_configuration {
    subnets = [aws_subnet.app.id]
  }

  lifecycle {
    ignore_changes = [desired_count, task_definition]
  }
}
#endregion
