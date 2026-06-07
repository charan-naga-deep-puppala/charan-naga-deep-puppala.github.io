const body = document.body;
const yearEl = document.querySelector("#year");
const powerSwitch = document.querySelector("#powerSwitch");

if (yearEl) {
  yearEl.textContent = new Date().getFullYear();
}

const powerOn = () => {
  if (powerSwitch.getAttribute("aria-checked") === "true") {
    return;
  }
  powerSwitch.setAttribute("aria-checked", "true");
  body.classList.remove("powered-off");
  body.classList.add("powered-on");
  window.scrollTo({ top: 0, behavior: "auto" });
};

if (powerSwitch) {
  powerSwitch.addEventListener("click", powerOn);
}

/* ---------- red ink splash ---------- */
const splashToggle = document.querySelector("#splashToggle");
const splashClear = document.querySelector("#splashClear");

const SPLASH_CAP = 240;
const splashes = [];
let splashMode = false;
let revealMode = false;
let setRevealMode = () => { };

const rand = (min, max) => Math.random() * (max - min) + min;

const blobRadius = () => {
  const v = () => Math.round(rand(35, 65));
  return `${v()}% ${v()}% ${v()}% ${v()}% / ${v()}% ${v()}% ${v()}% ${v()}%`;
};

const createSplash = (x, y) => {
  const splat = document.createElement("span");
  splat.className = "ink-splat";
  splat.style.left = `${x}px`;
  splat.style.top = `${y}px`;
  splat.style.setProperty("--rot", `${rand(0, 360)}deg`);

  const mainSize = rand(26, 54);
  const main = document.createElement("span");
  main.className = "blob";
  main.style.width = `${mainSize}px`;
  main.style.height = `${mainSize * rand(0.8, 1.2)}px`;
  main.style.borderRadius = blobRadius();
  splat.appendChild(main);

  const drops = Math.round(rand(4, 8));
  for (let i = 0; i < drops; i += 1) {
    const size = rand(3, 12);
    const angle = rand(0, Math.PI * 2);
    const dist = rand(mainSize * 0.5, mainSize * 1.25);
    const drop = document.createElement("span");
    drop.className = "drop";
    drop.style.width = `${size}px`;
    drop.style.height = `${size}px`;
    drop.style.left = `${Math.cos(angle) * dist}px`;
    drop.style.top = `${Math.sin(angle) * dist}px`;
    drop.style.borderRadius = blobRadius();
    splat.appendChild(drop);
  }

  document.body.appendChild(splat);
  splashes.push(splat);
  body.classList.add("has-splashes");

  if (splashes.length > SPLASH_CAP) {
    splashes.shift().remove();
  }
};

const setSplashMode = (on) => {
  splashMode = on;
  if (splashToggle) {
    splashToggle.setAttribute("aria-pressed", String(on));
  }
  body.classList.toggle("splash-active", on);
  if (on) {
    setRevealMode(false);
  }
};

if (splashToggle) {
  splashToggle.addEventListener("click", () => setSplashMode(!splashMode));
}

if (splashClear) {
  splashClear.addEventListener("click", () => {
    splashes.splice(0).forEach((splat) => splat.remove());
    body.classList.remove("has-splashes");
  });
}

document.addEventListener(
  "click",
  (event) => {
    if (!splashMode && !revealMode) {
      return;
    }
    if (event.target instanceof Element && event.target.closest(".splash-controls")) {
      return;
    }
    event.preventDefault();
    if (splashMode) {
      createSplash(event.pageX, event.pageY);
    }
  },
  true,
);

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") {
    return;
  }
  if (splashMode) {
    setSplashMode(false);
  }
  if (revealMode) {
    setRevealMode(false);
  }
});

/* ---------- brush reveal ---------- */
const revealToggle = document.querySelector("#revealToggle");
const revealReset = document.querySelector("#revealReset");
const revealCanvas = document.querySelector("#revealCanvas");
const brushCursor = document.querySelector("#brushCursor");
const revealNameEl = document.querySelector(".hero h1");
const BRUSH_R = 36;

