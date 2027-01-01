(() => {
  "use strict";

  const CONFIG = window.APP_CONFIG || {};
  const byId = (id) => document.getElementById(id);
  const lockScreen = byId("lock-screen");
  const envelopeStage = byId("envelope-stage");
  const envelope = byId("envelope");
  const openSeal = byId("open-seal");
  const keepsakeContent = byId("keepsake-content");
  const passcodeForm = byId("passcode-form");
  const passcodeInput = byId("passcode");
  const passcodeError = byId("passcode-error");
  const audio = byId("background-audio");
  const audioToggle = byId("audio-toggle");
  const photos = Array.isArray(CONFIG.photos) && CONFIG.photos.length
    ? CONFIG.photos
    : [{ src: "", alt: "ذكرى جميلة", caption: "ضيفي صور ذكرياتكم في config.js" }];
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let deckIndex = 0;
  let opened = false;
  let audioUnavailable = false;
  let openingTimer = 0;
  let pointerStart = null;
  let suppressTap = false;
  let suppressTapTimer = 0;

  byId("letter-copy").textContent = CONFIG.letterText || "كل سنة وإنتي قريبة من قلبي، وكل يوم معاكي ذكرى حلوة جديدة.";

  function setError(message) {
    passcodeError.textContent = message;
    passcodeInput.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function unlock() {
    lockScreen.hidden = true;
    envelopeStage.hidden = false;
    audioToggle.hidden = false;
    setError("");
  }

  passcodeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (passcodeInput.value.trim() === String(CONFIG.passcode ?? "")) {
      unlock();
      return;
    }

    setError("الكود مش مظبوط، جرّبي تاني يا حبيبتي.");
    lockScreen.classList.remove("shake");
    // Reading the layout restarts the short shake animation on repeated misses.
    void lockScreen.offsetWidth;
    lockScreen.classList.add("shake");
    passcodeInput.select();
  });

  function updateAudioButton(isPlaying) {
    audioToggle.classList.toggle("is-playing", isPlaying);
    audioToggle.setAttribute("aria-pressed", String(isPlaying));
    const label = isPlaying ? "إيقاف الموسيقى" : "تشغيل الموسيقى";
    audioToggle.setAttribute("aria-label", label);
    audioToggle.title = audioUnavailable ? "ملف الصوت غير متاح" : label;
  }

  function startAudio() {
    if (audioUnavailable || !CONFIG.audioPath) return;
    if (!audio.getAttribute("src")) audio.src = CONFIG.audioPath;
    const playAttempt = audio.play();
    if (playAttempt && typeof playAttempt.catch === "function") {
      playAttempt.catch(() => updateAudioButton(false));
    }
  }

  audio.addEventListener("playing", () => updateAudioButton(true));
  audio.addEventListener("pause", () => updateAudioButton(false));
  audio.addEventListener("error", () => {
    if (!audio.getAttribute("src")) return;
    audioUnavailable = true;
    audioToggle.disabled = true;
    updateAudioButton(false);
  });

  audioToggle.addEventListener("click", () => {
    if (audioUnavailable) return;
    if (audio.paused) startAudio();
    else audio.pause();
  });

  openSeal.addEventListener("click", () => {
    if (opened) return;
    opened = true;
    openSeal.classList.add("is-cracked");
    openSeal.disabled = true;
    envelope.classList.add("is-opening");
    startAudio();

    openingTimer = window.setTimeout(() => {
      keepsakeContent.hidden = false;
      const letter = byId("letter");
      letter.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
    }, prefersReducedMotion ? 30 : 680);
  });

  function photoCard(photo, index, layer) {
    const card = document.createElement("article");
    card.className = `photo-card photo-card--${layer}`;
    card.setAttribute("aria-label", photo.alt || `ذكرى ${index + 1}`);
    if (layer === "front") {
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-label", `${photo.alt || `ذكرى ${index + 1}`} — الصورة ${index + 1} من ${photos.length}. اضغطي لعرض التالية.`);
    } else {
      card.setAttribute("aria-hidden", "true");
    }

    const fallback = document.createElement("div");
    fallback.className = "photo-fallback";
    fallback.hidden = true;
    const symbol = document.createElement("span");
    symbol.className = "photo-fallback__symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = "♡";
    const helper = document.createElement("span");
    helper.className = "photo-fallback__text";
    helper.textContent = "الصورة هتظهر هنا لما تضيفيها";
    fallback.append(symbol, helper);

    const image = document.createElement("img");
    image.alt = photo.alt || "";
    image.draggable = false;
    image.addEventListener("error", () => {
      image.hidden = true;
      fallback.hidden = false;
    }, { once: true });
    if (photo.src) image.src = photo.src;
    else {
      image.hidden = true;
      fallback.hidden = false;
    }

    const caption = document.createElement("div");
    caption.className = "photo-caption";
    caption.textContent = photo.caption || "ذكرى حلوة من حكايتنا";
    card.append(image, fallback, caption);

    if (layer === "front") {
      card.addEventListener("click", () => {
        if (suppressTap) return;
        showPhoto(deckIndex + 1);
      });
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          showPhoto(deckIndex + 1);
        }
      });
      card.addEventListener("pointerdown", (event) => {
        if (event.button !== undefined && event.button !== 0) return;
        pointerStart = { x: event.clientX, y: event.clientY, card };
        card.setPointerCapture?.(event.pointerId);
        card.style.transition = "none";
      });
      card.addEventListener("pointermove", (event) => {
        if (!pointerStart || pointerStart.card !== card) return;
        const dx = event.clientX - pointerStart.x;
        const dy = event.clientY - pointerStart.y;
        if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 4) {
          card.style.transform = `translateX(${dx}px) rotate(${dx * 0.035}deg)`;
        }
      });
      const finishPointer = (event) => {
        if (!pointerStart || pointerStart.card !== card) return;
        const dx = event.clientX - pointerStart.x;
        const dy = event.clientY - pointerStart.y;
        pointerStart = null;
        card.style.transition = "transform .28s ease";
        card.style.transform = "";
        if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          suppressTap = true;
          window.clearTimeout(suppressTapTimer);
          suppressTapTimer = window.setTimeout(() => { suppressTap = false; }, 350);
          showPhoto(deckIndex + (dx < 0 ? 1 : -1));
        }
      };
      card.addEventListener("pointerup", finishPointer);
      card.addEventListener("pointercancel", finishPointer);
      card.addEventListener("lostpointercapture", () => {
        if (pointerStart?.card === card) {
          pointerStart = null;
          card.style.transition = "";
          card.style.transform = "";
        }
      });
    }
    return card;
  }

  function renderPhotoDeck() {
    const stack = byId("photo-stack");
    stack.replaceChildren();
    const unique = new Set();
    [0, 1, 2].forEach((offset) => {
      const index = (deckIndex + offset) % photos.length;
      if (unique.has(index)) return;
      unique.add(index);
      const layer = offset === 0 ? "front" : offset === 1 ? "back-one" : "back-two";
      stack.append(photoCard(photos[index], index, layer));
    });
    byId("photo-counter").textContent = `${deckIndex + 1} / ${photos.length}`;
    byId("photo-prev").disabled = photos.length < 2;
    byId("photo-next").disabled = photos.length < 2;
  }

  function showPhoto(index) {
    deckIndex = (index + photos.length) % photos.length;
    renderPhotoDeck();
  }

  byId("photo-prev").addEventListener("click", () => showPhoto(deckIndex - 1));
  byId("photo-next").addEventListener("click", () => showPhoto(deckIndex + 1));
  renderPhotoDeck();

  function renderMilestones() {
    const timeline = byId("timeline");
    timeline.replaceChildren();
    const milestones = Array.isArray(CONFIG.milestones) ? CONFIG.milestones : [];
    milestones.forEach((milestone) => {
      const item = document.createElement("li");
      item.className = "timeline-item";
      const date = document.createElement("span");
      date.className = "timeline-date";
      date.textContent = milestone.date || "";
      const title = document.createElement("h3");
      title.className = "timeline-title";
      title.textContent = milestone.title || "ذكرى";
      const note = document.createElement("p");
      note.className = "timeline-note";
      note.textContent = milestone.note || "";
      item.append(date, title, note);
      timeline.append(item);
    });
  }
  renderMilestones();

  function updateCounter() {
    const start = new Date(CONFIG.startDate || "").getTime();
    const now = Date.now();
    const elapsedSeconds = Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / 1000)) : 0;
    const days = Math.floor(elapsedSeconds / 86400);
    const hours = Math.floor((elapsedSeconds % 86400) / 3600);
    const minutes = Math.floor((elapsedSeconds % 3600) / 60);
    const seconds = elapsedSeconds % 60;
    byId("days").textContent = String(days);
    byId("hours").textContent = String(hours).padStart(2, "0");
    byId("mins").textContent = String(minutes).padStart(2, "0");
    byId("secs").textContent = String(seconds).padStart(2, "0");
  }
  updateCounter();
  window.setInterval(updateCounter, 1000);

  document.querySelectorAll("[data-scroll-to]").forEach((button) => {
    button.addEventListener("click", () => {
      const target = byId(button.dataset.scrollTo);
      target?.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
    });
  });

  byId("replay").addEventListener("click", () => {
    window.clearTimeout(openingTimer);
    audio.pause();
    try { audio.currentTime = 0; } catch { /* The media may not have loaded yet. */ }
    audio.removeAttribute("src");
    audio.load();
    updateAudioButton(false);
    audioUnavailable = false;
    audioToggle.disabled = false;

    opened = false;
    deckIndex = 0;
    renderPhotoDeck();
    envelope.classList.remove("is-opening");
    openSeal.classList.remove("is-cracked");
    openSeal.disabled = false;
    keepsakeContent.hidden = true;
    envelopeStage.hidden = true;
    lockScreen.hidden = false;
    passcodeInput.value = "";
    setError("");
    audioToggle.hidden = true;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
    window.setTimeout(() => passcodeInput.focus({ preventScroll: true }), prefersReducedMotion ? 0 : 250);
  });

  function createSnow() {
    const canvas = byId("snow");
    const context = canvas.getContext("2d");
    if (!context) return;
    const flakes = [];
    let width = 0;
    let height = 0;
    const density = prefersReducedMotion ? 21 : 47;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      flakes.length = 0;
      for (let i = 0; i < density; i += 1) {
        flakes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: Math.random() * 1.8 + .55,
          speed: Math.random() * .48 + .2,
          drift: (Math.random() - .5) * .32,
          opacity: Math.random() * .4 + .2
        });
      }
      draw(false);
    }

    function draw(animate) {
      context.clearRect(0, 0, width, height);
      flakes.forEach((flake) => {
        context.beginPath();
        context.fillStyle = `rgba(255, 240, 223, ${flake.opacity})`;
        context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fill();
        if (animate) {
          flake.y += flake.speed;
          flake.x += flake.drift;
          if (flake.y > height + 5) { flake.y = -5; flake.x = Math.random() * width; }
          if (flake.x > width + 5) flake.x = -5;
          if (flake.x < -5) flake.x = width + 5;
        }
      });
      if (animate) window.requestAnimationFrame(() => draw(true));
    }

    window.addEventListener("resize", resize, { passive: true });
    resize();
    if (!prefersReducedMotion) window.requestAnimationFrame(() => draw(true));
  }
  createSnow();
})();
