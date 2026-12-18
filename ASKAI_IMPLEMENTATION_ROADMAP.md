# AskAI Implementation Roadmap

## Phase 2 recommendation

Start with P0 and P1 reliability work. Keep existing provider architecture. Add regression tests for every behavior change. Do not change pause thresholds or approval defaults without a clear reason.

## P0 — Critical security or data-loss problems

### P0-1: Keep Stop effective during every async path

- Files: `app/main.js`, `app/controls/guard.js`, provider clients.
- Root cause: Some async operations can outlive a cancel if they do not check the epoch or signal.
- Solution: Ensure every long operation checks `token !== epoch` or `signal.aborted`.
- Dependencies: Existing guard and epoch model.
- Risks: Missed checks can leave input running.
- Tests: Add cancellation tests for each new async path.

### P0-2: Prevent stale provider events from acting after interruption

- Files: `app/realtime.js`, `app/gemini.js`, `app/codex.js`, `app/chat-completions.js`, `app/local-vision.js`.
- Root cause: Providers receive late socket or stream events after a turn is cancelled.
- Solution: Guard all event handlers with generation and turn identity checks.
- Dependencies: Provider-specific protocol handling.
- Risks: Overly strict checks can drop valid events.
- Tests: Add late-event regression tests.

### P0-3: Preserve approval defaults across changes

- Files: `app/providers.js`, `app/controls/guard.js`.
- Root cause: Provider or API root changes can reset review mode; users may not notice.
- Solution: Keep reset behavior and clear UI notices.
- Dependencies: Settings save flow.
- Risks: Confusing notices if wording is unclear.
- Tests: Existing provider tests cover resets.

## P1 — Core functionality and reliability

### P1-1: Unify interruption handling across providers

- Files: `app/realtime.js`, `app/gemini.js`, `app/codex.js`, `app/chat-completions.js`, `app/local-vision.js`, `app/speech.js`.
- Root cause: Each provider cancels differently; some rely on server events.
- Solution: Define a common interrupt contract and apply it consistently.
- Dependencies: Provider callback contract.
- Risks: Protocol-specific edge cases.
- Tests: Add provider-specific barge and cancel tests.

### P1-2: Reduce `app/main.js` size and responsibility

- Files: `app/main.js`.
- Root cause: One file owns windows, IPC, providers, automation, workflows, and settings.
- Solution: Extract provider wiring, IPC registration, and window lifecycle into separate modules without changing behavior.
- Dependencies: Careful refactor with tests.
- Risks: Regressions in integration.
- Tests: Run full `npm run check` and `npm run smoke`.

### P1-3: Stabilize Linux desktop automation

- Files: `app/linux.js`, `app/wayland.js`, `app/gnome.js`, `app/controls/platform.js`.
- Root cause: External tools and compositor-specific paths create environment failures.
- Solution: Add capability checks, clear errors, and fallback messages.
- Dependencies: Platform tools.
- Risks: More branches to maintain.
- Tests: Headless and environment tests.

### P1-4: Verify Windows launch and Smart App Control

- Files: `package.json`, `scripts/verify-windows.ps1`, `scripts/test-windows-launch.ps1`.
- Root cause: Roadmap lists this as open.
- Solution: Run signed and unsigned packages on Windows 11 with Smart App Control enabled.
- Dependencies: Windows test environment.
- Risks: Packaging or signing issues.
- Tests: Manual launch verification.

## P2 — Intelligence and usability

### P2-1: Improve conversational turn-taking

- Files: `app/speech.js`, provider clients.
- Root cause: Pause thresholds and partial transcript timing affect natural flow.
- Solution: Make small, measured changes and update tests.
- Dependencies: Speech tests.
- Risks: Cutting off speech or adding latency.
- Tests: `test/early-transcription.test.js`.

### P2-2: Improve lower-latency screen updates

- Files: `app/gemini.js`, `app/realtime.js`, `app/controls/guard.js`.
- Root cause: Capture and control-map work can delay actions.
- Solution: Reuse unchanged frames and back off when the screen is still.
- Dependencies: Frame hashing.
- Risks: Stale control maps.
- Tests: Frame and guard tests.

### P2-3: Better partial transcript UX

- Files: `app/speech.js`, `app/bar.js`.
- Root cause: Partial text can be noisy or stale.
- Solution: Clear stale partials and limit updates.
- Dependencies: Bar preview tests.
- Risks: Less frequent feedback.
- Tests: `test/bar-preview.test.js`.

## P3 — Advanced capabilities

### P3-1: Richer workflow authoring

- Files: `app/workflows.js`, `app/main.js`.
- Root cause: Workflows are saved templates with limited editing.
- Solution: Add safer editing and validation without changing replay protections.
- Dependencies: Workflow tests.
- Risks: Replay safety regressions.
- Tests: `test/workflows.test.js`.

### P3-2: Better local model support

- Files: `app/local-vision.js`, `app/local-services.js`.
- Root cause: Local models vary in speed and reliability.
- Solution: Improve model checks and timeout handling.
- Dependencies: Local server APIs.
- Risks: False positives in model validation.
- Tests: `test/local.test.js`.

### P3-3: Improved control understanding

- Files: `app/controls/map.js`, `app/pointing.js`.
- Root cause: Control maps depend on platform accessibility APIs.
- Solution: Add fallbacks and better target matching.
- Dependencies: Platform APIs.
- Risks: Wrong target selection.
- Tests: `test/control-guard.test.js`.

## P4 — Experimental features

### P4-1: Multi-display and compositor expansion

- Files: `app/main.js`, `app/linux.js`, `app/wayland.js`.
- Root cause: Primary display and experimental compositors limit use.
- Solution: Add explicit multi-display support after current paths are stable.
- Dependencies: Capture and input APIs.
- Risks: Large scope.
- Tests: Smoke and platform tests.

### P4-2: Deeper automation planning

- Files: `app/commands.js`, `app/workflows.js`, provider clients.
- Root cause: The app executes bounded batches and needs model guidance.
- Solution: Keep bounded batches and add better planning prompts.
- Dependencies: Provider behavior.
- Risks: Longer turns and safety concerns.
- Tests: Action validation tests.

## Testing requirements for all phases

- Run `node --test test/<name>.test.js` for touched areas.
- Run `npm run check` after code changes.
- Run `npm run smoke` for desktop, renderer, or IPC changes.
- Run live provider tests only with explicit consent.
- Add regression tests for each changed behavior.
EOF