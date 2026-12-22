# Infrastructure

Terraform describes the Vercel project, automatic GitHub deployments, private Blob storage and the project-to-store connection. The demo project uses region `iad1` for Blob storage and Node.js 24 for the API.

For a new environment, set `TF_VAR_vercel_team_id` and authenticate with a Vercel access token in `VERCEL_API_TOKEN`. Install the Vercel GitHub app for the target repository. Initialize Terraform, examine the plan, then apply from the intended environment.

For an existing environment, import the project, store and connection into state using the matching Vercel resource IDs before applying changes. Keep Terraform state and credentials out of Git. The provider manages the storage connection. Vercel runtime environment variables supply Blob authorization to the API.