if (revealCanvas) {
  const ctx = revealCanvas.getContext("2d");
  // Off-screen layers are sized to the NAME box, so the painting is fitted to
  // the name (not the whole screen) and the reveal lines up with the name.
  const maskCanvas = document.createElement("canvas"); // brush alpha
  const maskCtx = maskCanvas.getContext("2d");
  const layerCanvas = document.createElement("canvas"); // image masked by brush
  const layerCtx = layerCanvas.getContext("2d");
  const img = new Image();

  let imgReady = false;
  let dpr = 1;
  let nameBox = { w: 1, h: 1 }; // device-pixel size of the name region
  let cover = { dx: 0, dy: 0, dw: 0, dh: 0 }; // image draw rect inside nameBox
  let drawing = false;
  let last = null; // last paint point in name-local device pixels
  let renderQueued = false;
  let hasReveal = false;

  // Live position/size of the name in CSS pixels (follows scroll & resize).
  const nameRect = () => {
    if (!revealNameEl) {
      return null;
    }
    const rect = revealNameEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    return rect;
  };

  const inBox = (x, y) => x >= 0 && x <= nameBox.w && y >= 0 && y <= nameBox.h;

  const computeCover = () => {
    const cw = nameBox.w;
    const ch = nameBox.h;
    const iw = img.naturalWidth || 1;
    const ih = img.naturalHeight || 1;
    const scale = Math.max(cw / iw, ch / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    cover = { dx: (cw - dw) / 2, dy: (ch - dh) / 2, dw, dh };
  };

  const render = () => {
    renderQueued = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, revealCanvas.width, revealCanvas.height);
    if (!imgReady || !hasReveal) {
      return;
    }
    const rect = nameRect();
    if (!rect) {
      return;
    }
    // Composite: painting masked by the brush strokes, on the name-sized layer.
    layerCtx.setTransform(1, 0, 0, 1, 0, 0);
    layerCtx.clearRect(0, 0, layerCanvas.width, layerCanvas.height);
    layerCtx.globalCompositeOperation = "source-over";
    layerCtx.drawImage(img, cover.dx, cover.dy, cover.dw, cover.dh);
    layerCtx.globalCompositeOperation = "destination-in";
    layerCtx.drawImage(maskCanvas, 0, 0);
    layerCtx.globalCompositeOperation = "source-over";
    // Drop the revealed slice exactly over the name's current position.
    ctx.drawImage(layerCanvas, rect.left * dpr, rect.top * dpr);
  };

  const queueRender = () => {
    if (renderQueued) {
      return;
    }
    renderQueued = true;
    requestAnimationFrame(render);
  };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    revealCanvas.width = Math.round(window.innerWidth * dpr);
    revealCanvas.height = Math.round(window.innerHeight * dpr);
    const rect = nameRect();
    const w = rect ? Math.max(1, Math.round(rect.width * dpr)) : 1;
    const h = rect ? Math.max(1, Math.round(rect.height * dpr)) : 1;
    nameBox = { w, h };
    maskCanvas.width = w;
    maskCanvas.height = h;
    layerCanvas.width = w;
    layerCanvas.height = h;
    // Resizing the layers clears any existing reveal.
    hasReveal = false;
    last = null;
    body.classList.remove("has-reveal");
    computeCover();
    render();
  };

  const stamp = (x, y) => {
    const r = BRUSH_R * dpr;
    const gradient = maskCtx.createRadialGradient(x, y, r * 0.25, x, y, r);
    gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    maskCtx.fillStyle = gradient;
    maskCtx.beginPath();
    maskCtx.arc(x, y, r, 0, Math.PI * 2);
    maskCtx.fill();
  };

  const paintTo = (clientX, clientY) => {
    const rect = nameRect();
    if (!rect) {
      return;
    }
    // Convert to coordinates local to the name box.
    const x = (clientX - rect.left) * dpr;
    const y = (clientY - rect.top) * dpr;
    let painted = false;
    if (last) {
      const dx = x - last.x;
      const dy = y - last.y;
      const dist = Math.hypot(dx, dy);
      const step = (BRUSH_R * dpr) / 3;
      const steps = Math.max(1, Math.floor(dist / step));
      for (let i = 1; i <= steps; i += 1) {
        const px = last.x + (dx * i) / steps;
        const py = last.y + (dy * i) / steps;
        if (inBox(px, py)) {
          stamp(px, py);
          painted = true;
        }
      }
    } else if (inBox(x, y)) {
      stamp(x, y);
      painted = true;
    }
    last = { x, y };
    if (painted) {
      if (!hasReveal) {
        hasReveal = true;
        body.classList.add("has-reveal");
      }
      queueRender();
    }
  };

  const moveCursor = (clientX, clientY) => {
    if (brushCursor) {
      brushCursor.style.transform = `translate(${clientX}px, ${clientY}px) translate(-50%, -50%)`;
    }
  };

  setRevealMode = (on) => {
    revealMode = on;
    if (revealToggle) {
      revealToggle.setAttribute("aria-pressed", String(on));
    }
    body.classList.toggle("reveal-active", on);
    if (!on) {
      drawing = false;
      last = null;
    }
    if (on) {
      setSplashMode(false);
    }
  };

  img.addEventListener("load", () => {
    imgReady = true;
    computeCover();
    render();
  });
  img.src = "image.png";

  resize();
  window.addEventListener("resize", resize);
  // Keep the reveal glued to the name as the page scrolls.
  window.addEventListener("scroll", queueRender, { passive: true });
  // Web fonts change the name's width; re-measure once they are ready.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(resize);
  }
  window.addEventListener("load", resize);

  if (revealToggle) {
    revealToggle.addEventListener("click", () => setRevealMode(!revealMode));
  }

  if (revealReset) {
    revealReset.addEventListener("click", () => {
      maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
      hasReveal = false;
      body.classList.remove("has-reveal");
      render();
    });
  }

  window.addEventListener("pointerdown", (event) => {
    if (!revealMode) {
      return;
    }
    if (event.target instanceof Element && event.target.closest(".splash-controls")) {
      return;
    }
    drawing = true;
    last = null;
    paintTo(event.clientX, event.clientY);
  });

  window.addEventListener("pointermove", (event) => {
    if (!revealMode) {
      return;
    }
    moveCursor(event.clientX, event.clientY);
    if (drawing) {
      paintTo(event.clientX, event.clientY);
    }
  });

  const stopDrawing = () => {
    drawing = false;
    last = null;
  };
  window.addEventListener("pointerup", stopDrawing);
  window.addEventListener("pointercancel", stopDrawing);
}

