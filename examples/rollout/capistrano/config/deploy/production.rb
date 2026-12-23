server "app01", user: "deploy", roles: %w[app web db]
server "app02", user: "deploy", roles: %w[app web]
server "job01", user: "deploy", roles: %w[app job]
