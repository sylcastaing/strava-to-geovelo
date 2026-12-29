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

### Installation

1. Clone the repository

   ```bash
   git clone https://github.com/yourusername/strava-to-geovelo.git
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

# Lint code
npm run lint
```

### Strava credentials

**Important:** To run the application, you need to have a valid `credentials.json` file in your S3-compatible storage with Strava OAuth tokens. This file contains the OAuth tokens required for authenticating with Strava and accessing activity data.

See [Strava OAuth documentation](https://developers.strava.com/docs/getting-started/#oauth) for more details about the OAuth flow.

#### Generating Strava Credentials

The application will automatically refresh tokens when they expire, but you need to generate the initial credentials. You can use the helpers in `tests/e2e.test.ts` to do this:
Replace the `.skip` before trying to running it.

1. First, generate an authorization URL with `"print strava auth link"` test

2. Open the generated URL in your browser and authorize the application when prompted

3. After authorizing, you'll be redirected to `localhost:3000`. The page will show an error, but that's expected.
   - Look at the URL in your browser's address bar
   - Copy the `code` parameter value from the URL (e.g., `http://localhost:3000?state=&code=abcd1234...` → copy "abcd1234...")

4. Generate the credential file automatically by running the `"create strava credentialscreate strava credentials"` test after updated the `CODE` constant in this test/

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

The OpenTofu state is stored in an Object Storage bucket. Create it first, in the same region as `region`, and set its name in the `state_bucket` variable, for example in `tofu/terraform.tfvars`:

```hcl
state_bucket = "my-tofu-state"
```

To deploy using the provided Terraform configuration:

```bash
cd tofu
tofu init
tofu plan
tofu apply
```

You'll need to provide the required variables for Scaleway authentication and service configuration. See the `variables.tf` file for details.

### Strava webhook

Run `npm run build`, then set these variables before running `tofu apply`:

- `strava_athlete_id`: your Strava athlete ID, visible in your profile URL
- `webhook_path_secret` and `webhook_verify_token`: two different values generated with `openssl rand -hex 32`

Then register the webhook once. Strava calls the URL during this request, so the function must already be deployed. If a cold start makes it fail, run it again.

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

To run one of these functions locally, set `LOCAL_HANDLER` to `webhookHandler` or `syncHandler`.

## Environment Variables

Create a `.env` file in the root directory with the following variables:

### Strava API Configuration

- `STRAVA_CLIENT_ID`: Your Strava API application client ID
- `STRAVA_CLIENT_SECRET`: Your Strava API application client secret

See [this doc](https://developers.strava.com/docs/getting-started/#basic) for more information about strava api and application creation.

### Geovelo API Configuration

**Note:** This application does not use an official Geovelo API as none exists publicly. The implementation is based on reverse engineering the Geovelo public website. Constants were found using web developer tools on the Geovelo web application.

- `GEOVELO_AUTHENTIFICATION`: Base64 encoded string of your Geovelo login and password in the format `login;password`. You can generate this value by running the test `get geovelo authentication code` in `tests/e2e.test.ts`
- `GEOVELO_API_KEY`: Geovelo API key found via browser developer console (default: `0f8c781a-b4b4-4d19-b931-1e82f22e769f`)
- `GEOVELO_SOURCE`: Source identifier for Geovelo requests (default: `website`)

### Storage Configuration (S3/Scaleway)

- `STORAGE_ENDPOINT`: URL endpoint for your S3-compatible storage
- `STORAGE_REGION`: Region for your storage (e.g., fr-par)
- `STORAGE_ACCESS_KEY_ID`: Access key ID for your storage
- `STORAGE_SECRET_ACCESS_KEY`: Secret access key for your storage
- `STORAGE_CREDENTIAL_PATH`: Path where credentials will be stored (default: /credentials.json)

### Strava webhook Configuration

Only used by the `webhook` function:

- `STRAVA_ATHLETE_ID`: Events from any other athlete are ignored
- `WEBHOOK_PATH_SECRET`: Secret path of the webhook URL (32 characters minimum)
- `WEBHOOK_VERIFY_TOKEN`: Token sent back by Strava when the webhook is registered (32 characters minimum)
- `QUEUE_URL`, `QUEUE_REGION`, `QUEUE_ACCESS_KEY_ID`, `QUEUE_SECRET_ACCESS_KEY`: Queue receiving the activities to sync

## License

This project is licensed under the MIT License - see the LICENSE file for details.