/* ---------- brush button attention nudge ---------- */
/* The reveal brush is a hidden gem; after the visitor has settled in, give the
   button a gentle pulse so it gets noticed. Any tap on it cancels the nudge. */
const brushAttnBtn = document.querySelector("#revealToggle");

if (brushAttnBtn && powerSwitch) {
  const ATTENTION_DELAY = 8000; // ms after entering before the brush pulses
  let attnTimer = 0;
  let attnUsed = false;

  const stopAttention = () => {
    attnUsed = true;
    window.clearTimeout(attnTimer);
    brushAttnBtn.classList.remove("attention");
  };

  const startAttention = () => {
    attnTimer = window.setTimeout(() => {
      if (!attnUsed) {
        brushAttnBtn.classList.add("attention");
      }
    }, ATTENTION_DELAY);
  };

  // Start the countdown once the visitor flips the switch and enters the site.
  powerSwitch.addEventListener("click", startAttention, { once: true });
  // Discovering or using the brush cancels the nudge for good.
  brushAttnBtn.addEventListener("click", stopAttention);
}

/* ---------- diagonal scroll drift ---------- */
/* Scroll stays a normal vertical scroll, but past the first screen the content
   slides sideways too, so the motion reads as a diagonal (à la charles-leclerc.com). */
const mainEl = document.querySelector("main");

