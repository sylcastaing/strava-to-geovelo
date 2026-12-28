output "function_domain" {
  value = scaleway_function.main.domain_name
}

output "webhook_domain" {
  value = scaleway_function.webhook.domain_name
}
