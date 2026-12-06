const statusTitle = document.querySelector("#status-title");
const statusCopy = document.querySelector("#status-copy");
const statusDot = document.querySelector("#status-dot");
const plannedNote = document.querySelector("#planned-note");
const blockedSites = document.querySelector("#blocked-sites");
const allowedSites = document.querySelector("#allowed-sites");
const allowOnly = document.querySelector("#allow-only");
const saveStatus = document.querySelector("#save-status");
const blockAppChoices = {
  instagram: ["instagram.com"],
  tiktok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be"],
  reddit: ["reddit.com"],
  x: ["x.com"],
  facebook: ["facebook.com"],
  twitch: ["twitch.tv"],
  discord: ["discord.com"],
  netflix: ["netflix.com"],
  pinterest: ["pinterest.com"],
};
const presetDomains = new Set(Object.values(blockAppChoices).flat());
const studySiteNames = {
  instagram: ["instagram.com"],
  tiktok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be"],
  reddit: ["reddit.com"],
  x: ["x.com"],
  facebook: ["facebook.com"],
  twitch: ["twitch.tv"],
  discord: ["discord.com"],
  netflix: ["netflix.com"],
  pinterest: ["pinterest.com"],
  "google docs": ["docs.google.com"],
  "google drive": ["drive.google.com"],
  "google classroom": ["classroom.google.com"],
  "google scholar": ["scholar.google.com"],
  "google meet": ["meet.google.com"],
  gmail: ["mail.google.com"],
  moodle: ["moodle.org"],
  wikipedia: ["wikipedia.org"],
  "khan academy": ["khanacademy.org"],
  coursera: ["coursera.org"],
  edx: ["edx.org"],
  quizlet: ["quizlet.com"],
  notion: ["notion.so"],
  github: ["github.com"],
  "stack overflow": ["stackoverflow.com"],
  jstor: ["jstor.org"],
  "microsoft teams": ["teams.microsoft.com"],
  "microsoft 365": ["office.com"],
  onedrive: ["onedrive.live.com"],
  zoom: ["zoom.us"],
  chatgpt: ["chatgpt.com", "chat.openai.com"],
};

function splitSites(value) {
  return value.split(/[\n,]+/).map((site) => site.trim()).filter(Boolean);
}

function resolveSiteEntries(value) {
  const domains = [];
  const unrecognized = [];
  for (const entry of splitSites(value)) {
    const knownDomains = studySiteNames[entry.toLocaleLowerCase().replace(/\s+/g, " ")];
    if (knownDomains) {
      domains.push(...knownDomains);
      continue;
    }
    try {
      const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(entry) ? entry : `https://${entry}`;
      const url = new URL(candidate);
      const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
      if (!["http:", "https:"].includes(url.protocol) || !host.includes(".") || url.username || url.password) throw new Error("Not a website domain");
      domains.push(host);
    } catch {
      unrecognized.push(entry);
    }
  }
  return { domains: [...new Set(domains)], unrecognized };
}

function permissionDomains(values) {
  return [...new Set(values.flatMap((value) => {
    try {
      const url = new URL(value.includes("://") ? value : `https://${value}`);
      const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
      const isIpOrLocal = host === "localhost" || host.includes(":") || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host);
      return host ? [`*://${isIpOrLocal ? host : `*.${host}`}/*`] : [];
    } catch {
      return [];
    }
  }))];
}

function send(message) {
  return new Promise((resolve) => chrome.runtime.sendMessage(message, (response) => {
    if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
    else resolve(response ?? { ok: false, error: "No response from the focus service." });
  }));
}

function render(state) {
  const session = state?.activeSession;
  const active = Boolean(session);
  statusTitle.textContent = !active ? "No session running" : session.blockingActive ? "Site blocking is active" : session.pausedAt ? "Focus session is paused" : "Focus session is active";
  statusCopy.textContent = !active
    ? state?.permissionsGranted
      ? "Start a screen or paper focus session in StudyLoop to turn on site blocking."
      : "Save your site list below to grant Chrome access before starting a screen or paper focus session."
    : session.blockingActive
      ? `Configured sites are blocked during this ${session.plannedMinutes}-minute focus block.`
      : session.pausedAt
          ? "Site blocking is paused until you resume the session."
          : !state.permissionsGranted
            ? "Chrome site access is not granted. Save your site list below to enable blocking."
          : state.settings?.allowOnlyMode && !state.settings.allowedSites?.length
            ? "Add at least one study site before enabling allow-only mode."
            : "Your blocked-sites list is empty, so no sites are blocked.";
  statusDot.classList.toggle("active", Boolean(session?.blockingActive));
  plannedNote.hidden = !session?.plannedEndReached || !session?.blockingActive;
  document.querySelector("#open-session").textContent = active ? "Open live session" : "Open StudyLoop";
  document.querySelector("#open-session").href = active ? "http://127.0.0.1:5173/session" : "http://127.0.0.1:5173/";
  if (state?.settings) {
    const currentSites = new Set(state.settings.blockedSites);
    for (const checkbox of document.querySelectorAll("[data-block-app]")) {
      checkbox.checked = blockAppChoices[checkbox.dataset.blockApp].some((domain) => currentSites.has(domain));
    }
    blockedSites.value = state.settings.blockedSites.filter((domain) => !presetDomains.has(domain)).join("\n");
    allowedSites.value = state.settings.allowedSites.join("\n");
    allowOnly.checked = state.settings.allowOnlyMode;
  }
}

document.querySelector("#settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  saveStatus.textContent = "Saving…";
  const selectedAppDomains = [...document.querySelectorAll("[data-block-app]:checked")]
    .flatMap((checkbox) => blockAppChoices[checkbox.dataset.blockApp] ?? []);
  const additionalBlocked = resolveSiteEntries(blockedSites.value);
  const allowed = resolveSiteEntries(allowedSites.value);
  if (additionalBlocked.unrecognized.length || allowed.unrecognized.length) {
    const invalid = [...additionalBlocked.unrecognized, ...allowed.unrecognized].slice(0, 3).join(", ");
    saveStatus.textContent = `Couldn’t recognize ${invalid}. Type a supported site name or paste its domain (for example, lms.college.edu).`;
    return;
  }
  if (allowOnly.checked && allowed.domains.length === 0) {
    saveStatus.textContent = "Add at least one study site to keep open before turning on allow-only mode.";
    allowedSites.focus();
    return;
  }
  const settings = {
    blockedSites: [...new Set([...selectedAppDomains, ...additionalBlocked.domains])],
    allowedSites: allowed.domains,
    allowOnlyMode: allowOnly.checked,
  };
  let permissionsGranted = true;
  try {
    const origins = settings.allowOnlyMode ? ["*://*/*"] : permissionDomains(settings.blockedSites);
    permissionsGranted = origins.length === 0 || await chrome.permissions.request({ origins });
  } catch {
    permissionsGranted = false;
  }
  if (!permissionsGranted) {
    saveStatus.textContent = "Chrome access wasn’t granted, so your current site settings are unchanged.";
    return;
  }
  const response = await send({ type: "SAVE_SETTINGS", settings });
  if (response?.ok) {
    render(response);
    saveStatus.textContent = "Saved. Changes apply now during an active screen or paper session.";
  } else {
    saveStatus.textContent = response?.error ?? "Couldn’t save the site list.";
  }
});

send({ type: "GET_STATE" }).then((state) => {
  if (state?.ok) render(state);
  else {
    statusTitle.textContent = "Focus settings unavailable";
    statusCopy.textContent = "Reload the extension from chrome://extensions and try again.";
  }
});
