const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { setImmediate: tick } = require("node:timers/promises");
const Live = require("../app/realtime");

class Socket extends EventEmitter {
  readyState = 0;
  sent = [];
  open() {
    this.readyState = 1;
    this.emit("open");
  }
  close() {
    this.readyState = 3;
  }
  send(str) {
    this.sent.push(JSON.parse(str));
  }
}

function setup(overrides = {}) {
  const errors = [];
  const done = [];
  const acted = [];
  const client = new Live(
    "fake",
    {
      preferences: "",
      status: () => {},
      done: (s) => done.push(s),
      error: (s) => errors.push(s),
      cancel: () => {},
      frame: async () => "data:image/jpeg;base64,AA==",
      act: async (steps) => {
        acted.push(steps);
      },
      ...overrides,
    },
    Socket,
  );
  return { client, ws: client.ws, errors, done, acted };
}

test("Realtime instructions allow interruptions, corrections and instruction changes", () => {
  const { ws } = setup();
  ws.open();
  const update = ws.sent.find((event) => event.type === "session.update");
  assert.match(update.session.instructions, /speak at any time/i);
  assert.match(
    update.session.instructions,
    /interrupt, correct you, or change the instructions/i,
  );
  assert.match(update.session.instructions, /same conversation/i);
});

test("malformed WebSocket JSON calls error callback instead of throwing uncaught SyntaxError", () => {
  const { ws, errors } = setup();
  ws.open();
  assert.doesNotThrow(() => ws.emit("message", Buffer.from("{bad json")));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Invalid OpenAI Realtime message/);
  assert.equal(ws.readyState, 3);
});

test("closing before socket open discards queued frames and sends nothing on late open", async () => {
  const { client, ws } = setup();
  await client.ask("Hello");
  assert.ok(client.queue.length > 0);
  client.close();
  ws.open();
  assert.deepEqual(ws.sent, []);
});

test("interrupting a queued request sends neither the old screen nor a cancellation on open", async () => {
  const { client, ws, errors } = setup();
  await client.ask("first");
  client.interrupt();
  ws.open();
  assert.deepEqual(
    ws.sent.map((event) => event.type),
    ["session.update"],
  );
  assert.deepEqual(errors, []);
});

test("replacing a queued request keeps live audio and only the latest prompt, image and controls", async () => {
  const frames = ["first", "latest"];
  const { client, ws, errors } = setup({
    frame: async () => frames.shift(),
    observe: async (frame) => "controls for " + frame,
  });
  client.audio(Uint8Array.of(1, 2));
  await client.ask("first request");
  client.audio(Uint8Array.of(3, 4));
  await client.ask("replacement");
  ws.open();
  assert.deepEqual(
    ws.sent.map((event) => event.type),
    [
      "session.update",
      "input_audio_buffer.append",
      "input_audio_buffer.append",
      "conversation.item.create",
      "response.create",
    ],
  );
  assert.deepEqual(
    ws.sent.slice(1, 3).map((event) => event.audio),
    ["AQI=", "AwQ="],
  );
  assert.deepEqual(ws.sent[3].item.content, [
    { type: "input_image", image_url: "latest" },
    { type: "input_text", text: "controls for latest" },
    { type: "input_text", text: "replacement" },
  ]);
  assert.equal(ws.sent[4].response.metadata.turn, "2");
  assert.deepEqual(errors, []);
});

test("a late capture failure cannot close a replacement voice turn", async () => {
  const capture = Promise.withResolvers();
  let frames = 0;
  const { ws, errors } = setup({
    frame: async () => (++frames === 2 ? capture.promise : "screen"),
  });
  ws.open();
  const speech = (event) =>
    ws.emit("message", JSON.stringify({ type: "input_audio_buffer." + event }));
  speech("speech_started");
  // Commit before the preview resolves, forcing a fresh capture.
  speech("committed");
  assert.equal(frames, 2);
  speech("speech_started");
  await tick();
  speech("committed");
  await tick();
  capture.reject(Error("Screen capture timed out."));
  await tick();
  assert.deepEqual(errors, []);
  assert.equal(ws.readyState, 1);
  assert.deepEqual(
    ws.sent
      .filter((e) => e.type === "response.create")
      .map((e) => e.response.metadata.turn),
    ["2"],
  );
});

