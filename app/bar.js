const $ = (id) => document.getElementById(id);
const input = $("prompt");
const defaultPrompt = input.placeholder;
let wording;
let spoken = "";
let hint = defaultPrompt;
function preview(text) {
  spoken = text;
  input.placeholder = spoken || hint;
}
function applyLanguage(settings) {
  const entry = settings.languages.find((l) => l.id === settings.language);
  wording = entry?.status;
  input.lang = $("answer").lang = entry?.id || "";
  hint =
    entry?.examples && entry.id !== "en"
      ? "“" + entry.examples[0] + "”"
      : tr(defaultPrompt);
  preview(spoken);
  refresh();
}
let voice = false,
  audioReady = false,
  busy = false,
  stream,
  context,
  audioTimer,
  recorder,
  display,
  opening,
  displayVersion = 0,
  version = 0,
  speechContext,
  speechSources = [],
  speechNext = 0,
  speechPlaying = false;
const video = document.createElement("video");
video.muted = true;
const panel = document.querySelector("main");
function resizeBar() {
  const style = getComputedStyle(panel);
  const settings = $("settings");
  let height =
    panel.offsetHeight +
    parseFloat(style.marginTop) +
    parseFloat(style.marginBottom);
  if (!settings.hidden) {
    // Ask for the full page even when it is squeezed into the compact window.
    const limit = parseFloat(getComputedStyle(settings).maxHeight);
    height += Math.min(settings.scrollHeight, limit) - settings.offsetHeight;
  }
  const core = panel.classList.contains("core-only") && settings.hidden;
  const bubble = !$("response").hidden || !$("approval").hidden;
  sky.send(
    "resize",
    height,
    !settings.hidden,
    core ? (bubble ? 320 : 104) : undefined,
  );
}
const barObserver = new ResizeObserver(resizeBar);
barObserver.observe(panel);
// Switching tabs can change the content height without resizing the panel.
for (const child of $("settings").children) barObserver.observe(child);

