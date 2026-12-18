const fs = require("node:fs");
const { Resvg } = require("@resvg/resvg-js");
for (const [source, target, width] of [
  ["assets/icon.svg", "assets/tray.png", 36],
  ["assets/icon.svg", "assets/icon.png", 1024],
  ["docs/banner.svg", "docs/banner.png", 1800],
  ["docs/social.svg", "docs/social.png", 1280],
]) {
  const svg = new Resvg(fs.readFileSync(source), {
    fitTo: { mode: "width", value: width },
    font: { defaultFontFamily: "Arial" },
  });
  fs.writeFileSync(target, svg.render().asPng());
}

// Tray frames: a small neural core that animates while AskAI listens or works.
const cores = {
  listening: ["#22d3ee", "#6366f1", "#7c3aed"],
  working: ["#c084fc", "#f472b6", "#fb923c"],
};
const trayCore = (colors, frame) => {
  const orbit = colors
    .map((color, i) => {
      const a = (frame / 8) * Math.PI * 2 + (i * Math.PI * 2) / 3;
      const x = (18 + Math.cos(a) * 5.5).toFixed(2);
      const y = (18 + Math.sin(a) * 5.5).toFixed(2);
      return `<circle cx="${x}" cy="${y}" r="6.5" fill="${color}" opacity=".9"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
    <defs>
      <clipPath id="c"><circle cx="18" cy="18" r="15.5"/></clipPath>
      <radialGradient id="g" cx=".34" cy=".28" r=".9">
        <stop stop-color="#ffffff"/><stop offset=".3" stop-color="${colors[0]}"/><stop offset=".68" stop-color="${colors[1]}"/><stop offset="1" stop-color="#0a1030"/>
      </radialGradient>
      <filter id="f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
    </defs>
    <circle cx="18" cy="18" r="16.5" fill="#0a1030" opacity=".35"/>
    <circle cx="18" cy="18" r="15.5" fill="url(#g)"/>
    <g clip-path="url(#c)" filter="url(#f)" opacity=".85">${orbit}</g>
    <ellipse cx="13.5" cy="11.5" rx="5" ry="3" fill="#fff" opacity=".35" transform="rotate(-25 13.5 11.5)"/>
    <circle cx="18" cy="18" r="15.5" fill="none" stroke="${colors[2]}" stroke-opacity=".55" stroke-width="1.4"/>
  </svg>`;
};
for (const [state, colors] of Object.entries(cores)) {
  for (let frame = 0; frame < 8; frame++) {
    const svg = new Resvg(trayCore(colors, frame), {
      fitTo: { mode: "width", value: 36 },
    });
    fs.writeFileSync(`assets/tray-${state}-${frame}.png`, svg.render().asPng());
  }
}