test("a failed preview still closes the current voice turn", async () => {
  const { ws, errors } = setup({
    frame: async () => {
      throw Error("No screen");
    },
  });
  ws.open();
  ws.emit(
    "message",
    JSON.stringify({ type: "input_audio_buffer.speech_started" }),
  );
  await tick();
  assert.deepEqual(errors, ["No screen"]);
  assert.equal(ws.readyState, 3);
});

test("error event without nested error payload fails cleanly", async () => {
  const { client, ws, errors, done, acted } = setup();
  ws.open();
  await client.receive({ type: "error" });
  assert.equal(errors.length, 1);
  assert.ok(errors[0]);
  assert.deepEqual(done, []);
  assert.deepEqual(acted, []);
});

test("response.done rejects missing or non-array output without calling done or act", async () => {
  for (const response of [
    { metadata: { turn: "1" }, status: "completed" },
    { metadata: { turn: "1" }, status: "completed", output: null },
    { metadata: { turn: "1" }, status: "completed", output: {} },
    { metadata: { turn: "1" }, status: "completed", output: [null] },
  ]) {
    const { client, ws, done, acted } = setup();
    ws.open();
    await client.ask("Hi");
    await assert.rejects(
      client.receive({ type: "response.done", response }),
      /Invalid OpenAI Realtime response/,
    );
    assert.deepEqual(done, []);
    assert.deepEqual(acted, []);
  }

  const viaSocket = setup();
  viaSocket.ws.open();
  await viaSocket.client.ask("Hi");
  viaSocket.ws.emit(
    "message",
    Buffer.from(
      JSON.stringify({
        type: "response.done",
        response: { metadata: { turn: "1" }, status: "completed" },
      }),
    ),
  );
  await new Promise((r) => setImmediate(r));
  assert.equal(viaSocket.errors.length, 1);
  assert.match(viaSocket.errors[0], /Invalid OpenAI Realtime response/);
  assert.deepEqual(viaSocket.done, []);
  assert.deepEqual(viaSocket.acted, []);
});

test("response.done completes normally for valid text-only responses", async () => {
  const { client, ws, done, errors, acted } = setup();
  ws.open();
  await client.ask("Hi");
  await client.receive({
    type: "response.created",
    response: { id: "r1", metadata: { turn: "1" } },
  });
  await client.receive({
    type: "response.output_text.delta",
    response_id: "r1",
    delta: "All set.",
  });
  await client.receive({
    type: "response.done",
    response: {
      metadata: { turn: "1" },
      status: "completed",
      output: [{ type: "message", role: "assistant" }],
    },
  });
  assert.deepEqual(done, ["All set."]);
  assert.deepEqual(errors, []);
  assert.deepEqual(acted, []);
});

test("malformed function_call arguments surface a clean tool error", async () => {
  const { client, ws } = setup();
  ws.open();
  await client.ask("Hi");
  await assert.rejects(
    client.receive({
      type: "response.done",
      response: {
        metadata: { turn: "1" },
        status: "completed",
        output: [
          {
            type: "function_call",
            name: "desktop",
            arguments: "null",
            call_id: "c1",
          },
        ],
      },
    }),
    /Expected 1–8 actions/,
  );
});

test("an invalid later tool cannot leak its arguments or run a partial batch", async () => {
  const { client, ws, done, acted } = setup();
  ws.open();
  await client.ask("Go down");
  const call = {
    type: "function_call",
    name: "desktop",
    call_id: "one",
    arguments: JSON.stringify({ steps: [{ action: "scroll", dy: 200 }] }),
  };
  await assert.rejects(
    client.receive({
      type: "response.done",
      response: {
        metadata: { turn: "1" },
        status: "completed",
        output: [
          call,
          { ...call, call_id: "two", arguments: "private, broken JSON" },
        ],
      },
    }),
    { message: "Invalid tool arguments from OpenAI." },
  );
  assert.deepEqual(acted, []);
  assert.deepEqual(done, []);
});

