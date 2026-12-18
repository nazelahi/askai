# AskAI Architecture

## 1. Process model

AskAI is an Electron application.

- Main process: `app/main.js`.
- Renderer process: `app/bar.js` and `app/overlay.js`.
- Preload bridge: `app/preload.js`.
- Child process: Codex app server for ChatGPT subscription mode.

The main process owns secrets, provider clients, desktop automation, window lifecycle, and capture orchestration. The renderer owns microphone and display capture and renders the bar.

## 2. Main modules

### `app/main.js`

This is the central coordinator. It creates windows, registers IPC handlers, builds provider clients, runs actions, handles workflows, and manages stop/cancel. It is the largest file and the main architectural risk.

### `app/providers.js`

Loads and saves provider configuration. It validates provider-specific fields and handles credential storage through Electron `safeStorage`.

### Provider clients

Each provider implements a similar callback-based interface:

- `status(text)`
- `done(text)`
- `error(message)`
- `cancel()`
- `frame(background)`
- `act(steps, localOnly)`
- `observe(frame, share)`
- `prepare()`

This lets `app/main.js` treat providers uniformly while preserving provider-specific protocol behavior.

### `app/commands.js`

Defines the desktop action schema and validation. It also contains local command matching for built-in commands such as scroll, open, and press.

### `app/controls/guard.js`

Protects desktop input. It reads control maps, requests approval, rechecks targets, and detects unverified actions.

### `app/controls/map.js`

Converts accessibility snapshots into normalized control lists. It filters sensitive names and computes hint text.

### `app/workflows.js`

Saves, loads, and replays workflows. It protects against focus changes and repeated actions.

### `app/speech.js`

Implements voice activity detection, pause detection, early Whisper transcription, and partial transcript handling.

### `app/visibility.js`

Parks and restores the command bar during capture.

## 3. Voice path

1. Renderer captures microphone audio.
2. Renderer sends 20 ms PCM blocks to main through the `audio` IPC channel.
3. Main calls the active provider's `audio()` method.
4. Provider VAD or server VAD decides when speech starts and ends.
5. For local speech, `Speech` starts Whisper during the pause.
6. The provider asks for a frame and calls `observe()`.
7. The provider sends a request to its model or service.
8. Tool calls return to `act()` in main.
9. Guard validates and performs input.
10. Provider sends the next request or completes.

## 4. Interruption model

- `cancel()` in main increments an epoch, resets guard state, restores visibility, and notifies the renderer.
- Provider `interrupt()` cancels the active turn and calls `cancel()`.
- Local speech VAD calls `interrupt()` at speech onset.
- OpenAI Realtime also detects speech locally and cancels before the server event.
- Gemini direct now cancels locally on speech onset as well.
- Stop closes the provider and ends sharing.

## 5. Screen sharing model

- Screen capture happens on demand for commands.
- Live providers may sample the screen during listening.
- Gemini samples at about one frame per second and backs off on unchanged frames.
- OpenAI Realtime samples during speech with adaptive delay.
- Unchanged frames are replaced by a note that refers to the last image.
- The bar is parked during capture to avoid capturing itself.

## 6. Automation model

1. Validate the entire action batch.
2. Read the current screen and control map.
3. Recheck cancellation, focus, and target before each input.
4. Request approval when required.
5. Perform the input.
6. Verify the result.
7. Stop if the target changed, the user took control, or the action had no visible effect.

## 7. Extension points

Safe extension points:

- New providers behind the existing callback contract.
- New local commands in `app/commands.js`.
- New workflow steps that reuse `validate()` and guard checks.
- New settings in `app/providers.js` and the settings UI.
- New accessibility control readers in `app/controls/map.js`.

Risky extension points:

- Changing pause thresholds without updating tests.
- Bypassing guard checks.
- Adding provider fallbacks that switch data destinations.
- Changing capture lifecycle without testing Stop.

## 8. Security boundaries

- Renderer cannot approve actions.
- Secrets stay in main.
- IPC inputs are validated.
- Provider errors are sanitized.
- Stop works independently of provider state.
- Approval defaults are preserved across provider changes.

## 9. Known architectural debt

- `app/main.js` is too large.
- Provider interruption behavior still varies.
- Linux and Windows automation have platform-specific complexity.
- Live provider tests are opt-in.
- Some timing values are hard-coded.
EOF