# Strava to Geovelo

An application to automate the transfer of rides (with GPX files) between [Strava](https://www.strava.com) and [Geovelo](https://geovelo.app) (a French app for cycling travel).

## Overview

This application receives a [Strava webhook](https://developers.strava.com/docs/webhooks/) when a new activity is created. Outdoor rides are turned into a GPX file and transferred to Geovelo.

## Features

- Automatic synchronization of activities from Strava to Geovelo
- Serverless deployment using cloud functions
- Secure credential storage using S3-compatible storage
- Duplicate protection: synced activity IDs are stored under `synced/` in the same bucket
- Direct integration with the Strava webhook events API

## Architecture

The application uses a serverless architecture:

1. Strava calls the public `webhook` function, which checks the event and publishes the activity ID to a Scaleway queue
2. The queue triggers the private `strava-sync` function
3. The application authenticates with Strava and ignores anything that is not an outdoor ride with GPS data
4. The GPX is built and uploaded to Geovelo
5. Credentials are securely stored in S3-compatible storage

Messages that keep failing end up in the `strava-activities-dead-letter` queue, kept for 14 days. Nothing alerts you or replays them: check this queue when a ride is missing.

## Setup

### Prerequisites

- Node.js 26.15.1 for local development (see `.nvmrc`)
- Strava API credentials (Client ID and Secret)
- Geovelo account
- S3-compatible storage (like Scaleway Object Storage)
- OpenTofu 1.8 or later, installed by [mise](https://mise.jdx.dev) with `mise install`

### Setup order

1. [Install](#installation) the dependencies
2. [Deploy](#deployment) the infrastructure, which creates the storage bucket
3. Fill in `.env` with the [environment variables](#environment-variables)
4. [Generate the Strava credentials](#strava-credentials)
5. [Register the Strava webhook](#strava-webhook)

### Installation

1. Clone the repository

   ```bash
   git clone https://github.com/sylcastaing/strava-to-geovelo.git
   cd strava-to-geovelo
   ```

2. Install dependencies

   ```bash
   npm install
   ```

3. Create a `.env` file based on the provided `.env.example`

   ```bash
   cp .env.example .env
   ```

4. Fill in your environment variables in the `.env` file

### Development

```bash
# Run in development mode with auto-reload
npm run dev

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Check types
npm run tsc

# Lint code
npm run lint
```

`npm run dev` serves one function on port 8080. Set `LOCAL_HANDLER` to `webhookHandler` (default) or `syncHandler` to choose it.

### Strava credentials

**Important:** To run the application, you need to have a valid `credentials.json` file in your S3-compatible storage with Strava OAuth tokens. This file contains the OAuth tokens required for authenticating with Strava and accessing activity data.

See [Strava OAuth documentation](https://developers.strava.com/docs/getting-started/#oauth) for more details about the OAuth flow.

#### Generating Strava Credentials

The application will automatically refresh tokens when they expire, but you need to generate the initial credentials. You can use the helpers in `tests/e2e.test.ts` to do this:
These tests read `.env`, and `STORAGE_ENDPOINT` must be filled in for all of them. Remove the `.skip` of a test before running it.

In your [Strava API application](https://www.strava.com/settings/api), set "Authorization Callback Domain" to `localhost`.

1. First, generate an authorization URL with `"print strava auth link"` test

2. Open the generated URL in your browser and authorize the application when prompted

3. After authorizing, you'll be redirected to `localhost:3000`. The page will show an error, but that's expected.
   - Look at the URL in your browser's address bar
   - Copy the `code` parameter value from the URL (e.g., `http://localhost:3000?state=&code=abcd1234...` → copy "abcd1234...")

4. Generate the credential file automatically by running the `"create strava credentials"` test, after updating the `CODE` constant in this test

This process will create and store the OAuth credentials in your configured S3 storage at the path specified by `STORAGE_CREDENTIAL_PATH`. The tokens will be automatically refreshed when they expire, so you only need to do this setup once.

### Building

```bash
npm run build
```

## Deployment

The application can be deployed to a cloud provider with:

- A public function to receive Strava webhook calls and a private one to sync rides
- A queue between the two functions
- S3-compatible storage to securely store Strava OAuth credentials

### Terraform/OpenTofu Configuration

A ready-to-use Terraform/OpenTofu configuration is available in the `tofu` directory. This configuration is specifically designed for [Scaleway](https://www.scaleway.com) infrastructure and sets up:

- A Scaleway project for the application
- An Object Storage bucket for storing credentials
- IAM policies and API keys for secure access
- A queue with its dead letter queue
- The two serverless functions and the queue trigger

#### Variables

Copy the example file, then fill it in. It documents where to find each value:

```bash
cp tofu/terraform.tfvars.example tofu/terraform.tfvars
```

`terraform.tfvars` holds secrets and is ignored by git.

The bucket names must be unique across Scaleway: change `strava-to-geovelo` in `tofu/main.tf` if it is already taken.

#### State

The OpenTofu state is stored in an Object Storage bucket. Create it first, in the same region as `region`, and set its name in `state_bucket`.

The state backend does not read `access_key` and `secret_key` from `terraform.tfvars`. Export them in your shell:

```bash
export AWS_ACCESS_KEY_ID=<access_key>
export AWS_SECRET_ACCESS_KEY=<secret_key>
```

#### Apply

```bash
npm run build
cd tofu
tofu init
tofu plan
tofu apply
```

### Strava webhook

Register the webhook once. Strava calls the URL during this request, so the function must already be deployed. If a cold start makes it fail, run it again.

Export `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `WEBHOOK_PATH_SECRET` and `WEBHOOK_VERIFY_TOKEN` in your shell first, with the same values as the OpenTofu variables. `<webhook_domain>` is the `webhook_domain` output.

```bash
curl -X POST https://www.strava.com/api/v3/push_subscriptions \
  -F client_id=$STRAVA_CLIENT_ID \
  -F client_secret=$STRAVA_CLIENT_SECRET \
  -F callback_url=https://<webhook_domain>/$WEBHOOK_PATH_SECRET \
  -F verify_token=$WEBHOOK_VERIFY_TOKEN
```

An application has a single subscription. To view it, or delete it before changing the URL:

```bash
curl -G https://www.strava.com/api/v3/push_subscriptions \
  -d client_id=$STRAVA_CLIENT_ID -d client_secret=$STRAVA_CLIENT_SECRET

curl -X DELETE "https://www.strava.com/api/v3/push_subscriptions/<id>?client_id=$STRAVA_CLIENT_ID&client_secret=$STRAVA_CLIENT_SECRET"
```

## Environment Variables

Create a `.env` file in the root directory with the following variables. All of them are required, except the webhook ones when you do not run the `webhook` function. `.env.example` provides the usual values of some of them.

### Strava API Configuration

- `STRAVA_CLIENT_ID`: Your Strava API application client ID
- `STRAVA_CLIENT_SECRET`: Your Strava API application client secret

See [this doc](https://developers.strava.com/docs/getting-started/#basic) for more information about strava api and application creation.

### Geovelo API Configuration

**Note:** This application does not use an official Geovelo API as none exists publicly. The implementation is based on reverse engineering the Geovelo public website. Constants were found using web developer tools on the Geovelo web application.

- `GEOVELO_AUTHENTIFICATION`: Base64 encoded string of your Geovelo login and password in the format `login;password`. You can generate this value with `printf '%s' 'login;password' | base64`
- `GEOVELO_API_KEY`: Geovelo API key found via browser developer console (usually `0f8c781a-b4b4-4d19-b931-1e82f22e769f`)
- `GEOVELO_SOURCE`: Source identifier for Geovelo requests (usually `website`)

### Storage Configuration (S3/Scaleway)

- `STORAGE_ENDPOINT`: URL of the bucket, including its name, for example `https://strava-to-geovelo.s3.fr-par.scw.cloud`
- `STORAGE_REGION`: Region for your storage (e.g., fr-par)
- `STORAGE_ACCESS_KEY_ID`: Access key ID of an API key that can read and write objects in this bucket
- `STORAGE_SECRET_ACCESS_KEY`: Secret access key for your storage
- `STORAGE_CREDENTIAL_PATH`: Path where credentials will be stored (usually `/credentials.json`)

### Strava webhook Configuration

Only used by the `webhook` function:

- `STRAVA_ATHLETE_ID`: Events from any other athlete are ignored
- `WEBHOOK_PATH_SECRET`: Secret path of the webhook URL (32 characters minimum)
- `WEBHOOK_VERIFY_TOKEN`: Token sent back by Strava when the webhook is registered (32 characters minimum)
- `QUEUE_URL`, `QUEUE_REGION`, `QUEUE_ACCESS_KEY_ID`, `QUEUE_SECRET_ACCESS_KEY`: Queue receiving the activities to sync

## License

This project is licensed under the MIT License - see the LICENSE file for details.