if (mainEl) {
  const catWindow = document.querySelector(".cat-window");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const smallScreen = window.matchMedia("(max-width: 680px)");
  const DRIFT_START = 0.5; // begin drifting after half of the first screen
  const DRIFT_CAP_VW = 22; // never travel more than this share of the viewport

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smoothstep = (t) => t * t * (3 - 2 * t);

  // How far the content can slide before it would clip: the empty side margin
  // around the centered column, capped so it stays tasteful on wide screens.
  const maxShift = () => {
    const column = Math.min(880, window.innerWidth - 44);
    const margin = (window.innerWidth - column) / 2;
    return Math.max(0, Math.min(margin - 8, window.innerWidth * (DRIFT_CAP_VW / 100)));
  };

  let ticking = false;

  const applyDrift = () => {
    ticking = false;
    if (reduceMotion.matches || smallScreen.matches) {
      mainEl.style.transform = "";
      if (catWindow) {
        catWindow.style.transform = "";
      }
      return;
    }
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const start = window.innerHeight * DRIFT_START;
    const range = Math.max(1, maxScroll - start);
    const t = clamp((window.scrollY - start) / range, 0, 1);
    const eased = smoothstep(t);
    // The main text drifts out to the left...
    mainEl.style.transform = `translate3d(${(-eased * maxShift()).toFixed(2)}px, 0, 0)`;
    // ...and the cat window drifts in from the right on the very same progress,
    // so it slides into the empty space exactly as that space is created.
    if (catWindow) {
      const offset = (1 - eased) * window.innerWidth * 0.6;
      catWindow.style.transform = `translate3d(${offset.toFixed(2)}px, 0, 0)`;
    }
  };

  const onScroll = () => {
    if (ticking) {
      return;
    }
    ticking = true;
    requestAnimationFrame(applyDrift);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  reduceMotion.addEventListener("change", applyDrift);
  smallScreen.addEventListener("change", applyDrift);
  applyDrift();
}

/* ---------- cat slideshow (vista window) ---------- */
const catPhoto = document.querySelector("#catPhoto");
const catPunEl = document.querySelector("#catPun");

if (catPhoto && catPunEl) {
  const catPrev = document.querySelector("#catPrev");
  const catNext = document.querySelector("#catNext");
  const catCount = document.querySelector("#catCount");

  const cats = [
    { src: "IMG_20260221_154428299.jpg", pun: "Feline Good Today" },
    { src: "IMG_20260304_204115262.jpg", pun: "Purrfectly Poised" },
    { src: "IMG_20260506_232025794.jpg", pun: "Catnap.exe Running" },
    { src: "IMG_20260506_232225386.jpg", pun: "Long Day at the Pawffice" },
    { src: "IMG_20260507_231849947.jpg", pun: "You've Cat to Be Kitten Me" },
    { src: "IMG_20260507_231853720.jpg", pun: "Simply Meow-gnificent" },
    { src: "IMG_20260516_211633311.jpg", pun: "Hang in There, Fur-iend" },
    { src: "IMG_20260306_224219130.jpg", pun: "Is this a cat??" },
  ];

  // Preload so flipping between cats is instant.
  cats.forEach((cat) => {
    const pre = new Image();
    pre.src = cat.src;
  });

  let catIndex = 0;

  const showCat = (i) => {
    catIndex = (i + cats.length) % cats.length;
    const cat = cats[catIndex];
    catPhoto.src = cat.src;
    catPhoto.alt = `${cat.pun} (photo ${catIndex + 1})`;
    catPunEl.textContent = cat.pun;
    if (catCount) {
      catCount.textContent = `${catIndex + 1} / ${cats.length}`;
    }
  };

  if (catPrev) {
    catPrev.addEventListener("click", () => showCat(catIndex - 1));
  }
  if (catNext) {
    catNext.addEventListener("click", () => showCat(catIndex + 1));
  }

  // Arrow keys flip cats while the slideshow is on screen.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    const rect = catPhoto.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      return;
    }
    showCat(catIndex + (event.key === "ArrowLeft" ? -1 : 1));
  });

  showCat(0);
}

/* ---------- intro nudges ---------- */
const introNudge = document.querySelector("#introNudge");

