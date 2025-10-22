// Early environment setup for runtime libraries.
// Keep this file side-effect only and import it before any other modules.

// Silence BAML runtime traces unless explicitly overridden by the shell.
if (!process.env.BAML_LOG) {
  // options likely include: trace|debug|info|warn|error|fatal|none
  process.env.BAML_LOG = "error";
}

// In case the runtime supports disabling pretty logs or parsed echoing, keep minimal.
if (!process.env.BAML_PRETTY) {
  process.env.BAML_PRETTY = "0";
}

// Prefer non-interactive defaults for CI-like runs.
if (!process.env.BAML_INTERACTIVE) {
  process.env.BAML_INTERACTIVE = "0";
}

