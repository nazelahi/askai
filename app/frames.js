const { createHash } = require("node:crypto");

const unchangedNote =
  "Fresh screenshot is unchanged. Refer to the last image in this turn.";

// Remember only inline screenshots. A remote URL could return different
// pixels on every request, and a malformed value must never look unchanged.
function frameHash(url) {
  if (
    typeof url !== "string" ||
    !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(url) ||
    (url.length - url.indexOf(",") - 1) % 4
  )
    return;
  return createHash("sha256").update(url).digest("hex");
}

function sameFrame(a, b) {
  const left = frameHash(a),
    right = frameHash(b);
  return Boolean(left && left === right);
}

module.exports = { frameHash, unchangedNote, sameFrame };