// The live state already has a dedicated line. Avoid opening an answer
// panel for a second copy of "Listening" on every quiet turn.
let listeningMessage = false;
function syncResponse() {
  $("response").hidden =
    !$("approval").hidden ||
    !$("answer").textContent ||
    (listeningMessage && voice && !$("identity").hidden);
}
function voiceStatus() {
  if (prefs?.liveModels?.[prefs.provider] || prefs?.provider === "minicpm")
    return tr("Sharing mic + screen");
  if (!audioReady) return tr("Starting mic…");
  return wording?.listening || tr("Listening");
}
function refresh() {
  const text = !!input.value.trim();
  $("go").hidden = !!prefs?.wayland && !text;
  $("go").classList.toggle("text", text);
  $("go").classList.toggle("voice", voice);
  $("go").title = text
    ? tr("Run command")
    : voice
      ? tr("End voice")
      : tr("Start voice");
  $("go").setAttribute("aria-label", $("go").title);
  $("stop").hidden = !busy && !voice;
  $("state").textContent = voice
    ? voiceStatus()
    : busy
      ? wording?.working || tr("Working")
      : "";
  $("identity").classList.toggle("listening", voice);
  panel.classList.toggle("listening", voice);
  panel.classList.toggle("working", busy && !voice);
  panel.classList.toggle("core-only", prefs?.displayMode === "core");
  const brand = $("brand");
  brand.title = busy || voice ? tr("Stop") : tr("Start voice");
  brand.setAttribute("aria-label", brand.title);
  syncResponse();
}
function showApprovalReset(requested, saved) {
  if (requested !== "all" && saved === "all")
    status(
      tr(
        "Connection changed. Action approval was reset to {mode}. You can change it in Settings.",
        { mode: $("reviewMode").selectedOptions[0].textContent.trim() },
      ),
    );
}
let whisperAttempt = 0;
function status(text, whisperHelp = false) {
  whisperAttempt++;
  $("whisperHelp").hidden = !whisperHelp;
  $("whisperCheck").disabled = false;
  const answer = $("answer");
  const { scrollTop, scrollHeight, clientHeight, textContent } = answer;
  const atBottom = scrollHeight - clientHeight - scrollTop <= 1;
  listeningMessage = text === "Listening…" || text === tr("Listening…");
  answer.textContent =
    wording && text === "Listening…"
      ? wording.listening + "…"
      : wording && text === "Done"
        ? wording.done
        : text;
  syncResponse();
  // Keep the reader's place only while the same reply is growing or finishing.
  answer.scrollTop =
    !atBottom && answer.textContent.startsWith(textContent)
      ? scrollTop
      : answer.scrollHeight;
}
function fail(e) {
  status(
    tr(e.message.replace(/^Error invoking remote method '[^']+': Error: /, "")),
  );
}
input.oninput = () => {
  refresh();
  if (!prefs?.wayland && input.value.length === 1 && $("settings").hidden)
    sky.send("warm");
};
$("dismiss").onclick = () => status("");
$("whisperGuide").onclick = async () => {
  const attempt = whisperAttempt;
  try {
    await sky.invoke("localGuide", "whisper");
  } catch (error) {
    if (attempt === whisperAttempt) fail(error);
  }
};
$("whisperCheck").onclick = async () => {
  status(tr("Checking local Whisper…"), true);
  $("whisperCheck").disabled = true;
  const attempt = whisperAttempt;
  try {
    const problem = await sky.invoke("checkWhisper");
    if (attempt !== whisperAttempt) return;
    if (problem) status(problem, true);
    else status(tr("Whisper ready. Press the microphone to start."));
  } catch (error) {
    if (attempt === whisperAttempt) fail(error);
  }
};
function release() {
  version++;
  stopStream();
}
function releaseDisplay() {
  displayVersion++;
  if (recorder?.state === "recording") recorder.stop();
  display?.getTracks().forEach((t) => t.stop());
  display = null;
  video.srcObject = null;
  frameCanvas.width = 0;
  opening = null;
}
function reportSpeech(playing) {
  if (speechPlaying === playing) return;
  speechPlaying = playing;
  sky.send("speech", playing);
}
function stopSpeech() {
  for (const source of speechSources) {
    try {
      source.stop();
    } catch {}
  }
  speechSources = [];
  speechNext = 0;
  reportSpeech(false);
}
function playSpeech(data) {
  if (typeof data !== "string" || !data) return;
  let binary;
  try {
    binary = atob(data);
  } catch {
    return;
  }
  if (binary.length < 2) return;
  if (!speechContext || speechContext.state === "closed")
    speechContext = new AudioContext({ sampleRate: 24000 });
  const samples = Math.floor(binary.length / 2);
  const buffer = speechContext.createBuffer(1, samples, 24000);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < samples; i++) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    let value = (hi << 8) | lo;
    if (value >= 0x8000) value -= 0x10000;
    channel[i] = value / 32768;
  }
  const source = speechContext.createBufferSource();
  source.buffer = buffer;
  source.connect(speechContext.destination);
  const now = speechContext.currentTime;
  if (speechNext < now) speechNext = now;
  source.start(speechNext);
  speechNext += buffer.duration;
  speechSources.push(source);
  reportSpeech(true);
  source.onended = () => {
    speechSources = speechSources.filter((item) => item !== source);
    if (!speechSources.length) reportSpeech(false);
  };
  if (speechContext.state === "suspended")
    speechContext.resume().catch(() => {});
}
function reset() {
  release();
  stopSpeech();
  if (speechContext && speechContext.state !== "closed")
    speechContext.close().catch(() => {});
  speechContext = null;
  clearTimeout(audioTimer);
  context?.close();
  context = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  voice = audioReady = busy = false;
  $("approval").hidden = true;
  preview("");
  refresh();
}
async function startVoice(automatic) {
  stopSpeech();
  const v = version;
  const session = await sky.invoke("voice", automatic);
  if (v !== version || !session) return;
  voice = true;
  refresh();
  const enhanced = prefs?.noiseSuppression !== false;
  const mic = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: enhanced,
      noiseSuppression: enhanced,
      autoGainControl: enhanced,
    },
  });
  if (v !== version) {
    mic.getTracks().forEach((t) => t.stop());
    return;
  }
  stream = mic;
  function audioFailed() {
    if (v !== version) return;
    sky.send("stop", "microphone");
    // Drop queued audio and release capture before the main process replies.
    reset();
  }
  const track = mic.getAudioTracks()[0];
  if (!track || track.readyState === "ended") return audioFailed();
  track.onended = audioFailed;
  // Even complete silence produces a block every 20 ms. Start the deadline
  // after permission is granted, and avoid scheduling a timer per block.
  let lastBlock = performance.now();
  function checkAudio() {
    if (v !== version) return;
    const remaining = 5000 - (performance.now() - lastBlock);
    if (remaining <= 0) return audioFailed();
    audioTimer = setTimeout(checkAudio, remaining);
  }
  checkAudio();
  const rate = session.rate || 24000;
  context = new AudioContext({ sampleRate: rate });
  await context.audioWorklet.addModule("audio.js");
  if (v !== version) return;
  const processor = new AudioWorkletNode(context, "pcm");
  processor.onprocessorerror = audioFailed;
  processor.port.onmessage = ({ data }) => {
    if (!voice || v !== version) return;
    if (data?.byteLength !== rate / 25) return audioFailed();
    lastBlock = performance.now();
    if (!audioReady) {
      audioReady = true;
      refresh();
    }
    sky.send("audio", data);
  };
  context
    .createMediaStreamSource(stream)
    .connect(processor)
    .connect(context.destination);
  await context.resume();
  if (v === version && session.capture) await capture();
}
$("command").onsubmit = async (e) => {
  e.preventDefault();
  if (!$("settings").hidden) return;
  if (input.value.trim()) {
    preview("");
    sky.send("command", input.value);
    input.value = "";
    refresh();
  } else if (prefs?.wayland) return;
  else if (voice) sky.send("stop");
  else await beginVoice();
};
// A second press while voice is still connecting would open another
// microphone that Stop never releases.
let starting;
async function beginVoice(automatic = false) {
  if (starting === version) return;
  const requested = (starting = version);
  try {
    if (!prefs?.onboarded) {
      await openSettings();
      return;
    }
    await startVoice(automatic);
  } catch (e) {
    // Stop can close the AudioContext while addModule is still loading.
    // A cancelled start must never shut down the next recording.
    if (requested !== version) return;
    sky.send("stop");
    setTimeout(() => fail(e), 60);
  } finally {
    if (starting === requested) starting = undefined;
  }
}
$("stop").onclick = () => sky.send("stop");
function toggleTalk() {
  if (!$("settings").hidden) return;
  if (busy || voice) sky.send("stop");
  else beginVoice();
}
$("brand").onclick = toggleTalk;
$("brand").oncontextmenu = (e) => {
  e.preventDefault();
  if (!$("settings").hidden) return;
  openSettings();
};
$("brand").onkeydown = (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    toggleTalk();
  }
};
document.onkeydown = (e) => {
  if (e.isComposing) return;
  if (e.key === "Escape") {
    if (!$("settings").hidden) $("back").click();
    else sky.send("hide");
  }
};
function capture() {
  if (opening) return opening;
  const v = displayVersion;
  opening = (async () => {
    const s = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 24 },
      audio: false,
    });
    if (v !== displayVersion) {
      s.getTracks().forEach((t) => t.stop());
      throw Error("Cancelled");
    }
    display = s;
    s.getVideoTracks()[0].onended = () => {
      if (s === display) sky.send("stop");
    };
    video.srcObject = s;
    await video.play();
  })();
  return opening;
}
const frameCanvas = document.createElement("canvas");
let streamTimer = null,
  streamToken = 0,
  streamStarting = false;
