variable "access_key" {
  type      = string
  sensitive = true
}

variable "secret_key" {
  type      = string
  sensitive = true
}

variable "organization_id" {
  type      = string
  sensitive = true
}

variable "zone" {
  type = string
}

variable "region" {
  type = string
}

variable "state_bucket" {
  type        = string
  description = "Existing Object Storage bucket holding the OpenTofu state"
}

variable "state_key" {
  type    = string
  default = "strava-to-geovelo.tfstate"
}

variable "strava_client_id" {
  type      = string
  sensitive = true
}

variable "strava_client_secret" {
  type      = string
  sensitive = true
}

variable "geovelo_authentication" {
  type      = string
  sensitive = true
}

variable "geovelo_api_key" {
  type      = string
  sensitive = true
}

variable "strava_athlete_id" {
  type = string

  validation {
    condition     = can(regex("^[1-9][0-9]*$", var.strava_athlete_id))
    error_message = "Use the numeric athlete ID visible in your Strava profile URL"
  }
}

variable "webhook_path_secret" {
  type      = string
  sensitive = true

  validation {
    condition     = can(regex("^[A-Za-z0-9_-]{32,}$", var.webhook_path_secret))
    error_message = "Use at least 32 URL-safe characters, for example the output of: openssl rand -hex 32"
  }
}

variable "webhook_verify_token" {
  type      = string
  sensitive = true

  validation {
    condition     = can(regex("^[A-Za-z0-9_-]{32,}$", var.webhook_verify_token))
    error_message = "Use at least 32 URL-safe characters, for example the output of: openssl rand -hex 32"
  }
}
