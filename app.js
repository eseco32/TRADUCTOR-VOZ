"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const source = $("sourceLang"), target = $("targetLang");
  const recognized = $("recognized"), translated = $("translated");
  const start = $("btnStart"), stop = $("btnStop"), clear = $("btnClear");
  const translateButton = $("btnTranslate"), speak = $("btnSpeak"), copy = $("btnCopy");
  const pill = $("pill"), statusText = $("statusText"), net = $("networkPill");
  const voiceStatus = $("voiceStatus"), pwaStatus = $("pwaStatus");

  const setStatus = (state, message) => {
    pill.textContent = state;
    statusText.textContent = message;
  };
  const language = code => code.split("-")[0].toLowerCase();
  const voiceLocales = { en: "en-US", es: "es-AR", pt: "pt-BR", fr: "fr-FR", it: "it-IT", de: "de-DE" };
  const resultButtons = () => {
    const noText = !translated.value.trim();
    copy.disabled = noText;
    speak.disabled = noText || !("speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
  };
  const connectionButtons = () => {
    net.textContent = navigator.onLine ? "● Con conexión" : "● Sin Internet";
    net.classList.toggle("offline", !navigator.onLine);
    translateButton.disabled = !recognized.value.trim() ||
      (!navigator.onLine && language(source.value) !== target.value);
  };

  // --- Traducción ---
  // Mismo servicio que en la versión inicial. No se incluyen claves privadas.
  const ENDPOINT = "https://libretranslate.de/translate";
  let timer = null, pending = null, generation = 0, lastSuccess = null;
  const inputKey = () => JSON.stringify([recognized.value.trim(), language(source.value), target.value]);

  function cancelPending() {
    clearTimeout(timer);
    timer = null;
    generation++;
    pending?.abort();
    pending = null;
  }

  function scheduleTranslation() {
    cancelPending();
    const key = inputKey();
    if (lastSuccess !== key) {
      // Invalidate the saved key too: editing and then undoing must translate again.
      lastSuccess = null;
      translated.value = "";
      resultButtons();
    }
    connectionButtons();
    if (!recognized.value.trim()) {
      lastSuccess = null;
      setStatus("Listo", "Escribí un texto o usá el micrófono.");
      return;
    }
    if (!navigator.onLine && language(source.value) !== target.value) {
      setStatus("Sin Internet", "El texto se conserva. Podrás traducirlo cuando vuelva la conexión.");
      return;
    }
    if (lastSuccess === key) {
      setStatus("Listo", "Traducción actualizada.");
      return;
    }
    setStatus("Pendiente", "Esperando el texto…");
    timer = setTimeout(() => runTranslation(), 700);
  }

  async function runTranslation(force = false) {
    cancelPending();
    const q = recognized.value.trim(), from = language(source.value), to = target.value;
    const key = inputKey();
    if (!q) {
      translated.value = "";
      resultButtons();
      setStatus("Listo", "Escribí un texto o usá el micrófono.");
      return;
    }
    if (!force && lastSuccess === key) return;
    if (lastSuccess !== key) {
      // Una respuesta anterior no debe confundirse con la traducción actual.
      translated.value = "";
      resultButtons();
    }
    if (from === to) {
      translated.value = q;
      lastSuccess = key;
      resultButtons();
      setStatus("Listo", "Los idiomas son iguales; no fue necesario usar Internet.");
      return;
    }
    if (!navigator.onLine) {
      setStatus("Sin Internet", "Conectate y volvé a intentar.");
      return;
    }

    const requestId = generation;
    const controller = new AbortController();
    pending = controller;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 20000);
    setStatus("Traduciendo…", "Enviando el texto al servicio.");
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q, source: from, target: to, format: "text" }),
        signal: controller.signal
      });
      if (!response.ok) {
        const err = new Error("HTTP " + response.status);
        err.http = response.status;
        throw err;
      }
      const data = await response.json();
      if (typeof data.translatedText !== "string") throw new Error("Respuesta inválida");
      if (generation !== requestId || key !== inputKey()) return;
      translated.value = data.translatedText;
      lastSuccess = key;
      resultButtons();
      setStatus("Listo", "Traducción actualizada.");
    } catch (error) {
      if (generation !== requestId || key !== inputKey()) return;
      if (controller.signal.aborted && !timedOut) return;
      const detail = timedOut ? "El servicio tardó demasiado." :
        error.http === 429 ? "Se alcanzó el límite del servicio." :
        error.http ? "El servicio respondió con un error (" + error.http + ")." :
        "No se pudo conectar con LibreTranslate.";
      setStatus("Error", detail + " Usá Traducir / reintentar. Tu texto no se perdió.");
    } finally {
      clearTimeout(timeout);
      if (pending === controller) pending = null;
      connectionButtons();
    }
  }
  recognized.addEventListener("input", scheduleTranslation);
  translated.addEventListener("input", resultButtons);
  translateButton.addEventListener("click", () => runTranslation(true));

  window.addEventListener("online", () => {
    connectionButtons();
    if (recognized.value.trim() && lastSuccess !== inputKey()) scheduleTranslation();
  });
  window.addEventListener("offline", () => {
    cancelPending();
    connectionButtons();
    if (language(source.value) === target.value && recognized.value.trim()) {
      scheduleTranslation();
    } else if (lastSuccess !== inputKey()) {
      setStatus("Sin Internet", "El texto se conserva. La traducción necesita Internet.");
    }
  });

  // --- Reconocimiento de voz ---
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canRecognize = Boolean(Recognition && window.isSecureContext);
  let recognition = null;
  function voiceIdle() {
    recognized.readOnly = false;
    source.disabled = false;
    start.disabled = !canRecognize;
    stop.disabled = true;
  }

  const voiceErrors = {
    "not-allowed": "Permiso de micrófono denegado. Revisá los permisos del sitio.",
    "service-not-allowed": "El navegador no permite utilizar el servicio de voz.",
    "audio-capture": "No se pudo encontrar o utilizar el micrófono.",
    "no-speech": "No se detectó voz. Volvé a tocar Escuchar.",
    network: "El reconocimiento no pudo conectarse al servicio.",
    "language-not-supported": "El reconocimiento no admite este idioma.",
    aborted: "Reconocimiento cancelado."
  };

  function cancelVoice() {
    const previous = recognition;
    recognition = null;
    if (previous) {
      try { previous.abort(); } catch (_) {}
    }
    voiceIdle();
  }

  if (!canRecognize) {
    start.disabled = true;
    voiceStatus.textContent = !window.isSecureContext
      ? "El micrófono necesita HTTPS o localhost. Podés escribir el texto."
      : "Este navegador no admite reconocimiento de voz. Podés escribir y traducir.";
  }

  start.addEventListener("click", () => {
    if (recognition || !canRecognize) return;
    let instance;
    try {
      instance = new Recognition();
      instance.lang = source.value;
      instance.interimResults = true;
      instance.continuous = true;
      instance.maxAlternatives = 1;
    } catch (_) {
      voiceStatus.textContent = "No se pudo iniciar el reconocimiento. Podés escribir el texto.";
      return;
    }

    const prefix = recognized.value.trim();
    let voiceError = false;
    const parts = [];
    recognition = instance;
    recognized.readOnly = true;
    source.disabled = true;
    start.disabled = true;
    stop.disabled = false;
    voiceStatus.textContent = "Iniciando el micrófono…";
    instance.onstart = () => {
      if (recognition === instance) voiceStatus.textContent = "Escuchando… Hablá cerca del micrófono.";
    };
    instance.onresult = event => {
      if (recognition !== instance) return;
      parts.length = event.results.length;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        parts[i] = event.results[i][0].transcript;
      }
      recognized.value = [prefix, ...parts].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      scheduleTranslation();
    };
    instance.onerror = event => {
      if (recognition !== instance) return;
      voiceError = true;
      voiceStatus.textContent = voiceErrors[event.error] || "Error de voz: " + event.error;
      recognition = null;
      voiceIdle();
      try { instance.abort(); } catch (_) {}
    };
    instance.onend = () => {
      if (recognition !== instance) return;
      recognition = null;
      voiceIdle();
      if (!voiceError) voiceStatus.textContent = "Micrófono detenido.";
    };
    try {
      instance.start();
    } catch (_) {
      recognition = null;
      voiceIdle();
      voiceStatus.textContent = "No se pudo iniciar el micrófono. Verificá los permisos o escribí el texto.";
    }
  });

  stop.addEventListener("click", () => {
    if (!recognition) return;
    stop.disabled = true;
    voiceStatus.textContent = "Deteniendo el micrófono…";
    try { recognition.stop(); } catch (_) { cancelVoice(); voiceStatus.textContent = "Micrófono detenido."; }
  });

  clear.addEventListener("click", () => {
    cancelVoice();
    cancelPending();
    lastSuccess = null;
    recognized.value = translated.value = "";
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (canRecognize) voiceStatus.textContent = "";
    resultButtons();
    connectionButtons();
    setStatus("Listo", "Texto borrado.");
  });
  source.addEventListener("change", scheduleTranslation);
  target.addEventListener("change", () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    scheduleTranslation();
  });

  // --- Lectura y copia ---
  speak.addEventListener("click", () => {
    const text = translated.value.trim();
    if (!text || !("speechSynthesis" in window)) return;
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voiceLocales[target.value] || target.value;
      utterance.onerror = event => {
        if (event.error !== "canceled" && event.error !== "interrupted") {
          setStatus("Error", "No hay una voz disponible o no se pudo reproducir.");
        }
      };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (_) {
      setStatus("Error", "No se pudo iniciar la lectura.");
    }
  });
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(translated.value);
      setStatus("Copiado", "Traducción copiada al portapapeles.");
    } catch (_) {
      translated.focus();
      translated.select();
      setStatus("Copiar", "Texto seleccionado. Usá la opción Copiar de tu dispositivo.");
    }
  });

  // --- Instalación de la PWA ---
  const installButton = $("btnInstall"), help = $("installHelp");
  const standalone = window.matchMedia("(display-mode: standalone)");
  let installPrompt = null, installed = standalone.matches || window.navigator.standalone === true;
  const installVisibility = () => {
    installButton.hidden = installed;
    if (installed) {
      help.hidden = true;
      installButton.setAttribute("aria-expanded", "false");
    }
  };
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    if (!installed) installButton.hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    installPrompt = null;
    installVisibility();
  });
  standalone.addEventListener?.("change", event => {
    if (event.matches) { installed = true; installVisibility(); }
  });
  installVisibility();
  installButton.addEventListener("click", async () => {
    if (installPrompt) {
      const prompt = installPrompt;
      installPrompt = null;
      try {
        await prompt.prompt();
        await prompt.userChoice;
        return;
      } catch (_) {
        // Si el diálogo nativo no está disponible, mostrar ayuda manual.
      }
    }
    help.hidden = !help.hidden;
    installButton.setAttribute("aria-expanded", String(!help.hidden));
  });

  // --- Caché, registro y actualización ---
  const updateBox = $("updateBox"), updateButton = $("btnUpdate");
  if ("serviceWorker" in navigator && window.isSecureContext) {
    let registration, reloadRequested = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloadRequested) location.reload();
      else if (navigator.serviceWorker.controller) pwaStatus.textContent = "Interfaz guardada para abrir sin conexión.";
    });
    const showWaiting = () => {
      if (registration?.waiting && navigator.serviceWorker.controller) updateBox.hidden = false;
    };
    const watchWorker = worker => {
      if (!worker) return;
      const check = () => {
        if (worker.state === "installed") showWaiting();
        if (worker.state === "redundant" && !navigator.serviceWorker.controller) {
          pwaStatus.textContent = "No se pudo guardar la interfaz para usar sin conexión.";
        }
      };
      worker.addEventListener("statechange", check);
      check();
    };
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
      .then(reg => {
        registration = reg;
        showWaiting();
        watchWorker(reg.installing);
        reg.addEventListener("updatefound", () => watchWorker(reg.installing));
        if (navigator.serviceWorker.controller) pwaStatus.textContent = "Interfaz guardada para abrir sin conexión.";
        navigator.serviceWorker.ready.then(() => {
          pwaStatus.textContent = "Interfaz guardada para abrir sin conexión.";
        });
      })
      .catch(error => {
        console.warn("Service Worker:", error);
        pwaStatus.textContent = "No se pudo registrar el guardado sin conexión. Abrí por HTTPS y recargá.";
      });
    updateButton.addEventListener("click", () => {
      if (!registration?.waiting) { location.reload(); return; }
      reloadRequested = true;
      updateButton.disabled = true;
      updateButton.textContent = "Actualizando…";
      registration.waiting.postMessage({ type: "SKIP_WAITING" });
    });
  } else {
    pwaStatus.textContent = "La instalación y el guardado sin conexión requieren HTTPS o localhost.";
  }

  resultButtons();
  connectionButtons();
})();