async function startStream(sourceId) {
  if (streamTimer || streamStarting) return;
  const token = ++streamToken;
  const v = displayVersion;
  streamStarting = true;
  try {
    if (sourceId) {
      const s = await navigator.mediaDevices.getUserMedia({
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: sourceId,
          },
        },
        audio: false,
      });
      if (token !== streamToken || v !== displayVersion) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      displayVersion++;
      display = s;
      const track = s.getVideoTracks()[0];
      if (track)
        track.onended = () => {
          if (s === display) stopStream();
        };
      video.srcObject = s;
      await video.play();
      if (token !== streamToken || v + 1 !== displayVersion || display !== s) {
        if (display === s) releaseDisplay();
        return;
      }
    } else {
      await capture();
      if (token !== streamToken || v !== displayVersion) return;
    }
  } catch {
    if (token === streamToken) releaseDisplay();
    return;
  } finally {
    if (token === streamToken) streamStarting = false;
  }
  if (token !== streamToken) return;
  streamTimer = setInterval(() => {
    if (!display || !video?.srcObject) return;
    const { videoWidth: w, videoHeight: h } = video;
    if (!w || !h) return;
    const scale = Math.min(1, 1440 / Math.max(w, h));
    const width = Math.max(1, Math.round(w * scale));
    const height = Math.max(1, Math.round(h * scale));
    if (frameCanvas.width !== width) frameCanvas.width = width;
    if (frameCanvas.height !== height) frameCanvas.height = height;
    frameCanvas.getContext("2d").drawImage(video, 0, 0, width, height);
    sky.send("frame", frameCanvas.toDataURL("image/jpeg", 0.78));
  }, 100);
}
function stopStream() {
  streamToken++;
  streamStarting = false;
  if (streamTimer) {
    clearInterval(streamTimer);
    streamTimer = null;
  }
  releaseDisplay();
}
async function media(kind, arg, fresh = false) {
  if (fresh) {
    // Bind every GNOME recording to a new verified source. Leave the voice
    // session and any newer recording alone on failure or cancellation.
    releaseDisplay();
    const current = displayVersion;
    try {
      return await media(kind, arg);
    } finally {
      if (current === displayVersion) releaseDisplay();
    }
  }
  await capture();
  if (kind === "record") {
    const parts = [];
    const blob = await new Promise((resolve, reject) => {
      recorder = new MediaRecorder(display, { mimeType: "video/webm" });
      const current = recorder;
      current.ondataavailable = (e) => parts.push(e.data);
      current.onerror = () => reject(Error("Recording failed"));
      current.onstop = () => resolve(new Blob(parts));
      current.start();
      setTimeout(() => {
        if (current.state === "recording") current.stop();
      }, arg * 1000);
    });
    return blob.arrayBuffer();
  }
  const { videoWidth: w, videoHeight: h } = video;
  const c = kind === "crop" ? document.createElement("canvas") : frameCanvas;
  const r = kind === "crop" ? arg : { x: 0, y: 0, w: 1000, h: 1000 };
  const scale = kind === "crop" ? 1 : Math.min(1, 1440 / Math.max(w, h));
  const width = Math.max(1, Math.round(((w * r.w) / 1000) * scale));
  const height = Math.max(1, Math.round(((h * r.h) / 1000) * scale));
  if (c.width !== width) c.width = width;
  if (c.height !== height) c.height = height;
  c.getContext("2d").drawImage(
    video,
    (w * r.x) / 1000,
    (h * r.y) / 1000,
    (w * r.w) / 1000,
    (h * r.h) / 1000,
    0,
    0,
    c.width,
    c.height,
  );
  return kind === "crop" ? c.toDataURL() : c.toDataURL("image/jpeg", 0.78);
}
sky.on("ui", async (name, data) => {
  if (name === "updateProgress") {
    $("checkUpdates").disabled = !!data;
    $("updateStatus").textContent = data || tr("Updates from GitHub");
    return;
  }
  switch (name) {
    case "setup":
      input.value = data;
      refresh();
      if ($("settings").hidden) $("gear").click();
      break;
    case "reconnect":
      if ($("settings").hidden) openSettings(null, true);
      break;
    case "model":
      displayModel(prefs.provider, data);
      break;
    case "focus":
      input.focus();
      break;
    case "review":
      $("approval").hidden = !data;
      syncResponse();
      break;
    case "status":
      status(data);
      break;
    case "whisperUnavailable":
      status(data, true);
      break;
    case "partial":
      preview(data);
      break;
    case "busy":
      if (data && !$("whisperHelp").hidden) status("");
      busy = data;
      refresh();
      break;
    case "reset":
      reset();
      break;
    case "release":
      release();
      break;
    case "cancel":
      if (recorder?.state === "recording") recorder.stop();
      break;
    case "stream":
      if (data) startStream(data.sourceId);
      else stopStream();
      break;
    case "speak":
      if (data) playSpeech(data);
      else stopSpeech();
      break;
    case "media":
      try {
        sky.send(
          "result",
          data.id,
          await media(data.kind, data.arg, data.fresh),
        );
      } catch (e) {
        sky.send("result", data.id, null, e.message);
      }
  }
});
input.focus();
