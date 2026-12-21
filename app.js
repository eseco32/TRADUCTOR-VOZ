"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const source = $("sourceLang"), target = $("targetLang"), engine = $("engine");
  const localAPI = window.Translator;
  const localSupported = !!(localAPI && typeof localAPI.availability === "function" && typeof localAPI.create === "function");
  const mayUseLocal = () => engine.value !== "online" && localSupported;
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
      (!navigator.onLine && !mayUseLocal() && language(source.value) !== target.value);
  };

  // --- Preferencias privadas y consumo de MyMemory ---
  // Guardar preferencias, correo optativo y contador numérico, nunca los textos.
  const PREF_KEY = "traductor-voz:preferences";
  const EMAIL_KEY = "traductor-voz:mymemory-email";
  const USAGE_KEY = "traductor-voz:usage";
  const emailInput = $("mymemoryEmail");
  const emailStatus = $("emailStatus"), emailForm = $("emailSettings");
  const usageText = $("usageText"), usageMode = $("usageMode");
  const usageMeter = $("usageMeter"), quotaWarning = $("quotaWarning");
  const validEmail = value => typeof value === "string" && value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);
  const readStorage = key => {
    try { return window.localStorage.getItem(key); } catch (_) { return null; }
  };
  const writeStorage = (key, value) => {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
      return true;
    } catch (_) { return false; }
  };
  const safeJSON = value => {
    try { return JSON.parse(value); } catch (_) { return null; }
  };
  const pref = safeJSON(readStorage(PREF_KEY));
  if (pref) {
    if (["es-AR","es-ES","en-US","pt-BR","fr-FR","it-IT","de-DE"].includes(pref.source)) source.value = pref.source;
    if (["en","es","pt","fr","it","de"].includes(pref.target)) target.value = pref.target;
    if (["auto","online","local"].includes(pref.engine)) engine.value = pref.engine;
  }
  const savePreferences = () => writeStorage(PREF_KEY, JSON.stringify({
    source: source.value, target: target.value, engine: engine.value
  }));

  const savedEmail = readStorage(EMAIL_KEY);
  let activeEmail = validEmail(savedEmail) ? savedEmail : "";
  emailInput.value = activeEmail;
  emailStatus.textContent = activeEmail ? "Correo activo en esta instalación." : "Sin correo configurado.";

  // Estimación de lo enviado (o intentado), según el día local.
  // No es el saldo oficial: MyMemory determina el conteo y la cuota.
  const localDay = () => {
    const now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth()+1).padStart(2,"0") + "-" + String(now.getDate()).padStart(2,"0");
  };
  let usage = { day: localDay(), count: 0 };
  const validUsage = record => !!record && typeof record.day === "string" &&
    Number.isSafeInteger(record.count) && record.count >= 0;
  function currentUsage() {
    const day = localDay();
    if (usage.day !== day) usage = { day, count: 0 };
    const stored = safeJSON(readStorage(USAGE_KEY));
    if (validUsage(stored) && stored.day === day) usage.count = Math.max(usage.count, stored.count);
    return usage;
  }
  const fmt = number => new Intl.NumberFormat("es-AR",{maximumFractionDigits:0,useGrouping:"always"}).format(number);
  function renderUsage() {
    const count = currentUsage().count;
    const limit = activeEmail ? 50000 : 5000;
    usageText.textContent = fmt(count) + " / " + fmt(limit) + " caracteres";
    usageMode.textContent = activeEmail
      ? "Correo activo. Límite diario anunciado por MyMemory: 50.000 caracteres."
      : "Sin correo. Límite diario anunciado por MyMemory: 5.000 caracteres.";
    usageMeter.max = limit;
    usageMeter.value = Math.min(count,limit);
    quotaWarning.hidden = count < limit * 0.8;
    quotaWarning.textContent = count >= limit
      ? "La estimación llegó al límite anunciado. El servidor decide la cuota real; podés probar el motor local."
      : "Te estás acercando al límite diario anunciado.";
    if (!activeEmail && count >= limit * 0.8) quotaWarning.textContent += " Podés configurar tu correo para solicitar una cuota mayor.";
  }
  function recordOnlineAttempt(text) {
    const record = currentUsage();
    record.count = Math.min(Number.MAX_SAFE_INTEGER, record.count + Array.from(text).length);
    writeStorage(USAGE_KEY, JSON.stringify(record));
    renderUsage();
  }
  function setActiveEmail(value, message) {
    if (activeEmail !== value && (timer !== null || pending !== null)) {
      // No seguir enviando fragmentos de una consulta con el consentimiento anterior.
      cancelPending();
      setStatus("Configuración", "Correo actualizado. Tocá Traducir / reintentar para continuar.");
    }
    activeEmail = value;
    emailInput.value = value;
    emailStatus.textContent = message;
    renderUsage();
  }
  emailForm.addEventListener("submit", event => {
    event.preventDefault();
    const address = emailInput.value.trim();
    if (!validEmail(address)) {
      emailStatus.textContent = "Ingresá una dirección válida o usá Quitar correo.";
      return;
    }
    const persisted = writeStorage(EMAIL_KEY,address);
    setActiveEmail(address, persisted
      ? "Correo guardado y activado. Se enviará solo a MyMemory en las consultas en línea."
      : "Correo activado solo durante esta sesión: no se pudo guardar en el navegador.");
  });
  $("removeEmail").addEventListener("click", () => {
    const persisted = writeStorage(EMAIL_KEY,null);
    setActiveEmail("", persisted
      ? "Correo eliminado. Las próximas consultas serán sin correo."
      : "Correo desactivado en esta sesión. No se pudo borrar el almacenamiento; revisá los datos del sitio antes de cerrar.");
  });
  window.addEventListener("focus", renderUsage);
  document.addEventListener?.("visibilitychange", renderUsage);
  window.addEventListener("storage", event => {
    if (event.key === EMAIL_KEY || event.key === null) {
      const nextEmail = readStorage(EMAIL_KEY);
      const address = validEmail(nextEmail) ? nextEmail : "";
      if (address !== activeEmail) setActiveEmail(address,"Correo actualizado desde otra ventana.");
    }
    if (event.key === USAGE_KEY || event.key === null) renderUsage();
  });
  renderUsage();

  // --- Traducción ---
  // MyMemory: API pública, 500 bytes por consulta. Correo optativo sin claves privadas.
  const ENDPOINT = "https://api.mymemory.translated.net/get";
  // Caché efímera de fragmentos para no repetir las mismas consultas.
  const segmentCache = new Map();
  const utf8 = new TextEncoder();
  const MAX_BYTES = 450;
  const splitSegments = text => {
    const pieces = [];
    // Mantener oraciones y saltos como límites estables al dictar.
    const units = text.match(/[^.!?\n]+[.!?]*|[.!?]+|\n+/gu) || [text];
    for (const unit of units) {
      if (!unit.trim()) { pieces.push({ text: unit, whitespace: true }); continue; }
      let chunk = "";
      for (const word of (unit.match(/\S+\s*|\s+/gu) || [])) {
        if (utf8.encode(chunk + word).length <= MAX_BYTES) { chunk += word; continue; }
        if (chunk) { pieces.push({ text: chunk }); chunk = ""; }
        // Incluso una palabra excepcionalmente larga respeta el límite UTF-8.
        for (const char of word) {
          if (utf8.encode(chunk + char).length > MAX_BYTES) { pieces.push({ text: chunk }); chunk = ""; }
          chunk += char;
        }
      }
      if (chunk) pieces.push({ text: chunk });
    }
    return pieces;
  };

  function decodeEntities(value) {
    const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
    return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, key) => {
      if (key[0] !== "#") return named[key.toLowerCase()] ?? match;
      const n = key[1].toLowerCase() === "x" ? parseInt(key.slice(2),16) : Number(key.slice(1));
      return n >= 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : match;
    });
  }

  async function translateOnline(q, from, to, controller, isCurrent) {
    if (!navigator.onLine) { const error = new Error("Sin internet"); error.kind = "offline"; throw error; }
    let output = "";
    for (const piece of splitSegments(q)) {
      if (!isCurrent()) throw new DOMException("Cancelado", "AbortError");
      const text = piece.text.trim();
      if (piece.whitespace || !text) { output += piece.text; continue; }
      const lead = piece.text.match(/^\s*/u)[0], tail = piece.text.match(/\s*$/u)[0];
      const cacheKey = JSON.stringify([from,to,text]);
      let result = segmentCache.get(cacheKey);
      if (result === undefined) {
        const url = new URL(ENDPOINT);
        const params = new URLSearchParams({ q: text, langpair: from + "|" + to, mt: "1" });
        if (activeEmail) params.set("de",activeEmail);
        url.search = params.toString();
        recordOnlineAttempt(text);
        const response = await fetch(url.href, {
          signal: controller.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"
        });
        if (!response.ok) { const error = new Error("HTTP " + response.status); error.http = response.status; throw error; }
        const data = await response.json();
        const code = Number(data.responseStatus);
        if (data.quotaFinished || code === 429) { const error = new Error("Cuota diaria"); error.kind = "quota"; throw error; }
        if (code !== 200 || typeof data.responseData?.translatedText !== "string" || !data.responseData.translatedText.trim()) {
          const error = new Error("Respuesta inválida"); error.http = Number.isFinite(code) ? code : undefined; throw error;
        }
        result = decodeEntities(data.responseData.translatedText).trim();
        if (!isCurrent()) throw new DOMException("Cancelado", "AbortError");
        if (segmentCache.size >= 160) segmentCache.delete(segmentCache.keys().next().value);
        segmentCache.set(cacheKey,result);
      }
      output += lead + result + tail;
    }
    return output;
  }

  async function tryLocal(q, from, to, force, controller, isCurrent) {
    if (!localSupported) return null;
    const options = { sourceLanguage: from, targetLanguage: to };
    const state = await localAPI.availability(options);
    if (!isCurrent()) throw new DOMException("Cancelado", "AbortError");
    if (state === "unavailable") return null;
    // No descargar modelos automáticamente. Solo cuando el usuario eligió local
    // y presionó Traducir, con la activación del gesto del usuario.
    if (state !== "available" && !(engine.value === "local" && force)) return null;
    const translator = await localAPI.create({ ...options, signal: controller.signal,
      monitor(m) {
        m.addEventListener("downloadprogress", event => {
          if (isCurrent()) setStatus("Preparando idioma…", "Descarga local: " + Math.round(event.loaded * 100) + "%");
        });
      }
    });
    try {
      if (!isCurrent()) throw new DOMException("Cancelado", "AbortError");
      let result = await translator.translate(q, { signal: controller.signal });
      return result;
    } finally { translator.destroy?.(); }
  }
  let timer = null, pending = null, generation = 0, lastSuccess = null;
  const inputKey = () => JSON.stringify([recognized.value.trim(), language(source.value), target.value, engine.value]);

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
    if (!navigator.onLine && !mayUseLocal() && language(source.value) !== target.value) {
      setStatus("Sin Internet", "El texto se conserva. Podrás traducirlo cuando vuelva la conexión.");
      return;
    }
    if (lastSuccess === key) {
      setStatus("Listo", "Traducción actualizada.");
      return;
    }
    setStatus("Pendiente", "Esperando el texto…");
    timer = setTimeout(() => runTranslation(), 950);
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
    if (!navigator.onLine && !mayUseLocal()) {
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
    }, engine.value === "local" && force ? 180000 : 45000);
    setStatus("Traduciendo…", "Preparando la traducción.");
    const isCurrent = () => generation === requestId && key === inputKey() && !controller.signal.aborted;
    try {
      let result = null, used = "MyMemory";
      if (mayUseLocal()) {
        try { result = await tryLocal(q, from, to, force, controller, isCurrent); }
        catch (error) {
          if (!isCurrent()) throw error;
          if (engine.value === "local") { error.kind = "local"; throw error; }
        }
        if (typeof result === "string" && result.trim()) used = "en dispositivo";
        else result = null;
      }
      if (result === null && engine.value === "local") {
        const error = new Error("Motor local no disponible o idioma sin descargar"); error.kind = "local"; throw error;
      }
      if (result === null) {
        setStatus("Traduciendo…", "Consultando MyMemory.");
        result = await translateOnline(q, from, to, controller, isCurrent);
      }
      if (!isCurrent()) return;
      translated.value = result;
      lastSuccess = key;
      resultButtons();
      setStatus("Listo", "Traducción actualizada (" + used + ").");
    } catch (error) {
      if (generation !== requestId || key !== inputKey()) return;
      if (controller.signal.aborted && !timedOut) return;
      const detail = timedOut ? "El servicio tardó demasiado." :
        error.kind === "quota" || error.http === 429
          ? (activeEmail ? "MyMemory informó que se alcanzó su límite gratuito. Podés usar el motor local o esperar."
                         : "MyMemory informó que se alcanzó su límite gratuito. Podés configurar tu correo para solicitar una cuota mayor.") :
        error.kind === "local" ? "Motor local no disponible o idioma sin descargar. Probá con Traducir / reintentar o elegí En línea." :
        error.kind === "offline" ? "Necesitás conexión o un motor local listo." :
        error.http ? "MyMemory respondió con un error (" + error.http + ")." :
        "No se pudo conectar con MyMemory.";
      setStatus("Error", detail + " Tu texto no se perdió.");
    } finally {
      clearTimeout(timeout);
      if (pending === controller) pending = null;
      connectionButtons();
    }
  }
  recognized.addEventListener("input", scheduleTranslation);
  engine.addEventListener("change", () => { savePreferences(); scheduleTranslation(); });
  translated.addEventListener("input", resultButtons);
  translateButton.addEventListener("click", () => runTranslation(true));

  window.addEventListener("online", () => {
    connectionButtons();
    if (recognized.value.trim() && lastSuccess !== inputKey()) scheduleTranslation();
  });
  window.addEventListener("offline", () => {
    cancelPending();
    connectionButtons();
    if ((language(source.value) === target.value || mayUseLocal()) && recognized.value.trim()) {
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
      // Evitar consultas repetidas para resultados provisionales.
      const hasFinal = Array.from(event.results).slice(event.resultIndex).some(part => part.isFinal);
      const allFinal = Array.from(event.results).every(part => part.isFinal);
      if (hasFinal && allFinal) scheduleTranslation();
      else {
        cancelPending();
        if (lastSuccess !== inputKey()) {
          lastSuccess = null; translated.value = ""; resultButtons();
          setStatus("Escuchando…", "Esperando que termine la frase.");
        }
        connectionButtons();
      }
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
      if (recognized.value.trim() && lastSuccess !== inputKey()) scheduleTranslation();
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
    segmentCache.clear();
    recognized.value = translated.value = "";
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (canRecognize) voiceStatus.textContent = "";
    resultButtons();
    connectionButtons();
    setStatus("Listo", "Texto borrado.");
  });
  source.addEventListener("change", () => { savePreferences(); scheduleTranslation(); });
  target.addEventListener("change", () => {
    savePreferences();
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
