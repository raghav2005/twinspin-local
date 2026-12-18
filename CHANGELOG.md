# Twinspin Local 0.6.1 · Schedules, Shortcuts and Docker

This patch waits for the local HTTP listener before testing Docker startup.

On Schedule, change Save as to create a separate job, then enable it. A clock time overrides intervals. The worker uses local time. Startup and wake triggers are additional runs. A gap over 90 seconds counts as wake. Automatic runs wait through quiet hours. Manual Run now bypasses quiet hours. The approval inbox keeps the latest pending results for each job. Review now rescans before approval. Enable macOS notifications to request local alerts including expiring credentials.

For Apple Shortcuts, create a key in Schedule on the host. In Get Contents of URL use POST to http://127.0.0.1:4783/api/shortcut/run with a JSON text field named name set to Main or another saved job. Set Authorization to Bearer followed by a space and the key. On iPhone use the private HTTPS listener in the setup guide. The key can trigger enabled jobs only. Revoke it in Schedule.

For Docker, clone this tag and run `docker compose up -d --build` then `docker compose exec twinspin node runtime/cli.js pair`. Visit the usual local URL. The named volume holds private state. Bind only to loopback, or forward it via an SSH tunnel. Set TZ before starting for local time. Desktop notifications require a native Mac worker. Stop with `docker compose down` and keep the volume.

[Full guide](https://github.com/raghav2005/twinspin-local/blob/v0.6.1/docs/GUIDE.md) · [Setup](https://github.com/raghav2005/twinspin-local/blob/v0.6.1/docs/LOCAL.md)