test("Realtime connection failures use fixed messages without upstream text", () => {
  const { translate } = require("../app/i18n");
  const unreachable =
    "Could not reach OpenAI Realtime. Check your network or proxy settings.";
  const certificate =
    "Could not verify the OpenAI Realtime server certificate. Check your device clock or contact your network administrator.";
  const failed = "OpenAI Realtime connection failed. Try again.";
  const unavailable =
    "OpenAI Realtime is temporarily unavailable. Try again shortly.";
  for (const locale of ["en", "ko", "zh-Hans", "zh-Hant"]) {
    const tr = (text) => translate(locale, text);
    for (const [status, message] of [
      [401, "Check your OpenAI API key."],
      [403, "Check your OpenAI API key and access to this Realtime model."],
      [
        429,
        "OpenAI rate limit or quota reached. Check your usage and try again.",
      ],
      [500, unavailable],
      [503, unavailable],
      [404, "OpenAI Realtime refused the connection."],
    ]) {
      const { ws, errors } = setup({ tr });
      let resumed = false;
      ws.emit(
        "unexpected-response",
        {},
        { statusCode: status, resume: () => (resumed = true) },
      );
      ws.emit("error", Error("Unexpected server response: " + status));
      ws.emit("close");
      assert.ok(resumed);
      assert.deepEqual(errors, [tr(message)]);
      if (locale !== "en") assert.notEqual(tr(message), message);
    }
    for (const [error, message] of [
      [
        { code: "ENOTFOUND" },
        "Could not resolve OpenAI Realtime. Check your network and DNS.",
      ],
      [{ code: "ECONNREFUSED" }, unreachable],
      [{ code: "ECONNRESET" }, unreachable],
      [{ code: "EHOSTUNREACH" }, unreachable],
      [{ code: "CERT_HAS_EXPIRED" }, certificate],
      [{ code: "ERR_TLS_CERT_ALTNAME_INVALID" }, certificate],
      [
        { message: "Opening handshake has timed out" },
        "OpenAI Realtime connection timed out. Try again.",
      ],
      [{ code: "CERT_UNKNOWN" }, failed],
      [{}, failed],
    ]) {
      const { ws, errors } = setup({ tr });
      ws.emit(
        "error",
        Object.assign(
          Error(error.message ?? "connect 192.0.2.1:443 api.openai.com"),
          error,
        ),
      );
      assert.deepEqual(errors, [tr(message)]);
      if (locale !== "en") assert.notEqual(tr(message), message);
    }
  }
});

test("identical screenshots in one turn refer to the last uploaded image", async () => {
  const blue = "data:image/jpeg;base64,YWJj";
  const red = "data:image/jpeg;base64,cmVk";
  let frame = blue;
  const { client, ws, errors } = setup({ frame: async () => frame });
  ws.open();
  await client.ask("first");
  const created = ws.sent.filter((e) => e.type === "conversation.item.create");
  assert.deepEqual(created[0].item.content, [
    { type: "input_image", image_url: blue },
    { type: "input_text", text: "first" },
  ]);
  const before = ws.sent.length;
  await client.respond(client.generation, "again");
  assert.equal(ws.sent[before].type, "conversation.item.create");
  assert.deepEqual(ws.sent[before].item.content, [
    {
      type: "input_text",
      text: "Fresh screenshot is unchanged. Refer to the last image in this turn.",
    },
    { type: "input_text", text: "again" },
  ]);
  frame = red;
  const changed = ws.sent.length;
  await client.respond(client.generation, "changed");
  assert.deepEqual(ws.sent[changed].item.content[0], {
    type: "input_image",
    image_url: red,
  });
  frame = blue;
  client.interrupt();
  const next = ws.sent.length;
  await client.ask("new turn");
  assert.deepEqual(ws.sent[next].item.content[0], {
    type: "input_image",
    image_url: blue,
  });
  assert.deepEqual(errors, []);
});

test("unchanged speech previews slow down instead of capturing every 350 ms", async () => {
  let reads = 0;
  const { client, errors } = setup({
    frame: async () => {
      reads++;
      return "data:image/jpeg;base64,YWJj";
    },
  });
  client.speaking = client.generation;
  await client.prefetch(client.generation);
  assert.equal(client.sampleDelay, 350);
  await client.prefetch(client.generation);
  assert.equal(reads, 2);
  assert.equal(client.sampleDelay, 700);
  client.stopPreview();
  assert.deepEqual(errors, []);
});

