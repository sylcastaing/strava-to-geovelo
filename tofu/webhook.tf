resource "scaleway_mnq_sqs" "main" {
  project_id = scaleway_account_project.project.id
}

resource "scaleway_mnq_sqs_credentials" "manage" {
  project_id = scaleway_mnq_sqs.main.project_id
  name       = "strava-to-geovelo-manage"

  permissions {
    can_manage  = true
    can_receive = false
    can_publish = false
  }
}

resource "scaleway_mnq_sqs_credentials" "publish" {
  project_id = scaleway_mnq_sqs.main.project_id
  name       = "strava-to-geovelo-publish"

  permissions {
    can_manage  = false
    can_receive = false
    can_publish = true
  }
}

resource "scaleway_mnq_sqs_queue" "dead_letter" {
  project_id      = scaleway_mnq_sqs.main.project_id
  name            = "strava-activities-dead-letter"
  sqs_endpoint    = scaleway_mnq_sqs.main.endpoint
  access_key      = scaleway_mnq_sqs_credentials.manage.access_key
  secret_key      = scaleway_mnq_sqs_credentials.manage.secret_key
  message_max_age = 1209600
}

resource "scaleway_mnq_sqs_queue" "main" {
  project_id   = scaleway_mnq_sqs.main.project_id
  name         = "strava-activities"
  sqs_endpoint = scaleway_mnq_sqs.main.endpoint
  access_key   = scaleway_mnq_sqs_credentials.manage.access_key
  secret_key   = scaleway_mnq_sqs_credentials.manage.secret_key

  # Must stay above the sync function timeout, otherwise a running sync is delivered twice
  visibility_timeout_seconds = 360

  dead_letter_queue {
    id                = scaleway_mnq_sqs_queue.dead_letter.id
    max_receive_count = 3
  }
}

resource "scaleway_function" "webhook" {
  namespace_id = scaleway_function_namespace.main.id
  name         = "webhook"
  runtime      = "node26"
  handler      = "index.webhookHandler"
  privacy      = "public"
  http_option  = "redirected"
  memory_limit = 512
  min_scale    = 0
  max_scale    = 2
  timeout      = 10
  zip_file     = data.archive_file.source_zip.output_path
  zip_hash     = filesha256(data.archive_file.source_zip.output_path)
  deploy       = true

  environment_variables = {
    STRAVA_ATHLETE_ID = var.strava_athlete_id
    QUEUE_URL         = scaleway_mnq_sqs_queue.main.url
    QUEUE_REGION      = var.region
  }
  secret_environment_variables = {
    WEBHOOK_PATH_SECRET     = var.webhook_path_secret
    WEBHOOK_VERIFY_TOKEN    = var.webhook_verify_token
    QUEUE_ACCESS_KEY_ID     = scaleway_mnq_sqs_credentials.publish.access_key
    QUEUE_SECRET_ACCESS_KEY = scaleway_mnq_sqs_credentials.publish.secret_key
  }
}

resource "scaleway_function" "strava_sync" {
  namespace_id = scaleway_function_namespace.main.id
  name         = "strava-sync"
  runtime      = "node26"
  handler      = "index.syncHandler"
  privacy      = "private"
  memory_limit = 512
  min_scale    = 0
  # One sync at a time: concurrent runs could push a ride twice or refresh the same Strava token
  max_scale = 1
  timeout   = 300
  zip_file  = data.archive_file.source_zip.output_path
  zip_hash  = filesha256(data.archive_file.source_zip.output_path)
  deploy    = true

  environment_variables        = local.sync_environment
  secret_environment_variables = local.sync_secrets
}

resource "scaleway_function_trigger" "strava_sync" {
  function_id = scaleway_function.strava_sync.id
  name        = "strava-activities"

  sqs {
    project_id = scaleway_mnq_sqs.main.project_id
    queue      = scaleway_mnq_sqs_queue.main.name
    region     = var.region
  }
}