if (introNudge) {
  const nudges = [
    "did you drink water today? like, actual water?",
    "did you hit your step count?",
    "did you tell your parents you love them?",
    "did you text that one friend back?",
    "did you stand up in the last 3 hours?",
    "did you take one slow, deep breath?",
    "every 60 seconds, a minute passes in africa",
    "studies show 100% of visitors eventually die",
    "the sun is, statistically, very far away",
    "wherever you go, there you are",
    '"my seat is full of water" — leclerc',
    '"leave me alone, i know what i\'m doing" — kimi',
    '"GET IN THERE LEWIS" — hamilton',
    '"no michael no, that was so not right" — toto wolff',
    '"is that glock?!" — brundle in massa\'s nightmare',
    '"we are checking" — every race engineer, always',
  ];

  // Shown one-by-one (escalating) when the visitor goes quiet on the red page.
  const idleMessages = [
    "...still there?",
    "no input detected. blink twice if alive.",
    "the silence is getting concerning.",
    "since there's no response, i'm assuming you've perished.",
    "notifying your next of kin...",
    "i've alerted the authorities. flip the switch to call them off.",
  ];
  const IDLE_MS = 22000;

  let i = Math.floor(Math.random() * nudges.length);
  let idleStep = 0;
  let lastActivity = Date.now();

  const bump = () => {
    lastActivity = Date.now();
    idleStep = 0;
  };
  ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"].forEach((ev) => {
    window.addEventListener(ev, bump, { passive: true });
  });

  const nextText = () => {
    const idle = Date.now() - lastActivity;
    // Only "check for signs of life" while the visitor is still on the red page.
    if (body.classList.contains("powered-off") && idle > IDLE_MS) {
      const msg = idleMessages[Math.min(idleStep, idleMessages.length - 1)];
      idleStep += 1;
      return msg;
    }
    const msg = nudges[i];
    i = (i + 1) % nudges.length;
    return msg;
  };

  const paintNudge = () => {
    introNudge.textContent = nextText();
  };

  paintNudge();
  setInterval(() => {
    introNudge.classList.add("is-fading");
    window.setTimeout(() => {
      paintNudge();
      introNudge.classList.remove("is-fading");
    }, 380);
  }, 3600);
}

/* ---------- lights out (dark mode + flashlight) ---------- */
const darkToggle = document.querySelector("#darkToggle");
const lamp = document.querySelector("#lamp");
const darkNote = document.querySelector("#darkNote");
const broke = document.querySelector("#broke");
const brokeMsg = document.querySelector("#brokeMsg");
const brokeActions = document.querySelector("#brokeActions");
const brokeSelf = document.querySelector("#brokeSelf");
const brokeHelp = document.querySelector("#brokeHelp");
const wiring = document.querySelector("#wiring");
const wiringBoard = document.querySelector("#wiringBoard");
const wiringLines = document.querySelector("#wiringLines");

