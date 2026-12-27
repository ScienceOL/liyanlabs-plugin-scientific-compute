# LiyanLabs Scientific Compute Plugin

`com.liyanlabs.scientific-compute` is the official standalone LiyanLabs native
plugin that connects the selected online Desktop or Runner to a configured
Launch server for AlphaFold 2 structure prediction jobs.

## Capabilities

- **Local provider (`scientific-compute`)**: Zero-dependency Go MCP stdio
  provider (`cmd/liyanlabs-plugin-scientific-compute`) using `device_local`
  device profiles (`configuration.json` with `backend_url`) and short-lived
  signed Launch request grants.
- **Client modules (`web` and `native`)**: Interactive Launch Scientific Compute
  Capsule panel showing identity, writable workspaces, idle cluster compute,
  filterable jobs, on-demand pLDDT confidence inspection, and host-confirmed
  cancellation.
- **Skills**: `scientific-compute-setup` and `scientific-compute-usage`.

| Tool | Arguments | Behavior |
| --- | --- | --- |
| `scientific_compute.get_overview` | `{}` | Read Launch identity, writable workspaces, compute, models, and job counts |
| `scientific_compute.list_jobs` | `{}` | List up to 50 recent Launch jobs |
| `scientific_compute.submit_job` | `{"sequence":"<FASTA or 16–400 standard residues>"}` | Submit one AlphaFold 2 job (external write, always requires approval) |
| `scientific_compute.get_job` | `{"job_id":"<UUID>"}` | Inspect job status, artifacts, mean pLDDT, and cleanup |
| `scientific_compute.cancel_job` | `{"job_id":"<UUID>"}` | Request cancellation of a job (external write, always requires approval) |
| `scientific_compute.download_artifact` | `{"job_id":"<UUID>","artifact_id":"confidence.json"}` | Read validated numerical pLDDT scores |

## Development & Verification

```sh
# Go provider
gofmt -l .
go vet ./...
go test -race -count=1 ./...

# Client modules
npm ci
npm run typecheck
npm test
npm run build:client
npm run verify:bundle

# Packaging & admission script
python -m unittest discover -s scripts -p "test_*.py" -v

# Stage all four desktop targets
node build.mjs --all --skip-pack
```

## Release & Catalog Admission

Pushing a tag matching `v<version>` or `plugin-v<version>` (aligned with
`plugin.json`) or running the `Plugin Release` workflow packages all four
Desktop targets (`darwin-arm64`, `darwin-x64`, `linux-x64`, `windows-x64`),
uploads immutable archives and manifests to release storage, signs a
`liyanlabs.plugin-catalog-admission/1` document with Ed25519, and publishes it
to the target LiyanLabs catalog API.

Required GitHub environment configuration (`plugin-catalog-test`, `uat`,
`production`):

- Variables: `PLUGIN_RELEASE_BASE_URL` (for example
  `https://storage.liyanlabs.com/liyanlabs-downloads/releases/plugins/scientific-compute`),
  `PLUGIN_RELEASE_SIGNING_KEY_ID`, `PLUGIN_CATALOG_API_ORIGIN`
- Secrets: `RUSTFS_RELEASE_ACCESS_KEY`, `RUSTFS_RELEASE_SECRET_KEY`,
  `PLUGIN_RELEASE_SIGNING_SEED`, `PLUGIN_CATALOG_ADMIN_SECRET`

The package artwork is first-party LiyanLabs vector and raster art:
`assets/icon.svg` is the 320 × 320 editable master and `assets/icon.png` is the
256 × 256 transparent PNG package resource.
