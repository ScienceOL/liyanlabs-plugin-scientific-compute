---
name: scientific-compute-setup
description: Configure and verify the Launch Scientific Compute plugin on the selected online Desktop.
---

# Configure Launch Scientific Compute

Use the installation and device in the current setup context. The selected
online Desktop or Runner connects to the configured Launch server.

1. Call `plugin_setup` with `action: "status"`, this installation ID and the
   user's `language` (`zh`, `en` or `ja`). If it is disabled or the device is
   offline, explain how to restore that installation and device.
2. If status returns `questions`, pass the exact array unchanged to
   `ask_user_question` as the only tool call. Apply the user's authenticated
   answers with `action: "configure"` and the current revision.
3. If a connection is required, call `plugin_setup` with `action: "connect"`
   and the current revision. On the selected Desktop, the user enters the
   target Launch server's canonical HTTPS origin (`backend_url`) and confirms
   explicit one-time consent to forward their LiyanLabs account identity and
   groups in short-lived signed request grants. Keep all field values in that
   native window.
4. Query `action: "wait_connection"` with the returned `connection.action_id`.
   Follow `connection.next_action` while the operation is active and obtain
   fresh status when it completes.
5. Once the profile is saved, run `action: "reconcile"` with the current
   revision and report whether configuration and provider readiness succeeded.

Use the separate `scientific-compute-usage` Skill for job submission, status,
cancellation and confidence artifact queries.