if (darkToggle && lamp) {
  let darkOn = false;
  let isBroken = false;
  let toggleTimes = [];
  let noteTimer = 0;

  // The flashlight follows the cursor while the lights are out.
  const moveLamp = (x, y) => {
    lamp.style.setProperty("--lx", `${x}px`);
    lamp.style.setProperty("--ly", `${y}px`);
  };
  window.addEventListener(
    "pointermove",
    (event) => {
      if (darkOn) {
        moveLamp(event.clientX, event.clientY);
      }
    },
    { passive: true },
  );

  const showNote = () => {
    if (!darkNote) {
      return;
    }
    darkNote.classList.add("show");
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => darkNote.classList.remove("show"), 5200);
  };

  const setDark = (on) => {
    darkOn = on;
    body.classList.toggle("dark", on);
    darkToggle.setAttribute("aria-pressed", String(on));
    if (on) {
      moveLamp(window.innerWidth / 2, window.innerHeight / 2);
      showNote();
    } else if (darkNote) {
      darkNote.classList.remove("show");
    }
  };

  const showOverlay = (el, on) => {
    if (!el) {
      return;
    }
    el.classList.toggle("show", on);
    el.setAttribute("aria-hidden", String(!on));
  };

  // Put everything back to a normal, working, lit page.
  const fixLight = () => {
    isBroken = false;
    toggleTimes = [];
    showOverlay(broke, false);
    showOverlay(wiring, false);
    setDark(false);
  };

  // ---------- wiring minigame (among-us style) ----------
  const SVGNS = "http://www.w3.org/2000/svg";
  const WIRE_COLORS = [
    { name: "red", hex: "#e23535", hi: "#ff8a7a" },
    { name: "blue", hex: "#3a74e6", hi: "#84b0ff" },
    { name: "yellow", hex: "#e0a91e", hi: "#ffdf7a" },
    { name: "pink", hex: "#d23bb0", hi: "#ff8ae2" },
  ];

  let connected = 0;
  let dragging = null; // { color, node, x0, y0 }
  let tempWire = null;

  const shuffle = (arr) => {
    const a = arr.slice();
    for (let k = a.length - 1; k > 0; k -= 1) {
      const j = Math.floor(Math.random() * (k + 1));
      [a[k], a[j]] = [a[j], a[k]];
    }
    return a;
  };

  const colorObj = (name) => WIRE_COLORS.find((c) => c.name === name);

  const boardPoint = (event) => {
    const r = wiringBoard.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top };
  };

  // Connection point of a node, in board-local coordinates.
  const nodeTip = (node) => {
    const br = wiringBoard.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    const x = node.classList.contains("left") ? r.right - br.left : r.left - br.left;
    return { x, y: r.top + r.height / 2 - br.top };
  };

  // A drooping cable: horizontal tangents at each terminal, with a little sag.
  const wirePath = (x1, y1, x2, y2) => {
    const dx = x2 - x1;
    const k = Math.max(38, Math.abs(dx) * 0.42);
    const sag = 16 + Math.abs(dx) * 0.05;
    return `M ${x1} ${y1} C ${x1 + k} ${y1 + sag} ${x2 - k} ${y2 + sag} ${x2} ${y2}`;
  };

  // Each wire is three stacked paths: a dark under-shadow, the coloured body,
  // and a thin offset highlight that gives it a glossy, tube-like sheen.
  const makeWire = (c) => {
    const g = document.createElementNS(SVGNS, "g");
    const shadow = document.createElementNS(SVGNS, "path");
    const body = document.createElementNS(SVGNS, "path");
    const shine = document.createElementNS(SVGNS, "path");
    shadow.setAttribute("stroke", "rgba(0, 0, 0, 0.55)");
    shadow.setAttribute("stroke-width", "11");
    body.setAttribute("stroke", c.hex);
    body.setAttribute("stroke-width", "8");
    shine.setAttribute("stroke", c.hi);
    shine.setAttribute("stroke-width", "2.5");
    shine.setAttribute("stroke-opacity", "0.85");
    [shadow, body, shine].forEach((p) => {
      p.setAttribute("fill", "none");
      p.setAttribute("stroke-linecap", "round");
      g.appendChild(p);
    });
    wiringLines.appendChild(g);
    g._paths = { shadow, body, shine };
    return g;
  };

  const setWire = (g, x1, y1, x2, y2) => {
    const d = wirePath(x1, y1, x2, y2);
    const dHi = wirePath(x1, y1 - 2, x2, y2 - 2);
    g._paths.shadow.setAttribute("d", d);
    g._paths.body.setAttribute("d", d);
    g._paths.shine.setAttribute("d", dHi);
  };

  const rightNodeAt = (clientX, clientY) => {
    const nodes = wiringBoard.querySelectorAll(".wire-node.right");
    for (const node of nodes) {
      if (node.dataset.done) {
        continue;
      }
      const r = node.getBoundingClientRect();
      if (
        clientX >= r.left - 14 &&
        clientX <= r.right + 14 &&
        clientY >= r.top - 14 &&
        clientY <= r.bottom + 14
      ) {
        return node;
      }
    }
    return null;
  };

  const winWiring = () => {
    const card = wiring.querySelector(".wiring-card");
    const done = document.createElement("p");
    done.className = "wiring-done";
    done.textContent = "power restored. let there be light.";
    card.appendChild(done);
    requestAnimationFrame(() => done.classList.add("show"));
    window.setTimeout(fixLight, 1700);
  };

  const buildNode = (color, side, idx, count) => {
    const node = document.createElement("div");
    node.className = `wire-node ${side}`;
    node.style.top = `${((idx + 0.5) / count) * 100}%`;
    node.style.setProperty("--c", color);
    wiringBoard.appendChild(node);
    return node;
  };

  const startWiring = () => {
    wiringBoard.querySelectorAll(".wire-node").forEach((n) => n.remove());
    while (wiringLines.firstChild) {
      wiringLines.removeChild(wiringLines.firstChild);
    }
    const oldDone = wiring.querySelector(".wiring-done");
    if (oldDone) {
      oldDone.remove();
    }
    connected = 0;
    dragging = null;
    tempWire = null;

    const n = WIRE_COLORS.length;
    WIRE_COLORS.forEach((c, idx) => {
      buildNode(c.hex, "left", idx, n).dataset.color = c.name;
    });
    shuffle(WIRE_COLORS).forEach((c, idx) => {
      buildNode(c.hex, "right", idx, n).dataset.color = c.name;
    });

    showOverlay(wiring, true);
  };

  wiringBoard.addEventListener("pointerdown", (event) => {
    const node = event.target.closest && event.target.closest(".wire-node.left");
    if (!node || node.dataset.done) {
      return;
    }
    event.preventDefault();
    const tip = nodeTip(node);
    dragging = { color: node.dataset.color, node, x0: tip.x, y0: tip.y };
    tempWire = makeWire(colorObj(dragging.color));
    const p = boardPoint(event);
    setWire(tempWire, tip.x, tip.y, p.x, p.y);
  });

  window.addEventListener("pointermove", (event) => {
    if (!dragging || !tempWire) {
      return;
    }
    const p = boardPoint(event);
    setWire(tempWire, dragging.x0, dragging.y0, p.x, p.y);
  });

  window.addEventListener("pointerup", (event) => {
    if (!dragging) {
      return;
    }
    const target = rightNodeAt(event.clientX, event.clientY);
    if (target && target.dataset.color === dragging.color) {
      const tip = nodeTip(target);
      setWire(tempWire, dragging.x0, dragging.y0, tip.x, tip.y);
      dragging.node.dataset.done = "1";
      dragging.node.classList.add("done");
      target.dataset.done = "1";
      target.classList.add("done");
      connected += 1;
      if (connected === WIRE_COLORS.length) {
        winWiring();
      }
    } else if (tempWire) {
      tempWire.remove();
    }
    dragging = null;
    tempWire = null;
  });

  // ---------- you broke it ----------
  const breakLight = () => {
    isBroken = true;
    setDark(true);
    if (brokeActions) {
      brokeActions.style.display = "";
    }
    if (brokeMsg) {
      brokeMsg.textContent = "ah, you broke the light. now someone has to fix it.";
    }
    showOverlay(broke, true);
  };

  const registerToggle = () => {
    const now = Date.now();
    toggleTimes.push(now);
    toggleTimes = toggleTimes.filter((t) => now - t < 3000);
    if (toggleTimes.length >= 6) {
      toggleTimes = [];
      breakLight();
      return true;
    }
    return false;
  };

  darkToggle.addEventListener("click", () => {
    if (isBroken) {
      return;
    }
    if (registerToggle()) {
      return; // this very click was the straw that broke the bulb
    }
    setDark(!darkOn);
  });

  if (brokeSelf) {
    brokeSelf.addEventListener("click", () => {
      if (brokeActions) {
        brokeActions.style.display = "none";
      }
      if (brokeMsg) {
        brokeMsg.textContent = "fine. rerouting power… give me a sec.";
      }
      window.setTimeout(fixLight, 2200);
    });
  }

  if (brokeHelp) {
    brokeHelp.addEventListener("click", () => {
      if (brokeActions) {
        brokeActions.style.display = "none";
      }
      if (brokeMsg) {
        brokeMsg.textContent = "good. locating the fault in the wiring… hang tight.";
      }
      window.setTimeout(() => {
        showOverlay(broke, false);
        startWiring();
      }, 10000);
    });
  }
}
