terraform {
  required_version = ">= 1.14.3, < 2.0"
  required_providers {
    vercel = {
      source  = "vercel/vercel"
      version = "5.33.4"
    }
  }
}

variable "vercel_team_id" {
  type        = string
  description = "Vercel team that owns the demo project and the private Blob store."
}

variable "project_name" {
  type        = string
  description = "Vercel project name and default domain label."
  default     = "roadside-review-workbench"
}

variable "github_repository" {
  type        = string
  description = "GitHub owner and repository for automatic deployments."
  default     = "steve8659/roadside-review-workbench"
}

provider "vercel" {
  team = var.vercel_team_id
}

resource "vercel_project" "workbench" {
  name                                              = var.project_name
  node_version                                      = "24.x"
  build_command                                     = "npm run build"
  output_directory                                  = "public"
  automatically_expose_system_environment_variables = true

  git_repository = {
    type              = "github"
    repo              = var.github_repository
    production_branch = "main"
  }
}

resource "vercel_blob_store" "workspaces" {
  name   = "roadside-review-demo"
  access = "private"
  region = "iad1"
}

resource "vercel_blob_project_connection" "workspaces" {
  blob_store_id = vercel_blob_store.workspaces.id
  project_id    = vercel_project.workbench.id
  environments  = ["production", "preview"]
}

output "project_id" {
  value = vercel_project.workbench.id
}

output "blob_store_id" {
  value = vercel_blob_store.workspaces.id
}
