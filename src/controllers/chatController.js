const { ok, errorResponse, sendError } = require("../utils");
const { validateChatMessages } = require("../validators/chatValidator");
const chatService = require("../services/chatService");
const {
  DISCLAIMER,
  STREAM_HEARTBEAT_MS,
  AI_INTERRUPTED_MESSAGE,
} = require("../constants/chatbot");

const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

// Validate the body; on failure write a JSON 400 and return null.
function readMessages(req, res) {
  const { error, value } = validateChatMessages(req.body || {});
  if (error) {
    errorResponse(res, 400, error);
    return null;
  }
  return value;
}

// Abort the provider request when the client disconnects before completion.
function createClientAbort(res) {
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on("close", onClose);
  return {
    signal: controller.signal,
    cleanup: () => res.off("close", onClose),
  };
}

function writeSse(res, event, data) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

// POST /api/chat { messages: [{role, content}] }
// Nonstreaming reply. Returns a genuine AI answer (source: "ai") or a clearly
// marked curated FAQ fallback (source: "curated-faq") with a user-facing notice.
async function chat(req, res) {
  const messages = readMessages(req, res);
  if (!messages) return;

  const { signal, cleanup } = createClientAbort(res);
  try {
    const data = await chatService.getReply(messages, { signal });
    if (signal.aborted || res.destroyed) return;
    ok(res, data);
  } catch (error) {
    if (signal.aborted || res.destroyed) return;
    sendError(res, error, "Chatbot is temporarily unavailable. Please try again later.");
  } finally {
    cleanup();
  }
}

// POST /api/chat/stream { messages: [{role, content}] }
// Server-Sent Events (fetch + readable stream on the client, since EventSource
// cannot send POST/Authorization). Events: meta, chunk, fallback, done, error.
async function stream(req, res) {
  const messages = readMessages(req, res);
  if (!messages) return;

  res.status(200);
  res.set(SSE_HEADERS);
  res.flushHeaders?.();
  req.socket?.setNoDelay?.(true);

  const controller = new AbortController();
  let completed = false;

  const heartbeat = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) res.write(": ping\n\n");
  }, STREAM_HEARTBEAT_MS);
  heartbeat.unref?.();

  const cleanup = () => {
    clearInterval(heartbeat);
    res.off("close", onClose);
  };

  function onClose() {
    clearInterval(heartbeat);
    if (!completed && !controller.signal.aborted) controller.abort();
  }

  res.on("close", onClose);
  writeSse(res, "meta", { disclaimer: DISCLAIMER });

  try {
    const result = await chatService.streamChat(messages, {
      signal: controller.signal,
      onChunk: (text) => {
        if (controller.signal.aborted || res.writableEnded || res.destroyed) {
          controller.abort();
          return;
        }
        writeSse(res, "chunk", { text });
      },
    });

    if (controller.signal.aborted || res.writableEnded || res.destroyed) return;

    if (result.fallback) writeSse(res, "fallback", result);
    writeSse(res, "done", {
      source: result.source,
      disclaimer: result.disclaimer,
      fallback: Boolean(result.fallback),
      notice: result.notice || null,
    });

    completed = true;
    res.end();
  } catch (error) {
    if (!controller.signal.aborted && !res.writableEnded && !res.destroyed) {
      // Provider details are logged (redacted) inside chatService; never send
      // raw provider errors to the browser.
      console.error(`[chatbot] stream interrupted (${error?.name || "Error"}).`);
      writeSse(res, "error", { message: AI_INTERRUPTED_MESSAGE });
      completed = true;
      res.end();
    }
  } finally {
    cleanup();
    if (!res.writableEnded && !res.destroyed) res.end();
  }
}

module.exports = { chat, stream };