test("local speech onset interrupts a pending response before the server event", async () => {
  const blue = "data:image/jpeg;base64,YWJj";
  let cancels = 0;
  let reads = 0;
  const statuses = [];
  const { client, ws, errors } = setup({
    frame: async () => {
      reads++;
      return blue;
    },
    cancel: () => cancels++,
    status: (s) => statuses.push(s),
  });
  ws.open();
  await client.ask("first");
  const generation = client.generation;
  const sent = ws.sent.length;
  const base = cancels;
  const baseReads = reads;
  const loud = Buffer.alloc(960, 20);
  const quiet = Buffer.alloc(960);
  for (let i = 0; i < 3; i++) client.audio(loud);
  assert.equal(cancels, base);
  assert.equal(client.generation, generation);
  client.audio(quiet);
  for (let i = 0; i < 4; i++) client.audio(loud);
  assert.equal(cancels, base + 1);
  assert.equal(client.generation, generation + 1);
  assert.equal(client.speaking, client.generation);
  assert(statuses.includes("Listening…"));
  assert.equal(reads, baseReads);
  assert.equal(ws.sent.at(-1).type, "response.cancel");
  // The server confirms the same speech: keep this generation and preview.
  await client.receive({ type: "input_audio_buffer.speech_started" });
  assert.equal(cancels, base + 1);
  assert.equal(client.generation, generation + 1);
  assert.equal(reads, baseReads + 1);
  assert.equal(
    ws.sent.slice(sent).filter((e) => e.type === "response.cancel").length,
    1,
  );
  assert(
    ws.sent.some(
      (e) =>
        e.type === "conversation.item.create" &&
        e.item.content[0].image_url === blue,
    ),
  );
  await client.receive({ type: "input_audio_buffer.committed" });
  const last = ws.sent.filter((e) => e.type === "response.create").at(-1);
  assert.equal(last.response.metadata.turn, String(generation + 1));
  assert.deepEqual(errors, []);
  client.close();
});

test("quiet audio and speech after a completed turn do not cancel a response", async () => {
  let cancels = 0;
  const { client, ws, errors } = setup({
    cancel: () => cancels++,
    frame: async () => "data:image/jpeg;base64,YWJj",
  });
  ws.open();
  await client.ask("first");
  const generation = client.generation;
  const base = cancels;
  for (let i = 0; i < 6; i++) client.audio(Buffer.alloc(960));
  assert.equal(cancels, base);
  assert.equal(client.generation, generation);
  assert.equal(client.pending, true);
  await client.receive({
    type: "response.done",
    response: {
      metadata: { turn: String(generation) },
      status: "completed",
      output: [],
    },
  });
  assert.equal(client.pending, false);
  const sent = ws.sent.length;
  for (let i = 0; i < 5; i++) client.audio(Buffer.alloc(960, 20));
  assert.equal(cancels, base);
  assert.equal(client.generation, generation);
  assert.equal(client.speaking, null);
  assert(!ws.sent.slice(sent).some((e) => e.type === "response.cancel"));
  assert.deepEqual(errors, []);
  client.close();
});

test("a loud noise barge does not capture a screen before server speech", async () => {
  let reads = 0;
  const { client, ws, errors } = setup({
    frame: async () => {
      reads++;
      return "data:image/jpeg;base64,YWJj";
    },
  });
  ws.open();
  await client.ask("first");
  const base = reads;
  for (let i = 0; i < 4; i++) client.audio(Buffer.alloc(960, 20));
  assert.equal(client.pending, false);
  assert.equal(reads, base);
  for (let i = 0; i < 3; i++) client.audio(Buffer.alloc(960, 20));
  assert.equal(reads, base);
  const generation = client.generation;
  // A later real utterance gets a preview and works in the same generation.
  await client.receive({ type: "input_audio_buffer.speech_started" });
  assert.equal(reads, base + 1);
  assert.equal(client.generation, generation);
  await client.receive({ type: "input_audio_buffer.committed" });
  const last = ws.sent.filter((e) => e.type === "response.create").at(-1);
  assert.equal(last.response.metadata.turn, String(generation));
  assert.deepEqual(errors, []);
  client.close();
});
