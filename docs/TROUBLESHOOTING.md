# Troubleshooting

## A tool still shows old parameters

Reload the affected service and inspect its input definition. Reconnect clients that cache tools. HTTP backends need their own process restart after source changes.

## A reload fails

Check the service ID, command, working directory and startup requirements locally. An exclusive backend may reject a second instance. Preserve the old instance until a safe handoff is possible.
