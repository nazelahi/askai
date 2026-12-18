# AskAI Repository Audit

Date: December 16, 2026  
Scope: Full repository inspection of the Electron desktop AI agent.  
Method: Static inspection of `app/`, `scripts/`, `test/`, docs, package metadata, and existing project instructions. Runtime checks already performed during prior work: `npm run check` and `npm run smoke`.

## 1. Repository shape

- Application type: Electron desktop app with a compact command bar, tray icon, overlay, and optional HUD/core-only modes.
- Entry point: `app/main.js`.
- Renderer: `app/bar.js`, `app/bar.html`, `app/overlay.js`, `app/style.css`, `app/label.css`.
- Preload: `app/preload.js`.
- Native automation: `app/native.js` on macOS/Windows, `app/linux.js`, `app/wayland.js`, `app/gnome.js`.
- Provider layer: `app/main.js` selects from `app/realtime.js`, `app/gemini.js`, `app/codex.js`, `app/chat-completions.js`, `app/local-vision.js`, `app/minicpm.js`, `app/openrouter.js`, `app/vercel.js`, `app/trustedrouter.js`, `app/deepseek.js`, `app/custom` gateway support.
- Voice: `app/speech.js`, renderer audio worklet `app/audio.js`, microphone capture in `app/bar.js`.
- Automation: `app/commands.js`, `app/controls/guard.js`, `app/controls/map.js`, `app/controls/platform.js`, `app/controls/numbers.js`, `app/controls/review.*`.
- Workflows: `app/workflows.js`.
- Settings/config: `app/providers.js`, `app/main.js`, `app/login.js`, `app/updates.js`.
- Local services: `app/local-services.js`.
- Tests: `node:test` suite under `test/`; smoke tests under `scripts/`.

## 2. High-level architecture

The app has a main process that owns secrets, capture, automation, provider clients, and window lifecycle. The renderer owns microphone capture, display capture, and bar UI. Communication uses narrow IPC channels. Provider clients implement a common callback contract: `status`, `done`, `error`, `cancel`, `frame`, `act`, `observe`, `prepare`, and related hooks.

Desktop actions go through `validate()` in `app/commands.js`, then `runBatch()` and `execute()` in `app/main.js`. The `Guard` class handles control maps, approval, target rechecks, and unverified-action protection.

## 3. Security audit

### Strengths

- Context isolation and sandboxing remain enabled.
- Secrets stay in the main process and are removed from child environments.
- IPC channels are narrow and sender-checked in several handlers.
- Approval defaults to sensitive actions.
- Stop cancels pending work and restores shared state.
- Guard validates the whole batch and rechecks targets.
- Unchanged screenshot deduplication reduces repeated data sharing.

### Risks and weaknesses

- `app/main.js` is very large and mixes window management, provider wiring, automation, workflows, settings, and IPC. This raises change risk.
- Provider behavior differs by route. Interruption handling is not uniform; some providers rely on server events while others cancel locally.
- Live providers can continue generating after a local cancel unless their receive path ignores stale events.
- Screen sharing continues through silence for Gemini Live. Users must understand this privacy behavior.
- Workflows store templates in plain text in user data.
- Numbered control references are held in memory for up to 20 seconds.
- Custom gateway URLs are stored in plain text.
- Linux compositor paths depend on external tools (`grim`, `wl-copy`, AT-SPI, GNOME portal).
- Wayland local-only mode disables voice and model requests; this is a feature boundary, not a hidden fallback.

## 4. Performance audit

### Strengths

- Local scroll shortcut avoids model round trips.
- Early Whisper transcription starts during the pause.
- Screen frames are deduplicated within a turn.
- Gemini background capture backs off on unchanged frames.
- OpenAI Realtime samples the screen during speech with adaptive delay.
- Guard reuses control maps for unchanged frames.

### Bottlenecks

- `app/main.js` mixes many responsibilities and is hard to profile.
- Capture can take up to 25 seconds before timing out.
- Model turns can run up to 20 rounds.
- Some paths call `prepare()` and wait 55 ms before capture.
- Live video is limited to about one frame per second by Gemini.
- Large screenshots are resized, but capture and conversion still happen on the main path.
- Workflow replay depends on focus and timing; delays are hard-coded in places.

## 5. Cross-platform audit

### macOS

- Strongest path for native automation.
- Accessibility permission checks are present.
- Screen capture uses Electron desktopCapturer.
- Tray and overlay behavior is mature.

### Windows

- UI Automation is used through `app/controls/platform.js`.
- Windows typing has special batching and pause handling.
- Windows launch and Smart App Control verification is still listed as open in the roadmap.
- Some pointer alignment code is Windows-specific and complex.

### Linux

- GNOME Wayland uses the desktop portal.
- Hyprland/niri/Sway paths are experimental.
- X11 uses AT-SPI and external tools.
- Linux voice and capture behavior has more environment-specific failure modes.

## 6. Test and build audit

- Tests use CommonJS and `node:test`.
- `npm run check` runs Prettier and all tests.
- Smoke tests cover bar, settings, capture, workflows, and provider indicators.
- Live provider tests require explicit consent and real keys.
- `npm run smoke` passed after the latest change.
- `npm run check` passed after the latest change.
- Headless capture and approval tests exist.
- There is no broad end-to-end desktop input test in CI for real apps.

## 7. Current implementation status summary

- Core voice command path: implemented.
- Local Whisper: implemented.
- OpenAI Realtime: implemented and recently improved for local barge-in.
- Gemini Live: implemented; direct and OpenRouter routes differ.
- ChatGPT/Codex: implemented.
- OpenAI-compatible gateways: implemented.
- Local Ollama/Studio: implemented.
- MiniCPM: implemented.
- Workflows: implemented with replay protections.
- Control map and numbered navigation: implemented.
- Guard and approval: implemented.
- Updates: implemented.
- Packaging: implemented.

## 8. Main risks for Phase 2

- Avoid changing pause thresholds without updating tests.
- Keep provider-specific behavior explicit.
- Preserve approval defaults.
- Keep Stop working during every async path.
- Add regression tests for each behavior change.
- Do not weaken existing checks.

## 9. Recommended Phase 2 focus

Start with reliability of interruption and cancellation across all providers. Then improve turn-taking and latency with small, measured changes. Keep live provider tests opt-in.
EOF