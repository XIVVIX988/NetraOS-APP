// Copy and call-to-action text for sections being built out.
// Account data is kept in memory and saved online; see app-storage.js.
const appStorage = window.NetraStorage;
const pageDescriptions = {
  Inventory: {
    eyebrow: "YOUR BALANCE SHEET",
    title: "Know what you own.",
    body: "Bring your accounts, assets, and liabilities into one clear picture. Your net worth is the score that matters over time.",
    action: "Add an account",
    glyph: "▤"
  },
  "Power-Up": {
    eyebrow: "INCOME & BUDGET",
    title: "Give every shilling a job.",
    body: "Track what’s coming in, plan what’s going out, and keep your monthly budget moving toward your priorities.",
    action: "Set up your budget",
    glyph: "◎"
  },
  Quests: {
    eyebrow: "GOALS WITH MOMENTUM",
    title: "Make progress visible.",
    body: "Your active goals live here. Keep up to four quests in motion and turn steady habits into lasting wins.",
    action: "Create a quest",
    glyph: "◎"
  },
  Stats: {
    eyebrow: "YOUR FINANCIAL SIGNALS",
    title: "See the full pattern.",
    body: "Explore the trends behind your cash flow, savings rate, and net worth. Small signals can guide your next move.",
    action: "Explore your stats",
    glyph: "▥"
  },
  Achievements: {
    eyebrow: "MILESTONES EARNED",
    title: "Progress worth keeping.",
    body: "Mark the habits and milestones that move your financial life forward. Your next achievement is already taking shape.",
    action: "View achievements",
    glyph: "◇"
  }
};

// Cache shared DOM roots and local storage keys used by the app's page modules.
const navItems = [...document.querySelectorAll("[data-page]")];
const content = document.querySelector("#page-content");
content?.addEventListener("click", event => {
  const seeAllStats = event.target.closest('[aria-label="See all financial stats"]');
  if (!seeAllStats || !content.contains(seeAllStats)) return;
  showPage("Stats");
});
const crumb = document.querySelector("#crumb-page");
const publicShell = document.querySelector("#public-shell");
const appShell = document.querySelector(".app-shell");
let activePowerTab = "income";
let activeQuestFilter = "active";
let spendingListExpanded = false;
let budgetListExpanded = false;
let activeAchievementFilter = "earned";
let activeSettingsTab = "profile";
let settingsMobileView = "menu", settingsMobileTitle = "Settings", settingsMobileSection = "";
const settingsMobileIcons = {
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.5c-.5-.9-1.4-1.3-2.5-1.3-1.4 0-2.4.7-2.4 1.8 0 2.6 5 1.2 5 3.8 0 1.1-1.1 1.9-2.6 1.9-1.2 0-2.2-.5-2.7-1.4M12 6.5v1.7M12 15.8v1.7"/>',
  bell: '<path d="M6 17v-6a6 6 0 0 1 12 0v6l1.5 1.5h-15z"/><path d="M10 21h4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>'
};
const settingsMobileGroups = [
  ["Account", [["profile", "", "Profile", "user"]]],
  ["General", [["appearance", "", "Appearance", "sun"], ["currency", "", "Currency & tax", "coin"], ["privacy", "reminders", "Reminders", "bell"]]],
  ["Security", [["privacy", "security", "Session & passkeys", "lock"]]],
  ["Data", [["backups", "", "Backups & downloads", "download"], ["privacy", "danger", "Reset or delete data", "trash"]]]
];
function renderSettingsMobileMenu() {
  const svg = (paths, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths}</svg>`;
  const groups = settingsMobileGroups.map(([title, rows]) => `<section class="settings-menu-group"><h3>${title}</h3><div class="settings-menu-card">${rows.map(([tab, section, label, icon]) => `<button class="settings-menu-row" type="button" data-settings-go="${tab}" data-settings-section="${section}" data-menu-title="${escapeHTML(label)}"><span class="settings-menu-icon">${svg(settingsMobileIcons[icon])}</span><span class="settings-menu-label">${escapeHTML(label)}</span>${svg('<path d="M9 6l6 6-6 6"/>', "settings-menu-chevron")}</button>`).join("")}</div></section>`).join("");
  return `<nav class="settings-menu" aria-label="Settings sections">${groups}</nav>`;
}
let settingsTabsMediaQuery = null;
let settingsTabsMediaHandler = null;

// Shared icons. Inline SVG is centred by the button's own grid, unlike the old text arrows (⌃ ⌄).
const chevronIcon = '<svg class="chev-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>';
const plusIcon = '<svg class="plus-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>';
const questNavigationIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>';
const phoneQuery = window.matchMedia("(max-width: 760px)");

// Ask before anything that loses work. Resolves to "confirm", "alt", or "" when the person backs out.
function confirmAction({ title, text = "", confirm, alt = "", cancel = "Cancel", danger = false }) {
  return new Promise(resolve => {
    const dialog = document.createElement("dialog");
    dialog.className = "inventory-dialog confirm-dialog";
    dialog.setAttribute("aria-labelledby", "confirm-dialog-title");
    dialog.setAttribute("aria-describedby", "confirm-dialog-text");
    dialog.innerHTML = `<div class="inventory-form">
      <h2 id="confirm-dialog-title">${escapeHTML(title)}</h2>
      <p id="confirm-dialog-text">${escapeHTML(text)}</p>
      <footer class="inventory-dialog-actions">
        <button class="inventory-cancel" type="button" data-confirm-choice="">${escapeHTML(cancel)}</button>
        ${alt ? `<button class="inventory-cancel" type="button" data-confirm-choice="alt">${escapeHTML(alt)}</button>` : ""}
        <button class="inventory-submit${danger ? " danger" : ""}" type="button" data-confirm-choice="confirm">${escapeHTML(confirm)}</button>
      </footer></div>`;
    let choice = "";
    dialog.addEventListener("click", event => {
      const button = event.target.closest("[data-confirm-choice]");
      if (button) choice = button.dataset.confirmChoice;
      if (button || event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => { dialog.remove(); resolve(choice); }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector("[data-confirm-choice]").focus();
  });
}

// What each form held when it opened, so we can tell whether anything was typed.
const formBaselines = new WeakMap();
function formValues(form) {
  const values = [...new FormData(form)].filter(([name]) => !["themeMode", "accentProfile", "privacyShield"].includes(name))
    .map(([name, value]) => [name, value instanceof File ? value.name : value]);
  const shield = form.elements.privacyShield;
  if (shield) values.push(["privacyShield", shield.checked !== appShell.classList.contains("privacy-mode")]);
  return JSON.stringify(values);
}
function isFormChanged(form) { return Boolean(form && formBaselines.has(form) && formBaselines.get(form) !== formValues(form)); }

// Entry forms: closing by accident (outside tap, ×, Escape, Back) asks first once something is typed.
function guardFormDialog(dialog) {
  const form = dialog.querySelector("form");
  window.setTimeout(() => formBaselines.set(form, formValues(form)), 0);
  dialog.addEventListener("cancel", event => {
    if (!isFormChanged(form)) return;
    event.preventDefault();
    requestDialogClose(dialog);
  });
}
async function requestDialogClose(dialog) {
  if (isFormChanged(dialog.querySelector("form"))) {
    const choice = await confirmAction({ title: "Discard what you typed?", text: "This hasn’t been saved yet.", confirm: "Discard", cancel: "Keep editing", danger: true });
    if (choice !== "confirm") return;
  }
  if (dialog.open) dialog.close();
}

// Settings: leaving with unsaved changes offers to save them.
let settingsAfterSave = null, settingsHoldOpen = false;
function unsavedSettingsForm() {
  if (crumb.textContent !== "Settings") return null;
  return [content.querySelector("[data-account-form='settings']"), content.querySelector(".is-editing .settings-profile-form")].find(isFormChanged) || null;
}
function holdForUnsavedSettings(next) {
  if (settingsHoldOpen) return true;
  const form = unsavedSettingsForm();
  if (!form) return false;
  settingsHoldOpen = true;
  confirmAction({ title: "Save your changes?", text: "You changed a setting but haven’t saved it yet.", confirm: "Save", alt: "Discard", cancel: "Keep editing" }).then(choice => {
    settingsHoldOpen = false;
    if (choice === "alt") { formBaselines.delete(form); next(); }
    else if (choice === "confirm" && form.reportValidity()) { settingsAfterSave = next; form.requestSubmit(); }
  });
  return true;
}

// The address keeps one entry per screen, so the phone's Back button can step through them.
let routeHash = "", settingsDetailEntry = false, settingsReturnToMenu = null;
function setRoute(hash) {
  routeHash = hash;
  // The tour walks through many pages; it must not fill the history.
  if (appTourState) window.history.replaceState(null, "", `#${hash}`);
  else window.location.hash = hash;
}

// Phone only: which cards on each page may collapse. Anything not listed stays open with no toggle.
// "all" means every card on that page. Desktop keeps its existing behaviour.
const phoneCollapseRules = {
  Dashboard: [],
  Inventory: ["assets", "liabilities", "accounts"],
  "Power-Up": [],
  Quests: [],
  Stats: ["income & outflow", "budget vs. actual", "asset mix", "quest progress"],
  Achievements: [],
  Contact: [],
  Profile: [],
  Settings: "all"
};

function cardTitle(card) {
  const source = card.querySelector(":scope > .panel-heading h2, :scope > [data-card-collapse-heading] h2, :scope > h2, :scope > h3");
  if (!source) return "";
  const clone = source.cloneNode(true);
  clone.querySelectorAll(".count-badge, small, .inventory-account-count").forEach(extra => extra.remove());
  return clone.textContent.trim().replace(/\s+/g, " ").toLowerCase();
}

function cardCollapsesOnPhone(card) {
  const rule = phoneCollapseRules[crumb.textContent.trim()];
  if (rule === "all") return true;
  if (!Array.isArray(rule)) return false;
  return rule.includes(cardTitle(card));
}

function setPhoneToggleState(card, expanded) {
  card.classList.toggle("phone-expanded", expanded);
  const toggle = card.querySelector(".phone-panel-toggle");
  if (!toggle) return;
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.setAttribute("aria-label", expanded ? "Collapse section details" : "Expand section details");
  const text = toggle.querySelector(".toggle-text");
  if (text) text.textContent = expanded ? "Hide" : "Show";
}

function clearInformationCardCollapse(root) {
  root.querySelectorAll(".card-collapse-toggle, .phone-panel-toggle").forEach(toggle => toggle.remove());
  root.querySelectorAll("[data-card-collapsible], .card-is-collapsed, .phone-expanded, .phone-collapsible").forEach(card => {
    card.classList.remove("card-is-collapsed", "phone-expanded", "phone-collapsible");
    delete card.dataset.cardCollapsible;
    delete card.dataset.phoneCollapse;
    delete card.dataset.collapseInitialized;
    card.querySelectorAll(":scope > [data-card-collapsible-body]").forEach(body => {
      body.hidden = false;
      delete body.dataset.cardCollapsibleBody;
    });
    card.querySelectorAll(":scope > [data-card-collapse-heading]").forEach(heading => delete heading.dataset.cardCollapseHeading);
  });
  root.querySelectorAll(".card-collapse-heading").forEach(heading => heading.replaceWith(...heading.childNodes));
}

// Give data and explanation cards their own independent expand/collapse control.
function enhanceInformationCards(root = content) {
  if (!root) return;
  if (crumb?.textContent.trim() === "Quests") {
    clearInformationCardCollapse(root);
    return;
  }
  if (crumb?.textContent.trim() === "Stats") {
    clearInformationCardCollapse(root);
    return;
  }
  if (crumb?.textContent.trim() === "Achievements") {
    clearInformationCardCollapse(root);
    return;
  }
  if (crumb?.textContent.trim() === "Contact") {
    clearInformationCardCollapse(root);
    return;
  }
  if (crumb?.textContent.trim() === "Settings") {
    clearInformationCardCollapse(root);
    return;
  }
  if (crumb?.textContent.trim() === "Inventory") {
    root.querySelectorAll(".card-collapse-toggle, .phone-panel-toggle").forEach(toggle => toggle.remove());
    root.querySelectorAll("[data-card-collapsible], .card-is-collapsed, .phone-expanded, .phone-collapsible").forEach(card => {
      card.classList.remove("card-is-collapsed", "phone-expanded", "phone-collapsible");
      delete card.dataset.cardCollapsible;
      delete card.dataset.phoneCollapse;
      delete card.dataset.collapseInitialized;
      card.querySelectorAll(":scope > [data-card-collapsible-body]").forEach(body => {
        body.hidden = false;
        delete body.dataset.cardCollapsibleBody;
      });
      card.querySelectorAll(":scope > [data-card-collapse-heading]").forEach(heading => delete heading.dataset.cardCollapseHeading);
    });
    return;
  }
  if (crumb?.textContent.trim() === "Dashboard") {
    root.querySelectorAll(".card-collapse-toggle, .phone-panel-toggle").forEach(toggle => toggle.remove());
    root.querySelectorAll("[data-card-collapsible], .card-is-collapsed, .phone-collapsible").forEach(card => {
      card.classList.remove("card-is-collapsed", "phone-expanded");
      delete card.dataset.cardCollapsible;
      delete card.dataset.phoneCollapse;
      delete card.dataset.collapseInitialized;
      card.querySelectorAll(":scope > [data-card-collapsible-body]").forEach(body => {
        body.hidden = false;
        delete body.dataset.cardCollapsibleBody;
      });
      card.querySelectorAll(":scope > [data-card-collapse-heading]").forEach(heading => delete heading.dataset.cardCollapseHeading);
    });
    return;
  }
  if (crumb?.textContent.trim() === "Power-Up") {
    root.querySelectorAll(".card-collapse-toggle, .phone-panel-toggle").forEach(toggle => toggle.remove());
    root.querySelectorAll("[data-card-collapsible], .card-is-collapsed, .phone-expanded, .phone-collapsible").forEach(card => {
      if (card.matches(".tax-panel")) return;
      card.classList.remove("card-is-collapsed", "phone-expanded", "phone-collapsible");
      delete card.dataset.cardCollapsible;
      delete card.dataset.phoneCollapse;
      delete card.dataset.collapseInitialized;
      card.querySelectorAll(":scope > [data-card-collapsible-body]").forEach(body => {
        body.hidden = false;
        delete body.dataset.cardCollapsibleBody;
      });
      card.querySelectorAll(":scope > [data-card-collapse-heading]").forEach(heading => delete heading.dataset.cardCollapseHeading);
    });
    return;
  }
  const phone = phoneQuery.matches;
  root.querySelectorAll(".metric-card, .panel:not(.cx-form):not(.tax-panel):not(.phone-collapsible), .inventory-summary-card, .achievement-card, .phone-collapsible").forEach(card => {
    const allowedOnPhone = cardCollapsesOnPhone(card);
    card.dataset.phoneCollapse = allowedOnPhone ? "yes" : "no";

    if (card.matches(".phone-collapsible")) {
      if (!card.dataset.collapseInitialized) {
        setPhoneToggleState(card, !phone);
        card.dataset.collapseInitialized = "true";
      }
      return;
    }

    if (!card.dataset.cardCollapsible) {
      let heading = card.querySelector(":scope > .panel-heading, :scope > .metric-heading");
      if (!heading) {
        const label = card.querySelector(":scope > .inventory-label");
        const title = label || card.querySelector(":scope > h2, :scope > h3");
        if (!title) return;
        heading = document.createElement("div");
        heading.className = "card-collapse-heading";
        title.before(heading);
        heading.append(title);
      }
      const name = (heading.querySelector("h1, h2, h3")?.textContent || heading.textContent || "Information").trim().replace(/\s+/g, " ");
      const toggle = document.createElement("button");
      toggle.className = "card-collapse-toggle";
      toggle.type = "button";
      toggle.dataset.cardCollapseToggle = "";
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-label", `Collapse ${name}`);
      toggle.title = `Collapse ${name}`;
      toggle.innerHTML = chevronIcon;
      const metricSymbol = heading.querySelector(".metric-symbol");
      if (metricSymbol) metricSymbol.before(toggle);
      else heading.append(toggle);
      heading.dataset.cardCollapseHeading = "";
      card.dataset.cardCollapsible = "true";
      // Settings is long, so on a phone only its first section starts open.
      if (phone && allowedOnPhone && crumb.textContent.trim() === "Settings" && card !== root.querySelector(".settings-panel")) {
        card.classList.add("card-is-collapsed");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", `Expand ${name}`);
        toggle.title = `Expand ${name}`;
      }
    }

    // A card that may not collapse on a phone is always shown open, even if it was closed on a wider screen.
    if (phone && !allowedOnPhone && card.classList.contains("card-is-collapsed")) toggleInformationCard(card, true);

    const heading = card.querySelector(":scope > [data-card-collapse-heading], :scope > .panel-heading, :scope > .metric-heading");
    card.querySelectorAll(":scope > *").forEach(child => {
      if (child === heading) return;
      child.dataset.cardCollapsibleBody = "true";
      child.hidden = card.classList.contains("card-is-collapsed");
    });
  });
}

function toggleInformationCard(card, expanded) {
  card.classList.toggle("card-is-collapsed", !expanded);
  card.querySelectorAll(":scope > [data-card-collapsible-body]").forEach(child => { child.hidden = !expanded; });
  const toggle = card.querySelector(":scope > [data-card-collapse-heading] [data-card-collapse-toggle], :scope > .panel-heading [data-card-collapse-toggle], :scope > .metric-heading [data-card-collapse-toggle]");
  if (!toggle) return;
  const name = (toggle.getAttribute("aria-label") || "Information").replace(/^(Collapse|Expand)\s+/i, "");
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.setAttribute("aria-label", `${expanded ? "Collapse" : "Expand"} ${name}`);
  toggle.title = `${expanded ? "Collapse" : "Expand"} ${name}`;
}
const profileStorageKey = "netraos-profile-v1";
const sessionStorageKey = "netraos-local-session-v1";
const pinLockoutStorageKey = "netraos-pin-lockout-until-v1";
const pinFailuresStorageKey = "netraos-pin-failures-v1";
const sessionLastActivityStorageKey = "netraos-session-last-activity-v1";
const sessionInactivityLimitMs = 20 * 60 * 1000;
let localAppSessionActive = false;
const settingsStorageKey = "netraos-settings-v1";
const securityAuditStorageKey = "netraos-security-audit-v1";
const notificationStorageKey = "netraos-in-app-notifications-v1";
const termsVersion = "2026-10-18.1";
const googleOAuthConsentStorageKey = "netraos-google-oauth-terms-consent-v1";
let autoLockTimer = 0;
let sessionLogoutTimer = 0;
let backupPromptTimer = 0;
let autoLockNudgeTimer = 0;
let shortcutPromptTimer = 0;
let deferredInstallPrompt = null;
const shortcutPromptSessionKey = "netraos-install-shortcut-shown";
const autoLockNudgeSessionKey = "netraos-autolock-nudge-shown";
const autoLockNudgeDelayMs = 10000;
let toastTimer;
let profilePreviewUrl = "";
let landingScrollEffectsBound = false;
let landingRevealObserver = null;

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

// FAQ knowledge base shown on the landing page. Answers describe what this version actually does.
const faqCategories = [
  { id: "about", label: "About NetraOS", items: [
    { q: "What is NetraOS, and how can it help me?", a: "NetraOS is a personal finance workspace for bringing your assets, debts, income, spending, budgets, and savings goals together. It helps you see your net worth and cash flow, plan what to do with your money, and estimate Kenya take-home pay—all in one place. You enter and manage your figures yourself; NetraOS organizes them so you can make more informed decisions." }
  ]},
  { id: "security", label: "System & Security", items: [
    { q: "How can I keep my account safe?", a: "Use a strong password, keep your device secure, and download a backup from Settings from time to time.", action: { label: "Open Settings", target: "Settings:security" } },
    { q: "Does NetraOS link directly to my bank account or M-Pesa?", a: "No. You enter or update balances and income yourself. NetraOS never asks for online-banking passwords, API keys or M-Pesa credentials, so your real accounts stay isolated from it." },
    { q: "What is the Privacy Shield, and how do I use it?", a: "The Privacy Shield is a toggle for viewing your numbers in public. Click the eye icon in the top bar, or press <kbd>Shift</kbd> + <kbd>S</kbd>, and every currency figure is masked until you switch it off again. You can change the shortcut to <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd>, or turn it off, in Settings.", action: { label: "Open Settings", target: "Settings:shield" } }
  ]},
  { id: "dispatch", label: "Income & Auto-Router", items: [
    { q: "How does NetraOS help me split my paycheck?", a: "Record recurring monthly income in Power-Up to receive an optional in-app suggestion based on net income: 55% for essentials, 10% for debt or investment, 15% for short-term goals, 15% for long-term goals, and 5% for flexible spending. The suggestion includes the rent cap, prioritizes an incomplete emergency fund, and uses quest deadlines and priority to split goal contributions. You stay in control and choose whether to follow it. The <b>Smart Auto-Router</b> is <b>coming soon</b>; it is designed to make and apply transfers automatically.", action: { label: "Open Power-Up", target: "Power-Up" } },
    { q: "Can I override or adjust the Auto-Router's suggestion?", a: "Yes, by design. Nothing in NetraOS moves money for you, and the Auto-Router will only propose a split that you can adjust, uncheck or change before you apply it." },
    { q: "What happens when a quest reaches 100% completion?", a: "NetraOS marks the quest <b>Complete</b>, shows a milestone celebration, and counts it toward your Achievements. You can then point the same monthly saving at your next goal.", action: { label: "Open Quests", target: "Quests" } }
  ]},
  { id: "tax", label: "Kenya Statutory Tax", items: [
    { q: "How does NetraOS calculate Kenya take-home pay?", a: "The Take-Home Calculator in Power-Up runs gross pay through the current schedules built into the app: <b>PAYE</b> on graduated bands less the KSh 2,400 monthly personal relief, <b>NSSF</b> Tier I and II contributions, <b>SHIF</b> at 2.75% (minimum KSh 300), and the <b>Affordable Housing Levy</b> at 1.5% of gross pay. Figures are estimates for planning, so verify against official guidance.", action: { label: "Open Power-Up", target: "Power-Up" } },
    { q: "Can I switch statutory deductions on or off?", a: "Yes. In Settings you can toggle PAYE, NSSF, SHIF and the Housing Levy individually, and add personal relief, insurance relief or a custom relief. The calculator can start from gross salary or from net take-home pay.", action: { label: "Open Settings", target: "Settings:tax" } }
  ]},
  { id: "yield", label: "Assets & Yield", items: [
    { q: "Why should I enter annual return rates (% p.a.) on my asset cards?", a: "A return rate lets each asset card on the Inventory page show its <b>net yield</b> and <b>monthly passive income</b>, so you can see what your money earns and compare it with what your loans cost.", action: { label: "Open Inventory", target: "Inventory" } },
    { q: "Does NetraOS account for Withholding Tax on investment returns?", a: "Yes. Treasury Bonds and Treasury Bills apply 15% withholding when you withdraw, SACCO returns apply 10% on withdrawal, and Infrastructure Bonds have no withholding tax." }
  ]},
  { id: "data", label: "Backup & Maintenance", items: [
    { q: "How do I transfer my NetraOS data to a new laptop or phone?", a: "Open Settings and choose <b>Download all data (JSON)</b> and save the file. On the new device open NetraOS, go to Settings and use <b>Restore a JSON backup</b> to bring everything back. A CSV export is available too, and a monthly backup reminder can be switched on.", action: { label: "Open Settings", target: "Settings:backups" } },
    { q: "How do I clear my NetraOS data?", a: "In Settings choose <b>Factory reset · Clear all NetraOS data</b>, confirm your password, and follow the prompts. This cannot be undone, so download a backup first.", action: { label: "Open Settings", target: "Settings:data" } },
    { q: "How do I permanently delete my account?", a: "In Settings choose <b>Delete account permanently</b>, re-enter your password, and type <b>DELETE</b> to confirm. This cannot be undone, so download a backup first.", action: { label: "Open Settings", target: "Settings:data" } }
  ]}
];

function renderLandingFaq() {
  const total = faqCategories.reduce((sum, category) => sum + category.items.length, 0);
  const items = faqCategories.map(category => category.items.map((item, index) => `
        <div class="faq-item" data-faq-item data-faq-cat="${category.id}" data-faq-text="${escapeHTML((item.q + " " + item.a.replace(/<[^>]+>/g, " ") + " " + category.label).toLowerCase())}">
          <button class="faq-q" type="button" aria-expanded="false" aria-controls="faq-${category.id}-${index}">
            <span class="faq-q-tag">${category.label.toUpperCase()}</span>
            <span class="faq-q-text">${escapeHTML(item.q)}</span>
            <span class="faq-q-icon" aria-hidden="true">+</span>
          </button>
          <div class="faq-a" id="faq-${category.id}-${index}" role="region"><div class="faq-a-inner">
            <p>${item.a}</p>
            ${item.action ? `<button class="faq-shortcut" type="button" data-faq-action="${escapeHTML(item.action.target)}">${escapeHTML(item.action.label)} →</button>` : ""}
          </div></div>
        </div>`).join("")).join("");
  return `<section class="landing-faq" id="faq" aria-labelledby="landing-faq-title">
    <div class="landing-faq-intro">
      <span class="landing-faq-index">NETRAOS / FAQ</span>
      <h2 id="landing-faq-title">Answers to <br>common questions.</h2>
      <p>How NetraOS works, where your information stays, and what each tool does. Hover over a question to read the answer.</p>
      <div class="faq-count" aria-live="polite" data-faq-count>${total} answers</div>
    </div>
    <div class="faq-terminal">
      <div class="faq-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" data-faq-search placeholder="Search questions..." aria-label="Search the FAQ" autocomplete="off" spellcheck="false"></div>
      <div class="faq-tabs" role="tablist" aria-label="FAQ categories">
        <button class="faq-tab is-active" type="button" role="tab" aria-selected="true" data-faq-tab="all">All</button>
        ${faqCategories.map(category => `<button class="faq-tab" type="button" role="tab" aria-selected="false" data-faq-tab="${category.id}">${category.label}</button>`).join("")}
      </div>
      <div class="faq-list" data-faq-list>${items}
        <p class="faq-empty" data-faq-empty hidden>No matches. Try “tax”, “backup”, “privacy” or “yield”.</p>
      </div>
    </div>
  </section>`;
}

// Wire up the FAQ: live search, category tabs, hover-to-open accordion (click/tap/keyboard also work).
function setupLandingFaq() {
  const root = document.querySelector(".landing-faq");
  if (!root) return;
  const list = root.querySelector("[data-faq-list]");
  const search = root.querySelector("[data-faq-search]");
  const empty = root.querySelector("[data-faq-empty]");
  const count = root.querySelector("[data-faq-count]");
  const items = [...root.querySelectorAll("[data-faq-item]")];
  const hoverCapable = window.matchMedia("(hover: hover) and (pointer: fine)");
  let activeTab = "all";
  const timers = new WeakMap();

  function setOpen(item, open) {
    item.classList.toggle("is-open", open);
    item.querySelector(".faq-q").setAttribute("aria-expanded", String(open));
  }
  function schedule(item, open, delay) {
    window.clearTimeout(timers.get(item));
    timers.set(item, window.setTimeout(() => {
      if (open) items.forEach(other => { if (other !== item) setOpen(other, false); });
      setOpen(item, open);
    }, delay));
  }
  function applyFilter() {
    const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    items.forEach(item => {
      const match = (activeTab === "all" || item.dataset.faqCat === activeTab) && terms.every(term => item.dataset.faqText.includes(term));
      item.hidden = !match;
      if (!match) setOpen(item, false);
      if (match) shown += 1;
    });
    empty.hidden = shown !== 0;
    count.textContent = `${shown} ${shown === 1 ? "answer" : "answers"}`;
  }

  applyFilter();
  items.forEach(item => {
    item.addEventListener("mouseenter", () => { if (hoverCapable.matches) schedule(item, true, 70); });
    item.addEventListener("mouseleave", () => { if (hoverCapable.matches) schedule(item, false, 140); });
    item.querySelector(".faq-q").addEventListener("click", () => {
      window.clearTimeout(timers.get(item));
      const open = !item.classList.contains("is-open");
      if (open) items.forEach(other => { if (other !== item) setOpen(other, false); });
      setOpen(item, open);
    });
  });
  search.addEventListener("input", applyFilter);
  root.querySelectorAll("[data-faq-tab]").forEach(tab => tab.addEventListener("click", () => {
    activeTab = tab.dataset.faqTab;
    root.querySelectorAll("[data-faq-tab]").forEach(other => {
      other.classList.toggle("is-active", other === tab);
      other.setAttribute("aria-selected", String(other === tab));
    });
    applyFilter();
  }));
  root.querySelectorAll("[data-faq-action]").forEach(button => button.addEventListener("click", () => {
    const target = button.dataset.faqAction;
    const signedIn = localAppSessionActive && Boolean(getStoredProfile());
    if (signedIn) {
      document.body.classList.remove("auth-view");
      publicShell.hidden = true;
      appShell.hidden = false;
      navigateToAction(...target.split(":"));
    } else {
      showPublicPage("signup");
      showToast(`Create your free vault to open ${target.split(":")[0]}.`);
    }
  }));
}

// Contact FAQs use the same one-at-a-time hover/click accordion interaction.
function setupContactFaq() {
  const root = content?.querySelector(".cx-faq");
  if (!root) return;
  const items = [...root.querySelectorAll("[data-contact-faq-item]")];
  const hoverCapable = window.matchMedia("(hover: hover) and (pointer: fine)");
  const timers = new WeakMap();
  const setOpen = (item, open) => {
    item.classList.toggle("is-open", open);
    item.querySelector(".faq-q")?.setAttribute("aria-expanded", String(open));
  };
  const schedule = (item, open, delay) => {
    window.clearTimeout(timers.get(item));
    timers.set(item, window.setTimeout(() => {
      if (open) items.forEach(other => { if (other !== item) setOpen(other, false); });
      setOpen(item, open);
    }, delay));
  };

  items.forEach(item => {
    item.addEventListener("mouseenter", () => { if (hoverCapable.matches) schedule(item, true, 70); });
    item.addEventListener("mouseleave", () => { if (hoverCapable.matches) schedule(item, false, 140); });
    item.querySelector(".faq-q")?.addEventListener("click", () => {
      window.clearTimeout(timers.get(item));
      const open = !item.classList.contains("is-open");
      if (open) items.forEach(other => { if (other !== item) setOpen(other, false); });
      setOpen(item, open);
    });
  });
}

// Add scroll reveals and show the landing page's back-to-top control when needed.
function setupLandingScrollEffects() {
  const revealItems = document.querySelectorAll(
    ".landing-hero-v2 .landing-copy-v2, .landing-hero-v2 .landing-visual, .landing-feature-strip, .landing-deep-copy, .insight-collage, .landing-faq, .landing-contact, .landing-bottom-cta"
  );
  const backToTop = document.querySelector(".landing-back-top");

  if ("IntersectionObserver" in window) {
    landingRevealObserver?.disconnect();
    landingRevealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        entry.target.classList.toggle("is-visible", entry.isIntersecting);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    revealItems.forEach(item => {
      item.classList.add("landing-reveal");
      landingRevealObserver.observe(item);
    });
  }

  if (!landingScrollEffectsBound) {
    window.addEventListener("scroll", () => {
      const button = document.querySelector(".landing-back-top");
      if (button) button.classList.toggle("is-visible", window.scrollY > 320);
    }, { passive: true });
    landingScrollEffectsBound = true;
  }

  if (backToTop) backToTop.classList.toggle("is-visible", window.scrollY > 320);
}

const initialProfile = getStoredProfile();
if (initialProfile?.username || initialProfile?.name) document.body.dataset.userName = initialProfile.username || initialProfile.name;
let dashboardMarkup = content.innerHTML;

// Keep the dashboard greeting and date current, including when the user's name changes.
function updateDashboardWelcome(date = new Date()) {
  const profile = getStoredProfile();
  const fullName = (document.body.dataset.userName || profile?.username || profile?.name || "Jordan Davis").trim();
  const firstName = fullName.split(/\s+/)[0] || "there";
  const hour = date.getHours();
  const greeting = hour >= 5 && hour < 12
    ? "Good morning,"
    : hour >= 12 && hour < 17
      ? "Good afternoon,"
      : "Good evening,";
  const dateLabel = date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  }).toUpperCase();
  const greetingElement = document.querySelector("#welcome-greeting");
  const nameElement = document.querySelector("#welcome-name");
  const dateElement = document.querySelector("#dashboard-date");
  if (greetingElement) greetingElement.textContent = greeting;
  if (nameElement) nameElement.textContent = firstName;
  if (dateElement) dateElement.textContent = dateLabel;
  dashboardMarkup = dashboardMarkup
    .replace(/(<span id="welcome-greeting">)[\s\S]*?(<\/span>)/, (_, opening, closing) => opening + escapeHTML(greeting) + closing)
    .replace(/(<em id="welcome-name">)[\s\S]*?(<\/em>)/, (_, opening, closing) => opening + escapeHTML(firstName) + closing)
    .replace(/(<span id="dashboard-date">)[\s\S]*?(<\/span>)/, (_, opening, closing) => opening + escapeHTML(dateLabel) + closing);
}

updateDashboardWelcome();

const assetCategories = [
  { name: "Bank accounts", icon: "▤" },
  { name: "Mobile money", icon: "◉" },
  { name: "Cash & savings", icon: "◉" },
  { name: "Money market funds", icon: "▥" },
  { name: "SACCO deposits", icon: "◈" },
  { name: "SACCO shares", icon: "◈" },
  { name: "Treasury Bonds", icon: "▤" },
  { name: "Treasury Bills", icon: "▤" },
  { name: "Infrastructure Bonds", icon: "▤" },
  { name: "Equities", icon: "▲" },
  { name: "Cryptocurrency", icon: "₿" },
  { name: "Investments", icon: "▥" },
  { name: "Property & vehicles", icon: "⌂" },
  { name: "Other assets", icon: "◇" }
];
const liabilityCategories = [
  { name: "Credit cards", icon: "▤" },
  { name: "Personal loans", icon: "↗" },
  { name: "Home loans", icon: "⌂" },
  { name: "Other liabilities", icon: "＋" }
];
// Liability tracking: lender kinds, rate bases, and helpers for tenure and display.
const lenderTypes = ["Bank Loan", "Mobile Loan / Fuliza", "SACCO Emergency Loan", "SACCO Development Loan", "Credit Card", "Chama Loan", "Employer / Salary Advance", "Other"];
const interestRateTypes = ["p.a. (per year)", "per month", "per day", "flat rate"];

function monthsUntil(dateValue) {
  const target = new Date(`${dateValue}T12:00:00`);
  const now = new Date();
  let months = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth());
  if (target.getDate() > now.getDate()) months += 1;
  return Math.max(0, months);
}

function addMonthsToToday(months) {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return localDateValue(date);
}

function formatLoanRate(loan) {
  if (!loan || loan.interestRate === null || loan.interestRate === undefined) return "Not set";
  const rate = Number(loan.interestRate);
  const base = String(loan.rateType || "").replace(/\s*\(.*\)/, "");
  return base === "flat rate" ? `${rate}% flat` : `${rate}% ${base}`;
}

function formatLoanTenure(loan) {
  if (!loan) return "Not set";
  const months = loan.tenureMonths;
  const date = loan.payoffDate ? new Date(`${loan.payoffDate}T12:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "";
  if (months === null || months === undefined) return date || "Not set";
  const label = months === 1 ? "1 month left" : `${months} months left`;
  return date ? `${label} · ${date}` : label;
}

// Assets Engine: yield tracking, withholding tax, liquidity tiers and portfolio maths.
const WITHHOLDING_TAX = 0.15;
const SACCO_WITHHOLDING_TAX = 0.10;
let assetGrowthTimer = 0;
const compoundingFrequencies = ["Daily", "Monthly", "Quarterly", "Semi-annual", "Annually", "None (simple / dividend)"];
const liquidityTiers = ["Immediate (T+0)", "High (T+1)", "Medium (coupon / T+3 to T+7)", "Locked (90+ days / collateral)"];
const assetCategoryDefaults = {
  "Bank accounts": { compounding: "Monthly", liquidity: liquidityTiers[0] },
  "Mobile money": { compounding: "None (simple / dividend)", liquidity: liquidityTiers[0] },
  "Cash & savings": { compounding: "Monthly", liquidity: liquidityTiers[1] },
  "Money market funds": { compounding: "Daily", liquidity: liquidityTiers[1] },
  "SACCO deposits": { compounding: "Annually", liquidity: liquidityTiers[3] },
  "SACCO shares": { compounding: "Annually", liquidity: liquidityTiers[3] },
  "SACCO deposits & shares": { compounding: "Annually", liquidity: liquidityTiers[3] },
  "Infrastructure Bonds": { compounding: "Semi-annual", liquidity: liquidityTiers[2] },
  "Treasury Bonds": { compounding: "Semi-annual", liquidity: liquidityTiers[2] },
  "Treasury Bills": { compounding: "None (simple / dividend)", liquidity: liquidityTiers[1] },
  "Equities": { compounding: "Annually", liquidity: liquidityTiers[2] },
  "Cryptocurrency": { compounding: "None (simple / dividend)", liquidity: liquidityTiers[0] },
  "Bonds & equities": { compounding: "Semi-annual", liquidity: liquidityTiers[2] },
  "Investments": { compounding: "Semi-annual", liquidity: liquidityTiers[2] },
  "Property & vehicles": { compounding: "None (simple / dividend)", liquidity: liquidityTiers[3] },
  "Other assets": { compounding: "None (simple / dividend)", liquidity: liquidityTiers[2] }
};

function assetWithholdingRate(entry) {
  if (entry?.category === "Infrastructure Bonds") return 0;
  if (["Treasury Bonds", "Treasury Bills"].includes(entry?.category)) return WITHHOLDING_TAX;
  if (["SACCO deposits", "SACCO shares", "SACCO deposits & shares"].includes(entry?.category)) return SACCO_WITHHOLDING_TAX;
  if (entry?.returns?.taxFree) return 0;
  return Number.isFinite(Number(entry?.returns?.withholdingRate)) ? Number(entry.returns.withholdingRate) : WITHHOLDING_TAX;
}

function assetDailyGrossRate(entry) {
  const annualRate = Number(entry?.returns?.grossRate) / 100;
  if (!Number.isFinite(annualRate) || annualRate <= 0) return 0;
  const compoundingPeriods = {
    Daily: 365, Monthly: 12, Quarterly: 4, "Semi-annual": 2, Annually: 1,
    "None (simple / dividend)": 0
  }[entry.returns?.compounding || ""];
  if (!compoundingPeriods) return annualRate / 365;
  return Math.pow(1 + annualRate / compoundingPeriods, compoundingPeriods / 365) - 1;
}

function loanDailyInterest(entry) {
  const loan = entry?.loan;
  const rate = Number(loan?.interestRate);
  if (!loan || !Number.isFinite(rate) || rate <= 0) return 0;
  const kind = String(loan.rateType || "");
  if (kind.startsWith("per day")) return Number(entry.amount) * rate / 100;
  if (kind.startsWith("per month")) return Number(entry.amount) * rate / 100 / 30.4375;
  if (kind === "flat rate") return Number(loan.interestBasis ?? entry.amount) * rate / 100 / 365;
  return Number(entry.amount) * rate / 100 / 365;
}

function loanPayoffEstimate(principal, loan, months) {
  const balance = Number(principal);
  const rate = Number(loan?.interestRate);
  const term = Math.floor(Number(months));
  if (loan?.interestRate === null || loan?.interestRate === undefined || loan?.interestRate === "" || !Number.isFinite(balance) || balance < 0 || !Number.isFinite(rate) || rate < 0 || term < 1) return null;
  const kind = String(loan.rateType || "");
  let monthlyRate = rate / 100 / 12;
  if (kind.startsWith("per month")) monthlyRate = rate / 100;
  else if (kind.startsWith("per day")) monthlyRate = Math.pow(1 + rate / 100, 30.4375) - 1;
  const totalInterest = kind === "flat rate"
    ? balance * monthlyRate * term
    : monthlyRate === 0
      ? 0
      : (balance * monthlyRate / (1 - Math.pow(1 + monthlyRate, -term))) * term - balance;
  if (!Number.isFinite(monthlyRate) || !Number.isFinite(totalInterest)) return null;
  return {
    months: term,
    totalInterest: Math.max(0, totalInterest),
    monthlyPayment: (balance + Math.max(0, totalInterest)) / term
  };
}

function updateAssetBalancesDaily() {
  if (!localAppSessionActive) return;
  const entries = getInventoryEntries();
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  let changed = false;
  for (const entry of entries) {
    if (entry.type === "liability" && entry.loan) {
      const loan = entry.loan;
      let through = loan.interestThroughDate;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(through || "")) {
        loan.interestThroughDate = today;
        loan.interestMonth = today.slice(0, 7);
        loan.interestAccruedThisMonth = 0;
        if (loan.interestBasis === undefined) loan.interestBasis = Number(entry.amount);
        changed = true;
        continue;
      }
      let cursor = new Date(`${through}T12:00:00`);
      while (`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}` < today) {
        cursor.setDate(cursor.getDate() + 1);
        const day = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
        const dayMonth = day.slice(0, 7);
        if (loan.interestMonth !== dayMonth) {
          loan.interestMonth = dayMonth;
          loan.interestAccruedThisMonth = 0;
        }
        const interest = loanDailyInterest(entry);
        if (interest > 0 && Number.isFinite(interest)) {
          entry.amount = Math.round((Number(entry.amount) + interest) * 100) / 100;
          loan.interestAccruedThisMonth = Math.round((Number(loan.interestAccruedThisMonth || 0) + interest) * 100) / 100;
        }
        loan.interestThroughDate = day;
        changed = true;
      }
      continue;
    }
    if (entry.type !== "asset" || !entry.returns) continue;
    let through = entry.growthThroughDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(through || "")) {
      if (/^\d{4}-\d{2}$/.test(entry.growthThroughMonth || "")) {
        const [year, month] = entry.growthThroughMonth.split("-").map(Number);
        through = `${year}-${String(month).padStart(2, "0")}-${String(new Date(year, month, 0).getDate()).padStart(2, "0")}`;
      } else {
        through = today;
      }
      entry.growthThroughDate = through;
      changed = true;
    }
    let cursor = new Date(`${through}T12:00:00`);
    while (`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}` < today) {
      cursor.setDate(cursor.getDate() + 1);
      const dailyRate = assetDailyGrossRate(entry);
      if (dailyRate > 0 && Number.isFinite(Number(entry.amount))) {
        const isSimpleReturn = entry.returns?.compounding === "None (simple / dividend)";
        const growthBase = isSimpleReturn ? Number(entry.growthBasis ?? entry.amount) : Number(entry.amount);
        entry.amount = Math.round((Number(entry.amount) + growthBase * dailyRate) * 100) / 100;
        if (entry.growthBasis === undefined) entry.growthBasis = growthBase;
      }
      entry.growthThroughDate = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      changed = true;
    }
  }
  if (changed) {
    // Tell sync this was interest, not an edit, so it can't replace a newer balance.
    window.NetraSupabase?.noteAutomaticGrowth?.(getInventoryEntries(), entries);
    saveInventoryEntries(entries);
  }
  // Reconcile linked quest progress on every refresh, including when no daily
  // growth ran. This repairs stale local or freshly synced quest values.
  const questProgressChanged = syncLinkedInventoryQuests(entries);
  if (changed || questProgressChanged) {
    updateDashboardInventorySummary();
    if (questProgressChanged) updateDashboardQuests();
    if (changed && !appShell.hidden && crumb.textContent === "Inventory") content.innerHTML = renderInventoryPage();
    else if (questProgressChanged && !appShell.hidden && crumb.textContent === "Quests") content.innerHTML = renderQuestsPage();
  }
}

// Show gross yield; withholding is recorded only when the user withdraws.
function getAssetYield(entry) {
  const returns = entry && entry.returns;
  if (!returns || returns.grossRate === null || returns.grossRate === undefined) return null;
  const gross = Number(returns.grossRate);
  if (!Number.isFinite(gross)) return null;
  const taxRate = assetWithholdingRate(entry);
  return { gross, net: gross, taxRate, taxFree: taxRate === 0, daily: Math.round(Number(entry.amount || 0) * gross / 100 / 365 * 100) / 100 };
}

const budgetCategories = [
  "Housing",
  "Insurance",
  "School fees",
  "Food & groceries",
  "Transport",
  "Subscriptions",
  "Airtime & bundles",
  "Mobile money fees",
  "Utilities",
  "Loans",
  "Investments",
  "Savings",
  "Other"
];
const budgetCategoryIcons = {
  "Housing": '<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  "Insurance": '<svg viewBox="0 0 24 24"><path d="m12 3 8 3v5c0 5-3.2 8-8 10-4.8-2-8-5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  "School fees": '<svg viewBox="0 0 24 24"><path d="m2 9 10-5 10 5-10 5L2 9Z"/><path d="M6 11v5c3.5 2.7 8.5 2.7 12 0v-5M22 9v6"/></svg>',
  "Food & groceries": '<svg viewBox="0 0 24 24"><path d="M4 10h16l-1 10H5L4 10ZM3 10l2-6h14l2 6M9 4v6m6-6v6M9 14v3m6-3v3"/></svg>',
  "Transport": '<svg viewBox="0 0 24 24"><path d="M5 16 4 9l2-4h12l2 4-1 7M5 16h14M7 16v3m10-3v3M4 9h16M7 13h.01M17 13h.01"/></svg>',
  "Subscriptions": '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/></svg>',
  "Airtime & bundles": '<svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M10 5h4m-3 13h2"/></svg>',
  "Mobile money fees": '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15 8.5c-.7-.6-1.6-.9-2.7-.9-1.4 0-2.4.7-2.4 1.8 0 2.8 5.2 1 5.2 4 0 1.2-1.1 2-2.7 2-1.1 0-2.2-.4-3-1.1M12 6v12"/></svg>',
  "Utilities": '<svg viewBox="0 0 24 24"><path d="M13 2 5 13h6l-1 9 9-12h-6z"/></svg>',
  "Loans": '<svg viewBox="0 0 24 24"><path d="M4 7h16v13H4zM7 7V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2M4 12h16"/><circle cx="12" cy="16" r="1"/></svg>',
  "Investments": '<svg viewBox="0 0 24 24"><path d="M3 18 9 12l4 3 8-9M15 6h6v6"/><path d="M4 21h16"/></svg>',
  "Savings": '<svg viewBox="0 0 24 24"><path d="M4 8h15a2 2 0 0 1 2 2v9H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h13M3 8v9a2 2 0 0 0 2 2"/><path d="M16 13h5"/><circle cx="16" cy="13" r=".5"/></svg>',
  "Other": '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>'
};
const incomeCategories = [
  { label: "Salary", icon: '<svg viewBox="0 0 24 24"><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M9 8V5h6v3M4 12h16M10 12v2h4v-2"/></svg>' },
  { label: "Freelance", icon: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="12" rx="1.5"/><path d="M2 20h20l-2-4H4l-2 4ZM9 20l1-2h4l1 2"/></svg>' },
  { label: "Rental property", icon: '<svg viewBox="0 0 24 24"><path d="m3 11 9-8 9 8v9a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/></svg>' },
  { label: "Digital content", icon: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg>' },
  { label: "Business", icon: '<svg viewBox="0 0 24 24"><path d="M3 10h18l-2-6H5zM5 10v10h14V10M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/></svg>' },
  { label: "Investments", icon: '<svg viewBox="0 0 24 24"><path d="M3 18 9 12l4 3 8-9M15 6h6v6"/></svg>' },
  { label: "Dividends", icon: '<svg viewBox="0 0 24 24"><path d="M12 21v-8M12 13C5 13 4 8 4 4c4 0 9 1 9 8M12 16c0-5 3-8 8-8 0 4-1 8-8 8"/></svg>' },
  { label: "Sacco returns", icon: '<svg viewBox="0 0 24 24"><path d="M3 18 9 12l4 3 8-9M15 6h6v6"/></svg>' },
  { label: "Interest", icon: '<svg viewBox="0 0 24 24"><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/><path d="m5 19 14-14"/></svg>' },
  { label: "Other income", icon: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>' },
  { label: "Digital products", icon: '<svg viewBox="0 0 24 24"><path d="M5 3h14v18H5zM9 12l3 3 3-3M12 8v7"/></svg>' }
];
const incomeCategoryByLabel = Object.fromEntries(incomeCategories.map(category => [category.label, category]));
const inventoryStorageKey = "netraos-inventory-v1";
const powerUpStorageKey = "netraos-powerup-v1";
const questStorageKey = "netraos-quests-v1";
const achievementStorageKey = "netraos-achievements-v1";
const reportPeriodStorageKey = "netraos-report-period-v1";
const statsSnapshotStorageKey = "netraos-stats-networth-snapshots-v1";
const dashboardNetWorthHistoryStorageKey = "netraos-dashboard-networth-history-v1";
let statsRangeMonths = 6;
let statsMobileView = "cash-flow";
let statsMoreInsightsOpen = false;
let dashboardCashflowRange = 6;
let dashboardChartView = "cashflow";
let incomeCalendarOffset = 0;
const currencyStorageKey = "netraos-currency-v1";
const privacyModeStorageKey = "netraos-privacy-mode-v1";
const currencyAmountPattern = /(?:KSh|USh|TSh|KES|USD|EUR|GBP|UGX|TZS|[$€£])\s*[+-]?\s*\d[\d,]*(?:\.\d+)?/i;
// Supported display currencies and the locale used to format each currency.
const displayCurrencies = {
  KES: { symbol: "KSh", locale: "en-KE", name: "Kenyan shilling" },
  USD: { symbol: "$", locale: "en-US", name: "US dollar" },
  EUR: { symbol: "€", locale: "de-DE", name: "Euro" },
  GBP: { symbol: "£", locale: "en-GB", name: "British pound" },
  UGX: { symbol: "USh", locale: "en-UG", name: "Ugandan shilling" },
  TZS: { symbol: "TSh", locale: "en-TZ", name: "Tanzanian shilling" }
};

// Resolve the selected report window and summarize income, budgets, and spending.
function getReportPeriod() {
  const saved = appStorage.getItem(reportPeriodStorageKey);
  return ["This month", "Last month", "Year to date"].includes(saved) ? saved : "This month";
}

function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function paydayDate(year, monthIndex, anchorDay) {
  const day = Math.min(anchorDay, new Date(year, monthIndex + 1, 0).getDate());
  return new Date(year, monthIndex, day, 12);
}

function nextPaydayDate(date = new Date()) {
  const settings = getStoredSettings();
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  let payday = paydayDate(today.getFullYear(), today.getMonth(), settings.paydayAnchorDay);
  if (today > payday) payday = paydayDate(today.getFullYear(), today.getMonth() + 1, settings.paydayAnchorDay);
  return localDateValue(payday);
}

function getCurrentCycleStartDate(date = new Date()) {
  const settings = getStoredSettings();
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const anchor = paydayDate(today.getFullYear(), today.getMonth(), settings.paydayAnchorDay);
  return today < anchor
    ? paydayDate(today.getFullYear(), today.getMonth() - 1, settings.paydayAnchorDay)
    : anchor;
}

function getReportCycleBounds(period = getReportPeriod()) {
  const cycleStart = getCurrentCycleStartDate();
  const offset = period === "Last month" ? -1 : 0;
  const cycleMonth = new Date(cycleStart.getFullYear(), cycleStart.getMonth() + offset, 1, 12);
  const anchorDay = getStoredSettings().paydayAnchorDay;
  return {
    start: localDateValue(paydayDate(cycleMonth.getFullYear(), cycleMonth.getMonth(), anchorDay)),
    end: localDateValue(paydayDate(cycleMonth.getFullYear(), cycleMonth.getMonth() + 1, anchorDay))
  };
}

function getDefaultSpendingDate() {
  const today = localDateValue();
  const cycle = getReportCycleBounds();
  if (today >= cycle.start && today < cycle.end) return today;
  const lastCycleDay = new Date(`${cycle.end}T12:00:00`);
  lastCycleDay.setDate(lastCycleDay.getDate() - 1);
  return localDateValue(lastCycleDay);
}

function getReportMonth() {
  if (getReportPeriod() === "Year to date") return monthKey();
  const cycle = getReportCycleBounds();
  return monthKey(new Date(`${cycle.start}T12:00:00`));
}

function spendingForReport(entries) {
  const period = getReportPeriod();
  const cycle = getReportCycleBounds(period);
  const currentDate = localDateValue();
  const settings = getStoredSettings();
  const today = new Date();
  let fiscalYear = today.getFullYear();
  if (today.getMonth() + 1 < settings.financialYearStartMonth) fiscalYear -= 1;
  const fiscalStart = `${fiscalYear}-${String(settings.financialYearStartMonth).padStart(2, "0")}`;
  const periodStartMonth = period === "Year to date" ? fiscalStart : monthKey(new Date(`${cycle.start}T12:00:00`));
  const inReport = item => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(item.date || "") ? item.date : "";
    const month = date ? date.slice(0, 7) : /^\d{4}-\d{2}$/.test(item.month || "") ? item.month : getReportMonth();
    if (period === "Year to date") {
      return month >= periodStartMonth && month <= monthKey() && (!date || date <= currentDate);
    }
    if (date) return date >= cycle.start && date < cycle.end;
    // Preserve older month-only records; new expenses use exact dates above.
    return month === monthKey(new Date(`${cycle.start}T12:00:00`));
  };
  const dateInMonth = (date, month) => {
    const [year, monthNumber] = month.split("-").map(Number);
    const day = Number(date.slice(8, 10));
    const lastDay = new Date(year, monthNumber, 0).getDate();
    return `${month}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
  };
  const occurrences = [];
  for (const item of entries) {
    if (item.recurring !== true) {
      if (inReport(item)) occurrences.push(item);
      continue;
    }
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(item.date || "") ? item.date : /^\d{4}-\d{2}$/.test(item.month || "") ? `${item.month}-01` : "";
    if (!startDate) continue;
    const startMonth = startDate.slice(0, 7);
    const lastMonth = period === "Year to date" ? monthKey() : monthKey(new Date(`${cycle.end}T12:00:00`));
    if (lastMonth < periodStartMonth) continue;
    const firstMonth = startMonth > periodStartMonth ? startMonth : periodStartMonth;
    for (let cursor = new Date(`${firstMonth}-01T12:00:00`); monthKey(cursor) <= lastMonth; cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1, 12)) {
      const occurrenceDate = dateInMonth(startDate, monthKey(cursor));
      if (occurrenceDate < startDate || (period === "Year to date" && occurrenceDate > currentDate)) continue;
      const occurrence = { ...item, date: occurrenceDate, month: occurrenceDate.slice(0, 7) };
      if (inReport(occurrence)) occurrences.push(occurrence);
    }
  }
  return occurrences;
}

function reportMonthCount() {
  if (getReportPeriod() !== "Year to date") return 1;
  const reportDate = new Date();
  const startMonth = getStoredSettings().financialYearStartMonth;
  let startYear = reportDate.getFullYear();
  if (reportDate.getMonth() + 1 < startMonth) startYear -= 1;
  const monthDifference = (reportDate.getFullYear() - startYear) * 12 + reportDate.getMonth() - (startMonth - 1);
  return Math.max(1, monthDifference + 1);
}

function budgetAppliesInMonth(item, month = getReportMonth()) {
  const startMonth = /^\d{4}-\d{2}$/.test(item.startMonth || "") ? item.startMonth : month;
  if (month < startMonth) return false;
  // Older budget records have no recurrence flag; preserve their existing monthly behavior.
  return item.recurring !== false || month === startMonth;
}

function budgetTotalForMonth(entries, month = getReportMonth(), category = null) {
  return entries.filter(item => budgetAppliesInMonth(item, month) && (!category || item.category === category))
    .reduce((total, item) => total + Number(item.amount || 0), 0);
}

function budgetTotalForReport(entries, category = null) {
  const months = reportMonthCount();
  const end = getReportMonth();
  const endDate = new Date(`${end}-01T12:00:00`);
  let total = 0;
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(endDate.getFullYear(), endDate.getMonth() - offset, 1, 12);
    total += budgetTotalForMonth(entries, monthKey(date), category);
  }
  return total;
}

function getPowerUpReportTotals() {
  const data = getPowerUpData();
  const income = incomeOutlookForMonth(data.incomes, getReportMonth());
  const budget = budgetTotalForMonth(data.budgets);
  const spending = spendingForReport(data.spending).reduce((total, item) => total + Number(item.amount || 0), 0);
  const reportMonths = reportMonthCount();
  const reportIncome = Array.from({ length: reportMonths }, (_, offset) => {
    const [year, month] = getReportMonth().split("-").map(Number);
    return monthKey(new Date(year, month - 1 - offset, 1, 12));
  }).reduce((total, month) => total + incomeOutlookForMonth(data.incomes, month), 0);
  const reportBudget = budgetTotalForReport(data.budgets);
  return { income, budget, spending, surplus: income - budget, reportMonths, reportIncome, reportBudget, cashAfterSpending: reportIncome - spending, budgetRemaining: reportBudget - spending };
}

// Read and save the browser-local profile and preference settings.
const ACCENT_IDS = ["leo", "pwani", "kitenge", "mukimo", "neon-lime", "muted-grey"];
const ACCENT_PRESETS = [
  { id: "leo", name: "Growth", primary: "#07552f", accent: "#b5e82d", surface: "#f3faf5" },
  { id: "pwani", name: "Trust", primary: "#063c78", accent: "#30c8cd", surface: "#eef9fc" },
  { id: "kitenge", name: "Royal", primary: "#3f0068", accent: "#c68bee", surface: "#f7f0fc" },
  { id: "mukimo", name: "Terracotta", primary: "#b43908", accent: "#ff9a46", surface: "#fff7eb" },
  { id: "neon-lime", name: "Blush", primary: "#820035", accent: "#f27ea8", surface: "#fff0f4" },
  { id: "muted-grey", name: "Silverstone", primary: "#343b45", accent: "#a9b3c0", surface: "#f1f3f7" }
];
const LEGACY_ACCENT_MAP = { emerald: "leo", amber: "mukimo", matrix: "leo", blue: "pwani", violet: "kitenge", coral: "neon-lime", aqua: "pwani" };
function normalizeAccent(accent) {
  return ACCENT_IDS.includes(accent) ? accent : LEGACY_ACCENT_MAP[accent] || "leo";
}
function setAccent(accent) {
  const value = normalizeAccent(accent);
  appShell.dataset.accent = value;
  document.documentElement.dataset.accent = value;
  const styles = getComputedStyle(appShell);
  const popupAccent = styles.getPropertyValue("--green").trim();
  const popupAccentStrong = styles.getPropertyValue("--gold-bright").trim();
  const hex = popupAccent.match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
  const rgb = hex
    ? (hex.length === 3 ? [...hex].map(channel => parseInt(channel + channel, 16)) : [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16)))
    : popupAccent.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  const luminance = rgb?.length === 3
    ? rgb.map(channel => { const normalized = channel / 255; return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4; }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
    : 0;
  document.documentElement.style.setProperty("--app-popup-accent", popupAccent || "#168660");
  document.documentElement.style.setProperty("--app-popup-accent-strong", popupAccentStrong || popupAccent || "#087953");
  document.documentElement.style.setProperty("--app-popup-accent-foreground", luminance > 0.4 ? "#102018" : "#ffffff");
}

function getStoredProfile() {
  try {
    return JSON.parse(appStorage.getItem(profileStorageKey) || "null");
  } catch {
    return null;
  }
}

function saveStoredProfile(profile) {
  appStorage.setItem(profileStorageKey, JSON.stringify(profile));
}

function longOrdinalDate(dateValue) {
  const date = new Date(`${String(dateValue).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return String(dateValue);
  return `${date.toLocaleDateString("en-GB", { weekday: "long" })} ${ordinalDay(date.getDate())} ${date.toLocaleDateString("en-GB", { month: "long" })} ${date.getFullYear()}`;
}

function ordinalDay(day) {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  return `${day}${{ 1: "st", 2: "nd", 3: "rd" }[day % 10] || "th"}`;
}

function getStoredSettings() {
  try {
    const saved = JSON.parse(appStorage.getItem(settingsStorageKey) || "{}");
    const themeMode = ["light", "dark", "system"].includes(saved.themeMode) ? saved.themeMode : saved.darkMode ? "dark" : "light";
    return {
      alwaysShowCents: Boolean(saved.alwaysShowCents),
      reduceMotion: Boolean(saved.reduceMotion),
      themeMode,
      darkMode: themeMode === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : themeMode === "dark",
      goalNotifications: saved.goalNotifications !== false,
      monthlyReminders: saved.monthlyReminders !== false,
      debtNotifications: saved.debtNotifications !== false,
      budgetNotifications: saved.budgetNotifications !== false,
      performanceTelemetryConsent: Boolean(saved.performanceTelemetryConsent),
      cookieConsentVersion: Number.isInteger(saved.cookieConsentVersion) ? saved.cookieConsentVersion : 0,
      lockTimeoutMinutes: [0, 1, 5, 15].includes(Number(saved.lockTimeoutMinutes)) ? Number(saved.lockTimeoutMinutes) : 0,
      localPinSalt: typeof saved.localPinSalt === "string" ? saved.localPinSalt : "",
      localPinHash: typeof saved.localPinHash === "string" ? saved.localPinHash : "",
      localPinLength: 4,
      accountPinEnabled: Boolean(saved.accountPinEnabled),
      financialYearStartMonth: Math.max(1, Math.min(12, Number(saved.financialYearStartMonth) || 1)),
      paydayAnchorDay: Number.isInteger(Number(saved.paydayAnchorDay)) && Number(saved.paydayAnchorDay) >= 1 && Number(saved.paydayAnchorDay) <= 31 ? Number(saved.paydayAnchorDay) : 1,
      autoLockPromptDismissed: Boolean(saved.autoLockPromptDismissed),
      privacyShortcut: ["Shift+S", "Alt+Shift+S", "Off"].includes(saved.privacyShortcut) ? saved.privacyShortcut : "Shift+S",
      taxPaye: saved.taxPaye !== false,
      taxNssf: saved.taxNssf !== false,
      taxShif: saved.taxShif !== false,
      taxAhl: saved.taxAhl !== false,
      personalRelief: Number.isFinite(Number(saved.personalRelief)) ? Math.max(0, Number(saved.personalRelief)) : 2400,
      insuranceRelief: Number.isFinite(Number(saved.insuranceRelief)) ? Math.max(0, Number(saved.insuranceRelief)) : 0,
      customRelief: Number.isFinite(Number(saved.customRelief)) ? Math.max(0, Number(saved.customRelief)) : 0,
      monthlyBackupPrompt: Boolean(saved.monthlyBackupPrompt),
      lastBackupPromptAt: typeof saved.lastBackupPromptAt === "string" ? saved.lastBackupPromptAt : "",
      accentProfile: normalizeAccent(saved.accentProfile),
      showXpPoints: saved.showXpPoints !== false,
      questSounds: Boolean(saved.questSounds),
      questAnimations: saved.questAnimations !== false
    };
  } catch {
    return { alwaysShowCents: false, reduceMotion: false, themeMode: "light", darkMode: false, goalNotifications: true, monthlyReminders: true, debtNotifications: true, budgetNotifications: true, performanceTelemetryConsent: false, cookieConsentVersion: 0, lockTimeoutMinutes: 0, localPinSalt: "", localPinHash: "", localPinLength: 4, accountPinEnabled: false, financialYearStartMonth: 1, paydayAnchorDay: 1, autoLockPromptDismissed: false, privacyShortcut: "Shift+S", taxPaye: true, taxNssf: true, taxShif: true, taxAhl: true, personalRelief: 2400, insuranceRelief: 0, customRelief: 0, monthlyBackupPrompt: false, lastBackupPromptAt: "", accentProfile: "leo", showXpPoints: true, questSounds: false, questAnimations: true };
  }
}

// Apply browser-saved preferences and keep the header and settings controls in sync.
// Appearance choices save the moment they are picked, so they never wait for "Save changes".
function saveSettingsPatch(patch) {
  try {
    appStorage.setItem(settingsStorageKey, JSON.stringify({ ...getStoredSettings(), ...patch }));
  } catch {
    showToast("Couldn’t save that change. Please try again.");
    return false;
  }
  applyStoredSettings();
  return true;
}

function applyStoredSettings(themeModeOverride = "") {
  const settings = getStoredSettings();
  const themeMode = ["light", "dark", "system"].includes(themeModeOverride) ? themeModeOverride : settings.themeMode;
  const darkMode = themeMode === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : themeMode === "dark";
  document.documentElement.dataset.themeStart = darkMode ? "dark" : "light";
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", darkMode ? "#101a14" : "#13875f");
  document.body.classList.toggle("reduce-motion", settings.reduceMotion);
  document.body.classList.toggle("theme-dark", darkMode);
  appShell.classList.toggle("theme-dark", darkMode);
  publicShell.classList.toggle("theme-dark", darkMode);
  const logoPath = darkMode ? "assets/netraos-logo-dark.svg" : "assets/netraos-logo.svg";
  document.querySelectorAll("[data-brand-logo]").forEach(logo => {
    if (logo.getAttribute("src") !== logoPath) logo.setAttribute("src", logoPath);
  });
  const favicon = document.querySelector('link[rel="icon"]');
  if (favicon) favicon.href = `${logoPath}?v=20261016-1`;
  setAccent(settings.accentProfile);
  appShell.classList.toggle("hide-xp-points", !settings.showXpPoints);
  appShell.classList.toggle("disable-quest-animations", !settings.questAnimations || settings.reduceMotion);
  document.querySelectorAll("[data-theme-toggle]").forEach(themeToggle => {
    themeToggle.setAttribute("aria-pressed", String(darkMode));
    themeToggle.setAttribute("aria-label", darkMode ? "Enable light mode" : "Enable dark mode");
    themeToggle.title = darkMode ? "Enable light mode" : "Enable dark mode";
  });
  const themeModeInput = document.querySelector('[name="themeMode"]');
  if (themeModeInput) themeModeInput.value = themeMode;
  const privacyInput = document.querySelector('input[name="privacyShield"]');
  if (privacyInput) privacyInput.checked = document.body.classList.contains("privacy-mode");
}

// Keep a short, local-only history of security-relevant actions without recording financial values.
function getSecurityAuditLog() {
  try {
    const entries = JSON.parse(appStorage.getItem(securityAuditStorageKey) || "[]");
    return Array.isArray(entries) ? entries.filter(item => item && typeof item === "object" && typeof item.action === "string" && typeof item.at === "string") : [];
  } catch {
    return [];
  }
}

function getAuditPeriodStart(period, now = new Date()) {
  const start = new Date(now);
  if (period === "24h") start.setHours(start.getHours() - 24);
  else if (period === "7d") start.setDate(start.getDate() - 7);
  else if (["1m", "6m", "12m"].includes(period)) {
    const months = { "1m": 1, "6m": 6, "12m": 12 }[period];
    const day = start.getDate();
    start.setDate(1);
    start.setMonth(start.getMonth() - months);
    start.setDate(Math.min(day, new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()));
  }
  else return null;
  return start;
}

function downloadSecurityAudit(period) {
  const labels = { "24h": "24 hours", "7d": "7 days", "1m": "1 month", "6m": "6 months", "12m": "12 months" };
  const start = getAuditPeriodStart(period);
  if (!start) return;
  const end = new Date();
  const rows = getSecurityAuditLog()
    .map(item => ({ ...item, timestamp: Date.parse(item.at) }))
    .filter(item => Number.isFinite(item.timestamp) && item.timestamp >= start.getTime() && item.timestamp <= end.getTime())
    .sort((a, b) => b.timestamp - a.timestamp)
    .map(item => [item.action, new Date(item.timestamp).toISOString()]);
  const csvEscape = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = [["Activity", "Date and time"], ...rows].map(row => row.map(csvEscape).join(",")).join("\r\n");
  saveFile(`netraos-security-activity-last-${period}.csv`, "\uFEFF" + csv, "text/csv;charset=utf-8");
  recordSecurityAudit(`Downloaded local security activity (last ${labels[period]})`);
  showToast(`${rows.length} security ${rows.length === 1 ? "activity" : "activities"} downloaded.`);
}

function recordSecurityAudit(action) {
  try {
    const entries = getSecurityAuditLog();
    const now = new Date();
    entries.unshift({ action, at: now.toISOString() });
    const retentionStart = getAuditPeriodStart("12m", now).getTime();
    const retained = entries
      .filter(item => Number.isFinite(Date.parse(item.at)) && Date.parse(item.at) >= retentionStart)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 2000);
    appStorage.setItem(securityAuditStorageKey, JSON.stringify(retained));
  } catch {
    // Audit history is a convenience and must never block an app action.
  }
}


// Password fields stay masked while typing; only the explicit eye control reveals them.
const PASSWORD_REVEAL_MS = 3000;
const passwordRevealTimers = new WeakMap();
const buttonLoadingStates = new WeakMap();
function segmentedSpinnerMarkup() {
  const spokes = Array.from({ length: 16 }, (_, index) => {
    const opacity = (.16 + .84 * ((index + 1) / 16)).toFixed(2);
    return `<line x1="12" y1="2.5" x2="12" y2="6" transform="rotate(${index * 22.5} 12 12)" opacity="${opacity}"/>`;
  }).join("");
  return `<svg class="segmented-spinner-art" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${spokes}</svg>`;
}

function setAuthSubmitLoading(form, loading) {
  const button = form.querySelector(".auth-submit");
  if (!button) return;
  if (loading) {
    if (button.dataset.authIdleHtml !== undefined) return;
    button.dataset.authIdleHtml = button.innerHTML;
    button.disabled = true;
    button.classList.add("is-loading");
    button.setAttribute("aria-busy", "true");
    button.setAttribute("aria-label", "Signing in");
    button.innerHTML = segmentedSpinnerMarkup();
    return;
  }
  if (button.dataset.authIdleHtml === undefined) return;
  button.innerHTML = button.dataset.authIdleHtml;
  delete button.dataset.authIdleHtml;
  button.disabled = false;
  button.classList.remove("is-loading");
  button.removeAttribute("aria-busy");
  button.removeAttribute("aria-label");
}

function clearButtonLoading(button) {
  const state = buttonLoadingStates.get(button);
  if (!state) return;
  window.clearTimeout(state.timer);
  state.observer?.disconnect();
  state.spinner?.remove();
  button.classList.remove("is-loading");
  button.removeAttribute("aria-busy");
  buttonLoadingStates.delete(button);
}

document.addEventListener("click", event => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button");
  if (!button || button.disabled || button.matches(".auth-submit") || button.closest(".dd") || button.closest(".onboarding-dialog") || button.closest("[data-power-fab-row]") || button.matches("[data-power-add-menu]") || (button.closest(".settings-page") && !button.matches('[type="submit"]')) || button.matches(".mobile-tab, [data-password-toggle], [data-theme-toggle], [data-privacy-toggle], [aria-pressed], [aria-expanded]") || buttonLoadingStates.has(button)) return;
  const state = { spinner: null, observer: null, timer: 0, minUntil: performance.now() + 300 };
  buttonLoadingStates.set(button, state);
  button.classList.add("is-loading");
  button.setAttribute("aria-busy", "true");
  const finishWhenReady = () => {
    if (!button.isConnected) { clearButtonLoading(button); return; }
    if (button.disabled || button.getAttribute("aria-disabled") === "true") return;
    if (performance.now() < state.minUntil) {
      window.setTimeout(finishWhenReady, Math.max(0, state.minUntil - performance.now()));
      return;
    }
    clearButtonLoading(button);
  };
  state.observer = new MutationObserver(finishWhenReady);
  state.observer.observe(button, { attributes: true, attributeFilter: ["disabled", "aria-disabled"] });
  state.timer = window.setTimeout(() => clearButtonLoading(button), 20000);
  window.requestAnimationFrame(() => {
    if (!button.isConnected) { clearButtonLoading(button); return; }
    if (!state.spinner) {
      state.spinner = document.createElement("span");
      state.spinner.className = "button-loading-spinner";
      state.spinner.setAttribute("aria-hidden", "true");
      state.spinner.innerHTML = segmentedSpinnerMarkup();
      button.append(state.spinner);
    }
    if (!button.disabled && button.getAttribute("aria-disabled") !== "true") {
      state.timer = window.setTimeout(finishWhenReady, 700);
    }
  });
}, true);

function setPasswordVisible(input, visible, pinned) {
  const toggle = input.closest(".password-field")?.querySelector("[data-password-toggle]");
  input.type = visible ? "text" : "password";
  if (toggle) {
    const shown = pinned ?? toggle.getAttribute("aria-pressed") === "true";
    toggle.setAttribute("aria-pressed", String(shown));
    toggle.setAttribute("aria-label", shown ? "Hide password" : "Show password");
    toggle.title = shown ? "Hide password" : "Show password";
    toggle.classList.toggle("is-showing", visible);
  }
}

document.addEventListener("click", event => {
  const toggle = event.target.closest("[data-password-toggle]");
  if (!toggle) return;
  const input = toggle.closest(".password-field").querySelector("input");
  window.clearTimeout(passwordRevealTimers.get(input));
  const pin = toggle.getAttribute("aria-pressed") !== "true";
  setPasswordVisible(input, pin, pin);
  if (pin) {
    passwordRevealTimers.set(input, window.setTimeout(() => setPasswordVisible(input, false, false), PASSWORD_REVEAL_MS));
  }
  input.focus();
});

// Derive a salted PIN verifier; it protects the screen only and does not encrypt stored records.
async function deriveLocalPinHash(pin, saltBase64) {
  if (!globalThis.crypto?.subtle) throw new Error("Secure browser cryptography is unavailable.");
  const saltBytes = Uint8Array.from(atob(saltBase64), character => character.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const result = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: saltBytes, iterations: 210000, hash: "SHA-256" }, key, 256);
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function createLocalPinVerifier(pin) {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = btoa(Array.from(saltBytes, byte => String.fromCharCode(byte)).join(""));
  return { localPinSalt: salt, localPinHash: await deriveLocalPinHash(pin, salt) };
}

async function verifyLocalPin(pin, settings = getStoredSettings()) {
  if (!settings.localPinHash || !settings.localPinSalt) return false;
  const candidate = await deriveLocalPinHash(pin, settings.localPinSalt);
  let difference = candidate.length ^ settings.localPinHash.length;
  for (let index = 0; index < candidate.length; index += 1) difference |= candidate.charCodeAt(index) ^ (settings.localPinHash.charCodeAt(index) || 0);
  return difference === 0;
}

async function verifyWorkspacePin(pin, settings = getStoredSettings()) {
  // A device PIN is a valid unlock credential for this PC even when the account
  // PIN has since changed on another device. Check the local verifier first, then
  // use the account verifier so the current account PIN also works on this PC.
  const hasLocalVerifier = Boolean(settings.localPinHash && settings.localPinSalt);
  if (hasLocalVerifier && await verifyLocalPin(pin, settings)) return true;
  if (!settings.accountPinEnabled) return false;
  const cloud = window.NetraSupabase;
  if (!cloud?.enabled || !navigator.onLine) return false;
  let user;
  try {
    user = await cloud.getUser();
  } catch (error) {
    if (!navigator.onLine) return false;
    throw error;
  }
  if (!user) return false;
  const result = await cloud.verifyPin(pin);
  if (!result || result.reason === "no_pin") return false;
  if (result.reason === "locked") {
    const error = new Error("Too many incorrect attempts. The account PIN is temporarily locked.");
    error.locked = true;
    error.lockedUntil = result.locked_until;
    throw error;
  }
  return result.ok === true;
}

async function deriveLocalPasswordHash(password, saltBase64) {
  if (!globalThis.crypto?.subtle) throw new Error("Secure browser cryptography is unavailable.");
  const saltBytes = Uint8Array.from(atob(saltBase64), character => character.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const result = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: saltBytes, iterations: 210000, hash: "SHA-256" }, key, 256);
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function createLocalPasswordVerifier(password) {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = btoa(Array.from(saltBytes, byte => String.fromCharCode(byte)).join(""));
  return { passwordSalt: salt, passwordHash: await deriveLocalPasswordHash(password, salt) };
}

async function verifyLocalPassword(password, profile) {
  if (!profile?.passwordHash || !profile.passwordSalt) return false;
  const candidate = await deriveLocalPasswordHash(password, profile.passwordSalt);
  let difference = candidate.length ^ profile.passwordHash.length;
  for (let index = 0; index < candidate.length; index += 1) difference |= candidate.charCodeAt(index) ^ (profile.passwordHash.charCodeAt(index) || 0);
  return difference === 0;
}

async function verifyAccountPassword(password) {
  const cloud = window.NetraSupabase;
  if (!cloud?.enabled) return verifyLocalPassword(password, getStoredProfile());
  if (!navigator.onLine) return false;
  const currentUser = await cloud.getUser();
  if (!currentUser?.id || !currentUser.email) return false;
  const { data, error } = await cloud.signIn(currentUser.email, password);
  return !error && data?.user?.id === currentUser.id;
}

function getSessionLastActivityAt() {
  try { return Number(appStorage.getItem(sessionLastActivityStorageKey)) || 0; } catch { return 0; }
}

function clearSessionInactivityTracking() {
  window.clearTimeout(sessionLogoutTimer);
  sessionLogoutTimer = 0;
  try { appStorage.removeItem(sessionLastActivityStorageKey); } catch { /* Activity tracking is cleared in memory. */ }
}

function getPinFailureCount() {
  try { return Math.max(0, Math.min(3, Number(appStorage.getItem(pinFailuresStorageKey)) || 0)); } catch { return 0; }
}

function setPinFailureCount(count) {
  try { appStorage.setItem(pinFailuresStorageKey, String(Math.max(0, Math.min(3, count)))); } catch { /* Keep the current-screen attempt count if storage is unavailable. */ }
}

function clearPinFailureCount() {
  try { appStorage.removeItem(pinFailuresStorageKey); } catch { /* Expired in memory as well. */ }
}

function endSessionForInactivity() {
  if (!localAppSessionActive) return;
  recordSecurityAudit("Signed out after 20 minutes of inactivity");
  localAppSessionActive = false;
  window.clearTimeout(autoLockTimer);
  window.clearTimeout(autoLockNudgeTimer);
  window.clearInterval(assetGrowthTimer);
  assetGrowthTimer = 0;
  clearSessionInactivityTracking();
  try { appStorage.removeItem(sessionStorageKey); } catch { /* Legacy marker only. */ }
  document.querySelector("#security-lock-screen")?.remove();
  if (window.NetraSupabase?.enabled) {
    window.NetraSupabase.signOut({ scope: "local" }).catch(error => {
      console.warn("Unable to clear the local Supabase session after inactivity:", error.message);
    });
  }
  showPublicPage("login");
  showToast("You were signed out after 20 minutes of inactivity.");
}

function scheduleSessionLogout({ markActivity = false } = {}) {
  window.clearTimeout(sessionLogoutTimer);
  sessionLogoutTimer = 0;
  if (!localAppSessionActive) return;
  let lastActivityAt = getSessionLastActivityAt();
  if (markActivity || !lastActivityAt) {
    lastActivityAt = Date.now();
    try { appStorage.setItem(sessionLastActivityStorageKey, String(lastActivityAt)); } catch { /* Keep the timer active for this session. */ }
  }
  const remaining = sessionInactivityLimitMs - (Date.now() - lastActivityAt);
  if (remaining <= 0) {
    endSessionForInactivity();
    return;
  }
  sessionLogoutTimer = window.setTimeout(endSessionForInactivity, remaining);
}

// Lock the visible workspace after inactivity when a local PIN and timeout are configured.
function scheduleAutoLock() {
  window.clearTimeout(autoLockTimer);
  const settings = getStoredSettings();
  if ((!settings.localPinHash && !settings.accountPinEnabled) || !settings.lockTimeoutMinutes || appShell.hidden) return;
  if (!localAppSessionActive) return;
  autoLockTimer = window.setTimeout(lockWorkspace, settings.lockTimeoutMinutes * 60 * 1000);
}

function lockWorkspace({ onLaunch = false, onBackground = false } = {}) {
  if (appShell.hidden) return;
  const settings = getStoredSettings();
  if ((!settings.localPinHash && !settings.accountPinEnabled) || (!onLaunch && !onBackground && !settings.lockTimeoutMinutes)) return;
  window.clearTimeout(autoLockTimer);
  appShell.hidden = true;
  publicShell.hidden = true;
  document.querySelector("#security-lock-screen")?.remove();
  const lockScreen = document.createElement("main");
  lockScreen.id = "security-lock-screen";
  lockScreen.className = "security-lock-screen";
  lockScreen.dataset.accent = appShell.dataset.accent || "leo";
  lockScreen.innerHTML = `<section class="security-lock-card" role="dialog" aria-modal="true" aria-labelledby="security-lock-title"><span class="section-kicker">WELCOME BACK</span><h1 id="security-lock-title">Please unlock your workspace.</h1><p>Enter your ${settings.localPinLength}-digit PIN. It will check automatically.</p><form><label for="security-unlock-pin">Your PIN</label><div class="security-pin-entry" data-pin-entry style="--pin-length:${settings.localPinLength}"><div class="security-pin-slots" aria-hidden="true">${Array.from({ length: settings.localPinLength }, (_, index) => `<span class="security-pin-slot" data-pin-slot="${index}"></span>`).join("")}</div><input id="security-unlock-pin" name="pin" type="password" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{${settings.localPinLength}}" maxlength="${settings.localPinLength}" aria-label="Your ${settings.localPinLength}-digit PIN" required></div><p class="security-pin-status" role="status" aria-live="polite"></p><p class="security-lock-error" role="alert" hidden></p><button class="public-primary" type="submit" aria-label="Check PIN">Continue</button></form></section>`;
  document.body.append(lockScreen);
  recordSecurityAudit(onLaunch ? "Workspace locked on launch" : onBackground ? "Workspace locked when app was backgrounded" : "Workspace locked after inactivity");
  const form = lockScreen.querySelector("form");
  const pinInput = form.elements.pin;
  const pinEntry = lockScreen.querySelector("[data-pin-entry]");
  const pinSlots = [...lockScreen.querySelectorAll("[data-pin-slot]")];
  const error = lockScreen.querySelector(".security-lock-error");
  const status = lockScreen.querySelector(".security-pin-status");
  const submitButton = form.querySelector("button[type='submit']");
  const renderPinSlots = () => pinSlots.forEach((slot, index) => {
    slot.classList.toggle("is-filled", index < pinInput.value.length);
    slot.classList.toggle("is-current", pinInput === document.activeElement && index === Math.min(pinInput.value.length, pinSlots.length - 1));
  });
  pinInput.addEventListener("input", () => {
    renderPinSlots();
    if (!checkingPin && !lockoutStarted) {
      error.hidden = true;
      error.textContent = "";
      if (pinInput.value.length === settings.localPinLength) form.requestSubmit();
    }
  });
  pinInput.addEventListener("focus", () => { pinEntry?.classList.add("is-focused"); renderPinSlots(); });
  pinInput.addEventListener("blur", () => { pinEntry?.classList.remove("is-focused"); renderPinSlots(); });
  renderPinSlots();
  let attempts = getPinFailureCount();
  let lockoutStarted = false;
  let checkingPin = false;
  const lockOutAndSignOut = () => {
    if (lockoutStarted) return;
    lockoutStarted = true;
    setPinFailureCount(3);
    pinInput.disabled = true;
    submitButton.disabled = true;
    error.textContent = "For your security, we’ve signed you out for one minute. Please sign in again in a minute.";
    error.hidden = false;
    const lockedUntil = Date.now() + 60 * 1000;
    try { appStorage.setItem(pinLockoutStorageKey, String(lockedUntil)); } catch { /* Keep the current-screen lockout even without writable storage. */ }
    recordSecurityAudit("Signed out after repeated incorrect PIN attempts");
    localAppSessionActive = false;
    clearSessionInactivityTracking();
    window.clearTimeout(autoLockNudgeTimer);
    if (window.NetraSupabase?.enabled) {
      window.NetraSupabase.signOut({ scope: "local" }).catch(signOutError => {
        console.warn("Unable to clear the local Supabase session after PIN lockout:", signOutError.message);
      });
    }
    window.setTimeout(() => {
      try { appStorage.removeItem(pinLockoutStorageKey); } catch { /* The in-memory lockout has expired. */ }
      clearPinFailureCount();
      lockScreen.remove();
      showPublicPage("login");
      showToast("You can try signing in again now.");
    }, 60 * 1000);
  };
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (checkingPin || lockoutStarted) return;
    if (settings.accountPinEnabled && !settings.localPinHash && !navigator.onLine) {
      error.textContent = "Please connect to the internet so we can check your PIN, then try again.";
      error.hidden = false;
      return;
    }
    if (!new RegExp(`^[0-9]{${settings.localPinLength}}$`).test(pinInput.value)) {
      error.textContent = `Please enter your ${settings.localPinLength}-digit PIN.`;
      error.hidden = false;
      pinInput.focus();
      return;
    }
    checkingPin = true;
    pinEntry.classList.add("is-verifying");
    status.innerHTML = `<span class="sr-only">Checking PIN</span><span class="security-pin-spinner" aria-hidden="true">${segmentedSpinnerMarkup()}</span>`;
    try {
      if (!await verifyWorkspacePin(pinInput.value, settings)) throw new Error("PIN did not match.");
      lockScreen.remove();
      clearPinFailureCount();
      appShell.hidden = false;
      publicShell.hidden = true;
      setPrivacyMode(getSavedPrivacyMode());
      recordSecurityAudit("Workspace unlocked");
      scheduleAutoLock();
      if (autoLockNudgePendingAfterTour) {
        autoLockNudgePendingAfterTour = false;
        scheduleAutoLockNudge({ force: true });
      }
      if (cookieBannerPendingAfterTour) {
        cookieBannerPendingAfterTour = false;
        window.setTimeout(showCookieBanner, 0);
      }
    } catch (pinError) {
      if (pinError.locked) {
        lockOutAndSignOut();
        return;
      }
      if (pinError.message !== "PIN did not match.") {
        error.textContent = "We couldn’t check your PIN just now. Please check your connection and try again.";
        error.hidden = false;
        pinInput.value = "";
        renderPinSlots();
        pinInput.focus();
        return;
      }
      attempts += 1;
      setPinFailureCount(attempts);
      pinInput.value = "";
      renderPinSlots();
      const card = lockScreen.querySelector(".security-lock-card");
      card.classList.remove("is-shaking");
      void card.offsetWidth;
      card.classList.add("is-shaking");
      error.textContent = attempts >= 3
        ? "For your security, we’ve signed you out for one minute. Please sign in again in a minute."
        : `That PIN doesn’t match. You have ${3 - attempts} ${3 - attempts === 1 ? "try" : "tries"} left.`;
      error.hidden = false;
      if (attempts >= 3) {
        lockOutAndSignOut();
      } else {
        pinInput.focus();
      }
    } finally {
      checkingPin = false;
      pinEntry.classList.remove("is-verifying");
      status.textContent = "";
    }
  });
  pinInput.focus();
}

function showPinLockoutScreen(until) {
  appShell.hidden = true;
  publicShell.hidden = true;
  document.querySelector("#security-lock-screen")?.remove();
  const lockScreen = document.createElement("main");
  lockScreen.id = "security-lock-screen";
  lockScreen.className = "security-lock-screen";
  lockScreen.innerHTML = '<section class="security-lock-card" role="status" aria-live="polite"><span class="section-kicker">A QUICK SECURITY PAUSE</span><h1>Please wait a moment.</h1><p data-pin-lockout-countdown></p></section>';
  document.body.append(lockScreen);
  const countdown = lockScreen.querySelector("[data-pin-lockout-countdown]");
  const updateCountdown = () => {
    const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    if (seconds > 0) {
      countdown.textContent = `For your security, sign-in is paused. Please try again in ${seconds} second${seconds === 1 ? "" : "s"}.`;
      return;
    }
    window.clearInterval(timer);
    try { appStorage.removeItem(pinLockoutStorageKey); } catch { /* Expired in memory as well. */ }
    clearPinFailureCount();
    lockScreen.remove();
    showPublicPage("login");
    showToast("You can sign in again now.");
  };
  const timer = window.setInterval(updateCountdown, 250);
  updateCountdown();
}

// Restart inactivity timers on deliberate user activity, including while the PIN screen is open.
["pointerdown", "keydown", "touchstart"].forEach(eventName => {
  document.addEventListener(eventName, () => {
    scheduleAutoLock();
    scheduleSessionLogout({ markActivity: true });
  }, { passive: eventName !== "keydown" });
});
window.addEventListener("online", scheduleAutoLock);
function lockWorkspaceOnPhoneBackground() {
  if (!phoneNavQuery.matches || appShell.hidden) return;
  lockWorkspace({ onBackground: true });
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") lockWorkspaceOnPhoneBackground();
  else scheduleSessionLogout();
});
window.addEventListener("pagehide", lockWorkspaceOnPhoneBackground);

// Update the signed-in user's displayed name and refresh the greeting.
function setProfileName(name) {
  const cleanName = String(name || "").trim() || "Jordan Davis";
  document.body.dataset.userName = cleanName;
  updateDashboardWelcome();
}

function applyProfileAvatar() {
  const avatar = document.querySelector(".profile-button .avatar");
  if (!avatar) return;
  const profile = getStoredProfile();
  if (profile?.image) {
    avatar.innerHTML = `<img src="${escapeHTML(profile.image)}" alt="">`;
  } else {
    avatar.innerHTML = `<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><circle cx="12" cy="8" r="3.4"/><path d="M5.5 20c.5-3.6 2.7-5.5 6.5-5.5s6 1.9 6.5 5.5"/></svg>`;
  }
}

function getProfilePhotoSource(profile = getStoredProfile()) {
  return profile?.image || document.querySelector(".profile-button .avatar img")?.getAttribute("src") || "";
}

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Any normal photo works (phones send JPEG, HEIC and more); it is cropped square and shrunk before saving.
function isProfileImageFile(file) {
  const looksLikeImage = String(file.type || "").startsWith("image/") || /\.(png|jpe?g|webp|heic|heif)$/i.test(file.name || "");
  return looksLikeImage && file.size <= 12 * 1024 * 1024;
}

function compressProfileImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read that image."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("That image could not be opened."));
      image.onload = () => {
        try {
          // Centre-crop to a square so the photo always sits properly inside the round avatar.
          const side = Math.max(1, Math.min(image.naturalWidth, image.naturalHeight));
          const size = Math.min(512, side);
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const context = canvas.getContext("2d");
          if (!context) {
            reject(new Error("Image resizing is unavailable."));
            return;
          }
          context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        } catch (error) {
          reject(error);
        }
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function renderBrandMark() {
  const logoPath = getStoredSettings().darkMode ? "assets/netraos-logo-dark.svg" : "assets/netraos-logo.svg";
  return `<span class="public-brand-mark" aria-hidden="true"><img data-brand-logo src="${logoPath}" alt="" /></span>`;
}

// Reuse accessible social links and a year-aware copyright across the app footers.
function renderSocialLinks(className = "footer-social-links") {
  return `<nav class="${className}" aria-label="Social media"><a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="18" cy="6" r=".8" class="social-fill"/></svg></a><a href="https://www.facebook.com/" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.2 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H8V13h2.8v8z"/></svg></a><a href="https://x.com/" target="_blank" rel="noopener noreferrer" aria-label="X"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 3h2.8l-6.1 7 7.2 11h-5.6l-4.4-6.8L6.9 21H4l6.6-7.6L3.8 3h5.8l4 6.3zm-1 16h1.5L8.7 4.9H7.1z"/></svg></a><a href="https://www.tiktok.com/" target="_blank" rel="noopener noreferrer" aria-label="TikTok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.6 8.2a7.4 7.4 0 0 1-4.4-1.5v8.1a6.2 6.2 0 1 1-5.4-6.1v3.2a3.1 3.1 0 1 0 2.2 3V2.8h3.2c.2 2.2 1.7 4 4.4 4.3z"/></svg></a></nav>`;
}

function renderAppFooter() {
  return `<footer class="page-footer"><span>NETRAOS <i>·</i> YOUR FINANCIAL OPERATING SYSTEM</span><span>Private by design <i>✳</i></span>${renderSocialLinks()}<small>© ${new Date().getFullYear()} NetraOS. All rights reserved.</small></footer>`;
}

// Keep the displayed and downloadable legal copy in one source of truth.
function getLegalDocument(page) {
  const isTerms = page === "terms";
  const isCookies = page === "cookies";
  const isPrivacy = !isTerms && !isCookies;
  const title = isTerms ? "Terms of Service" : isCookies ? "Cookie Policy" : "Privacy Policy";
  const content = isTerms ? `
    <h2>Agreement</h2><p>When you create an account, you must accept these Terms to use NetraOS. If you do not agree, do not create or use an account. The Privacy Policy and Cookie Policy explain how personal information and browser storage are handled.</p>
    <h2>Using NetraOS</h2><p>NetraOS is a personal finance organization tool for recording and reviewing your finances, plans, quests, and progress. It is not a bank, lender, tax agent, investment adviser, or provider of financial, legal, or tax advice. You are responsible for the information you enter and decisions you make using the app.</p>
    <h2>Estimates and financial information</h2><p>Calculators, tax estimates, charts, suggestions, and projections are general planning tools and may be incomplete or inaccurate for your circumstances. Tax, PAYE, NSSF, SHIF, housing levy, and other statutory rules can change. Check current requirements with the relevant authority or a qualified professional before acting.</p>
    <h2>Accounts, records, and deletion</h2><p>You retain your rights to information you enter. In Settings, choose <strong>Delete account permanently</strong>, verify your password, and confirm. Your account and its information are deleted after NetraOS confirms the request succeeded. Deletion cannot be undone. Download a backup first and keep your sign-in details private.</p>
    <h2>Acceptable use</h2><p>You must not use NetraOS for unlawful activity, access another person's records without permission, interfere with or compromise the service, probe or bypass its security, scrape or harvest data without permission, reverse engineer or copy the service except where the law permits, or upload malicious code or content.</p>
    <h2>Ownership and intellectual property</h2><p>NetraOS and its operator or licensors retain rights in the NetraOS name and brand, logos, interface, design assets, software, and original content. These Terms grant you a limited, personal, revocable right to use the service. You may not copy, redistribute, sell, or reuse protected materials without prior permission, except where applicable law permits.</p>
    <h2>Suspension and termination</h2><p>NetraOS may restrict, suspend, or terminate access if it reasonably believes you have materially breached these Terms, created a security risk, or used the service unlawfully. Where practical, we will notify you and provide a way to address the issue. You may stop using the service at any time and may request account deletion through Settings.</p>
    <h2>Availability and limits</h2><p>The service is provided on an "as is" and "as available" basis. Features may change, and sign-in or access may be interrupted by maintenance, network conditions, or service outages. To the maximum extent permitted by law, NetraOS and its operator are not liable for indirect, incidental, special, consequential, or punitive loss, including lost profits, data, or access, arising from use or inability to use the service. Nothing in these Terms excludes liability or rights that applicable law does not allow to be excluded or limited. Keep independent backups of important information.</p>
    <h2>Third-party services and sharing</h2><p>Sign-in uses an internet connection and trusted service providers. If you choose Google sign-in, Google processes the authentication request under its terms and privacy practices. Links to email, telephone, WhatsApp, social networks, and device sharing tools open services outside NetraOS. Their terms and privacy practices apply when you choose to use them.</p>
    <h2>Governing law</h2><p>These Terms are governed by the laws of Kenya. Courts in Kenya will have jurisdiction over disputes, subject to any mandatory consumer protections or dispute rights that apply to you under other laws.</p>
    <h2>Contact</h2><p>For general support, email <a href="mailto:hello@netraos.co.ke">hello@netraos.co.ke</a>. For security or privacy concerns, email <a href="mailto:security@netraos.io">security@netraos.io</a>.</p>` : isPrivacy ? `
    <h2>Who operates NetraOS</h2><p>NetraOS is operated from Nairobi, Kenya, using the name NetraOS Technologies Lab in its public contact details at The Mirage Towers, 8th Floor, Tower 2, Chiromo Road, Westlands, Nairobi, Kenya. For privacy requests, contact <a href="mailto:hello@netraos.co.ke">hello@netraos.co.ke</a>. For security concerns, contact <a href="mailto:security@netraos.io">security@netraos.io</a>.</p>
    <h2>Information collected or stored</h2><p>Information you provide includes your name, username, email address, password when you use email-and-password sign-in, basic profile details provided by Google if you choose Google sign-in, optional phone number, optional profile details such as date of birth and sex, and profile photo. Account records also include an account identifier, authentication session, and the accepted Terms version and time. NetraOS stores financial entries (assets, liabilities, income, budgets, spending, and tax-planning inputs), quests, progress and achievements, preferences, cookie choices, and limited security activity such as actions recorded in the app. Supabase Auth handles authentication; NetraOS does not store your password in its application profile. The app does not request or process payment card details, and it has no payment processor.</p>
    <h2>Technical data and provider logs</h2><p>When your browser connects to NetraOS, Supabase, Google for authentication if you choose Google sign-in, the Supabase client CDN, or Google Fonts, the relevant service may receive technical request data such as your IP address, browser and device information, requested resource, and request time as part of delivering and securing the connection. The NetraOS application does not read or store your IP address or use it for profiling. The website host and service providers may keep server or security logs under their own settings and policies; the NetraOS operator does not control all such logs.</p>
    <h2>Why information is used</h2><p>Information is used to create and secure your account, display and calculate the financial views and estimates you request, save preferences, synchronize your records, record required consent choices, and protect the service. The Contact form prepares a message in your email application; it is not sent to NetraOS until you choose to send it. Information you provide is needed for the features that use it; optional phone and profile details can be left blank. NetraOS does not use your information for profiling or automated decisions that produce legal or similarly significant effects. Security and service operation may require limited processing by providers.</p>
    <h2>Storage and service providers</h2><p>NetraOS works online. Your account data is kept in memory while the app is open and is sent to the Supabase project connected to this app for authentication, database storage, and synchronization. If you select Google sign-in, Google handles the authentication step and shares basic profile information with Supabase Auth to establish your account. The project owner selects its hosting region and configuration; provider processing locations may be outside your country, so check the connected project's settings and provider terms for current locations and safeguards. The configured web deployment uses GitHub Pages, loads the Supabase client from jsDelivr, and may load fonts from Google Fonts. These services may receive request metadata such as IP address and browser details. Email, phone, WhatsApp, social media, and your device's share service receive information only when you choose to open them and send or share something. NetraOS does not sell personal information, share it for cross-context behavioral advertising, run advertising pixels, or use an analytics service in this version.</p>
    <h2>Cookies and similar storage</h2><p>NetraOS currently uses essential browser storage, including local storage for device preferences, the optional device PIN check, and your consent choice, and Supabase Auth browser storage for your sign-in session. These features support functions you request. This version sets no analytics or marketing cookies, tracking pixels, or performance telemetry. Details and browser controls are in the <a href="#cookies" data-public-action="cookies">Cookie Policy</a>.</p>
    <h2>Security and retention</h2><p>Cloud requests use HTTPS to the configured Supabase service. Supabase Auth handles password authentication, and Supabase database access policies are used to restrict account records. Financial records are not saved in your browser. Records saved there by an earlier version remain until they are uploaded to your account or you clear them. The optional PIN hides the workspace but does not encrypt data. Security and availability also depend on the website host and Supabase project configuration. Account records are retained in the connected project while the account is active and until a deletion request succeeds or they are otherwise removed. Provider logs and backups may follow provider retention practices.</p>
    <h2>Your choices and rights</h2><p>You can review and correct profile and financial details in Settings, export data, clear this device's browser copy, or request deletion of your account and synced records. Under Kenya's Data Protection Act, where it applies, data subject rights include being informed about use, access, objection to processing, correction of false or misleading data, and deletion of false or misleading data. California privacy laws, where they apply, may provide rights to know/access, correct, delete, and opt out of sale or sharing; NetraOS does not sell personal information or share it for cross-context behavioral advertising. Other laws, including European data protection law where it applies, may provide rights such as erasure, restriction, portability, objection, and withdrawing consent where processing relies on consent. Contact <a href="mailto:hello@netraos.co.ke">hello@netraos.co.ke</a> to make a privacy request; use <a href="mailto:security@netraos.io">security@netraos.io</a> for a security issue. Factory reset clears this device's app data and requests removal of synced database records but keeps the Supabase Auth identity. Permanent account deletion removes the Auth identity and linked synced records after the app confirms success. Exported files and copies on other devices are not erased automatically.</p>
    <h2>Contact and regulator</h2><p>NetraOS is operated from Kenya. You may contact the Office of the Data Protection Commissioner (ODPC) in Kenya for information about its role and complaint process at <a href="https://www.odpc.go.ke/">odpc.go.ke</a>, where applicable.</p>` : `
    <h2>Storage technologies in this version</h2><p>NetraOS uses essential browser storage: local storage for device preferences, the optional device PIN check, and your cookie choice, and browser storage used by Supabase Auth for your sign-in session. This is not an advertising or analytics cookie system. The app does not currently set analytics or marketing cookies, tracking pixels, or performance telemetry.</p>
    <h2>Categories</h2><p><strong>Essential:</strong> Theme and device preferences, consent choice, and authentication session storage needed for functions you request. These cannot be turned off inside NetraOS without affecting saved data, sign-in, or app operation.</p><p><strong>Analytics and performance:</strong> Not active. NetraOS does not currently run analytics or performance telemetry. The preference is reserved for a possible future feature and does not activate any tracking today.</p><p><strong>Marketing and tracking:</strong> Not used. NetraOS does not use advertising pixels or behavioral advertising cookies.</p>
    <h2>Consent choices</h2><p>Because this version uses only essential storage, no non-essential cookie or tracker is placed by NetraOS. The banner lets you accept or reject optional future analytics storage; your choice is recorded in essential local storage. If an optional category is introduced, it must remain disabled until you affirmatively allow it. You can reopen Manage cookie preferences at any time to change your choice.</p>
    <h2>Manage or clear browser storage</h2><p>Use the app's Manage cookie preferences control to review your choice. The preference remains in this browser until you change it or clear site data. You can also use your browser's privacy or site settings to clear or block site data, cookies, and local storage. Blocking essential storage may prevent sign-in from working. Clearing site data removes this browser's preferences and consent choice, and any records an earlier version saved here that were not uploaded. It does not delete your online account records or downloaded exports; use Settings for account and data deletion.</p>
    <h2>Third-party storage</h2><p>Supabase Auth stores the sign-in session in browser storage. The website host, CDN, font provider, browser, or operating system may use their own technologies or logs. Review their policies and settings for details; NetraOS does not control those provider technologies. See the <a href="#privacy" data-public-action="privacy">Privacy Policy</a> for providers and information handling.</p>
    <h2>Contact</h2><p>For questions about cookies or privacy, email <a href="mailto:hello@netraos.co.ke">hello@netraos.co.ke</a>. For security concerns, email <a href="mailto:security@netraos.io">security@netraos.io</a>.</p>`;
  return { title, content, updated: "December 17, 2026", isTerms, isPrivacy, isCookies };
}

function renderLegalPage(page) {
  const { title, content, updated } = getLegalDocument(page);
  return `<main class="legal-page"><header class="public-header"><a class="public-brand" href="#home" data-public-action="landing" aria-label="NetraOS home">${renderBrandMark()}<span><strong>NETRA<span>OS</span></strong><small>YOUR FINANCIAL OPERATING SYSTEM</small></span></a><button class="auth-back" type="button" data-public-action="landing">← Back to NetraOS</button></header><article class="legal-card"><div class="section-kicker">NETRAOS · ${title.toUpperCase()}</div><h1>${title}.</h1><p class="legal-updated">Last updated ${updated}</p>${content}${page === "cookies" ? '<button class="secondary-button legal-cookie-manage" type="button" data-cookie-manage>Manage cookie preferences</button>' : ""}<a class="public-primary legal-back" href="#signup" data-public-action="signup">Continue to signup <span>↗</span></a></article><footer class="public-footer"><span>NETRAOS · YOUR FINANCIAL OPERATING SYSTEM</span><nav aria-label="Legal"><a href="#terms" data-public-action="terms">Terms</a><a href="#privacy" data-public-action="privacy">Privacy</a><a href="#cookies" data-public-action="cookies">Cookies</a></nav>${renderSocialLinks("footer-social-links public-social-links")}<small>© ${new Date().getFullYear()} NetraOS. All rights reserved.</small></footer></main>`;
}

function downloadLegalDocument(page) {
  const { title, content, updated, isTerms, isCookies } = getLegalDocument(page);
  const documentType = isTerms ? "TERMS OF SERVICE" : isCookies ? "COOKIE POLICY" : "PRIVACY POLICY";
  const W = 595.28, H = 841.89, M = 44, FOOT = 48;
  const colors = { ink: "#16241D", body: "#3B4A42", muted: "#6B7A71", green: "#13875F", deep: "#0E3B2C", gold: "#C9A24A", line: "#DCE6DF", white: "#FFFFFF" };
  const rgb = hex => [0, 2, 4].map(i => (parseInt(hex.slice(1).slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
  const num = value => String(Math.round(value * 100) / 100);
  const clean = value => String(value || "").replace(/→/g, ">>").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
  const escape = value => clean(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const measure = (value, size) => clean(value).length * size * 0.51;
  const wrap = (value, size, maxWidth) => {
    const lines = [];
    let line = "";
    clean(value).split(" ").forEach(word => {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next, size) > maxWidth) { lines.push(line); line = word; }
      else line = next;
    });
    if (line) lines.push(line);
    return lines;
  };
  const source = document.createElement("div");
  source.innerHTML = content;
  const blocks = [...source.children].map(node => ({ heading: node.tagName === "H2", text: node.textContent.trim() })).filter(block => block.text);
  const pages = [];
  let stream = [];
  let y = 72;
  const pushText = (x, top, size, value, options = {}) => {
    const face = options.bold ? "F2" : "F1";
    const textX = options.alignRight ? x - measure(value, size) : x;
    stream.push(`${rgb(options.color || colors.body)} rg BT /${face} ${num(size)} Tf ${num(textX)} ${num(H - top)} Td (${escape(value)}) Tj ET\n`);
  };
  const circlePath = (cx, cy, radius) => {
    const k = radius * 0.5523;
    return `${num(cx + radius)} ${num(cy)} m ${num(cx + radius)} ${num(cy + k)} ${num(cx + k)} ${num(cy + radius)} ${num(cx)} ${num(cy + radius)} c ${num(cx - k)} ${num(cy + radius)} ${num(cx - radius)} ${num(cy + k)} ${num(cx - radius)} ${num(cy)} c ${num(cx - radius)} ${num(cy - k)} ${num(cx - k)} ${num(cy - radius)} ${num(cx)} ${num(cy - radius)} c ${num(cx + k)} ${num(cy - radius)} ${num(cx + radius)} ${num(cy - k)} ${num(cx + radius)} ${num(cy)} c h`;
  };
  const drawEye = (x, top, size, { lid, accent, ring, ringWidth = 3, lidWidth = 7, irisWidth = 5.5 } = {}) => {
    const scale = size / 256;
    stream.push(`q ${num(scale)} 0 0 -${num(scale)} ${num(x)} ${num(H - top)} cm\n`);
    if (ring) stream.push(`${rgb(ring)} RG ${num(ringWidth)} w ${circlePath(128, 128, 112)} S\n`);
    stream.push(`${rgb(lid)} RG ${num(lidWidth)} w 56.32 128 m 104.11 83.63 151.89 83.63 199.68 128 c 151.89 172.37 104.11 172.37 56.32 128 c S\n`);
    stream.push(`${rgb(accent)} RG ${num(irisWidth)} w ${circlePath(128, 128, 33.28)} S\n`);
    stream.push(`${rgb(accent)} RG ${num(irisWidth)} w 112.64 138.24 m 128 117.76 l 143.36 138.24 l S\n`);
    stream.push(`${rgb(lid)} rg ${circlePath(128, 128, 8.19)} f\n`);
    stream.push(`${rgb(accent)} rg ${circlePath(56.32, 128, 3.5)} f ${circlePath(199.68, 128, 3.5)} f\nQ\n`);
  };
  const newPage = () => { stream = []; pages.push(stream); y = 76; };
  newPage();
  pushText(M, y + 28, 24, title, { bold: true, color: colors.ink });
  pushText(M, y + 45, 8.5, `${documentType}  |  LAST UPDATED ${updated.toUpperCase()}`, { bold: true, color: colors.green });
  stream.push(`${rgb(colors.line)} RG 0.8 w ${num(M)} ${num(H - (y + 56))} m ${num(W - M)} ${num(H - (y + 56))} l S\n`);
  y += 76;
  blocks.forEach(block => {
    const size = block.heading ? 10.5 : 8.4;
    const leading = block.heading ? 14 : 12;
    const lines = wrap(block.text, size, W - M * 2);
    const height = (block.heading ? 19 : 4) + lines.length * leading + (block.heading ? 1 : 8);
    if (y + height > H - FOOT - 8) newPage();
    if (block.heading) {
      pushText(M, y + 10, size, block.text, { bold: true, color: colors.green });
      y += 18;
    }
    lines.forEach(line => { pushText(M, y + 9, size, line); y += leading; });
    y += block.heading ? 9 : 2;
  });
  const total = pages.length;
  pages.forEach((page, index) => {
    stream = page;
    stream.push(`${rgb(colors.deep)} rg 0 ${num(H - 52)} ${num(W)} 52 re f\n`);
    stream.push(`${rgb(colors.gold)} rg 0 ${num(H - 54)} ${num(W)} 2 re f\n`);
    drawEye(M, 11, 30, { lid: "#F2F1E1", accent: "#E3B74B", ring: "#1F2937", ringWidth: 1, lidWidth: 7 });
    pushText(M + 40, 26, 13, "NETRAOS", { bold: true, color: colors.white });
    pushText(M + 40, 39, 6.2, "YOUR FINANCIAL OPERATING SYSTEM", { color: "#A9D3BF" });
    pushText(W - M, 24, 7.2, "LEGAL DOCUMENT", { bold: true, color: colors.gold });
    pushText(W - M, 38, 6.5, `${documentType}  |  ${updated}`, { color: "#A9D3BF", alignRight: true });
    stream.push(`${rgb(colors.line)} RG 0.7 w ${num(M)} 40 m ${num(W - M)} 40 l S\n`);
    pushText(M, H - 28, 6.5, `NetraOS  |  ${title}  |  ${updated}`, { color: colors.muted });
    const pageLabel = `Page ${index + 1} of ${total}`;
    pushText(W - M - measure(pageLabel, 6.5), H - 28, 6.5, pageLabel, { bold: true, color: colors.muted });
    stream.push("q /G1 gs\n");
    drawEye((W - 300) / 2, 255, 300, { lid: colors.green, accent: colors.gold, ring: colors.green, ringWidth: 2.2, lidWidth: 5, irisWidth: 4 });
    pushText(W / 2 - 80, 600, 34, "NETRAOS", { bold: true, color: colors.green });
    pushText(W / 2 - 66, 622, 8, "OFFICIAL POLICY DOCUMENT", { bold: true, color: colors.green });
    stream.push("Q\n");
  });
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ")}] /Count ${total} >>`,
    "<< /Font << /F1 4 0 R /F2 5 0 R >> /ExtGState << /G1 << /Type /ExtGState /ca 0.055 /CA 0.055 >> >> >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
  ];
  pages.forEach((page, index) => {
    const body = page.join("");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources 3 0 R /Contents ${7 + index * 2} 0 R >>`);
    objects.push(`<< /Length ${body.length} >>\nstream\n${body}endstream`);
  });
  const infoId = 6 + total * 2;
  objects.push(`<< /Title (${escape(title)}) /Author (NetraOS) /Creator (NetraOS) /Producer (NetraOS) >>`);
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach(offset => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  const filename = isTerms ? "netraos-terms-of-service.pdf" : isCookies ? "netraos-cookie-policy.pdf" : "netraos-privacy-policy.pdf";
  saveFile(filename, pdf, "application/pdf");
}

const phoneIntroStorageKey = "netraos-phone-intro-seen-v1";


function showPhoneSplash() {
  if (!publicShell || !appShell) return;
  appShell.hidden = true;
  publicShell.hidden = false;
  document.body.classList.remove("public-view");
  document.body.classList.add("auth-view", "phone-entry-view");
  setRoute("launch");
  publicShell.innerHTML = '<main class="phone-splash" data-phone-splash aria-label="Loading NetraOS"><div class="phone-splash-glow" aria-hidden="true"></div><div class="phone-splash-brand"><span class="phone-splash-mark">' + renderBrandMark() + '</span><span class="phone-splash-name">NETRA<span>OS</span></span><span class="phone-splash-tag">Your financial operating system</span></div><div class="phone-splash-bar" aria-hidden="true"><i></i></div></main>';
  const splash = publicShell.querySelector("[data-phone-splash]");
  window.setTimeout(() => splash?.classList.add("is-loading"), 3000);
  window.setTimeout(() => {
    // Session restoration can open the dashboard while the phone splash is
    // waiting. Do not let this stale timer replace an authenticated workspace.
    if (localAppSessionActive || !appShell.hidden) return;
    if (!phoneNavQuery.matches) { showPublicPage("landing"); return; }
    let introSeen = false;
    try { introSeen = appStorage.getItem(phoneIntroStorageKey) === "true"; } catch { /* Treat unavailable storage as a first visit. */ }
    if (introSeen) showPhoneWelcome();
    else showPhoneIntro();
  }, 3850);
}

function showPhoneWelcome() {
  if (!publicShell || !appShell) return;
  appShell.hidden = true;
  publicShell.hidden = false;
  document.body.classList.remove("public-view");
  document.body.classList.add("auth-view", "phone-entry-view");
  setRoute("welcome");
  publicShell.innerHTML = '<main class="phone-entry phone-entry-welcome"><img class="phone-welcome-art" src="assets/intro.jpg" alt="A bald eagle soaring above snowy mountains under a bright blue sky" fetchpriority="high"><div class="phone-welcome-shade" aria-hidden="true"></div><section class="phone-welcome-copy"><span class="phone-entry-kicker">YOUR FINANCIAL OPERATING SYSTEM</span><h1>See your money<br><em>with more clarity.</em></h1><p>Bring your balances, monthly plan, and goals together in one private workspace.</p></section><section class="phone-entry-actions-panel" aria-label="Get started with NetraOS"><div class="phone-entry-actions"><button class="public-primary" type="button" data-public-action="signup">Create an account</button><button class="phone-entry-secondary" type="button" data-public-action="login">Sign in</button><button class="phone-entry-tour" type="button" data-phone-replay-intro>Take a quick tour</button></div></section></main>';
  publicShell.querySelector("[data-phone-replay-intro]")?.addEventListener("click", showPhoneIntro);
}

function showPhoneIntro() {
  if (!publicShell || !appShell) return;
  const slides = [
    { icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 4l9 6.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><path d="M8 20v-6h8v6M7 10h.01M12 10h.01M17 10h.01"/></svg>', label: "GET A CLEAR PICTURE", title: "Your money, in one view.", titleLead: "Your money,", titleAccent: "in one view.", copy: "Track cash, bank and M-Pesa balances alongside what you owe. NetraOS brings the pieces together so you can understand your overall position.", image: "assets/tour%201.png", imageAlt: "A 3D green wallet with a financial growth chart and coins" },
    { icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v3m10-3v3M4.5 9h15M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5Z"/><path d="m8 14 2.2 2.2L16 11"/></svg>', label: "MAKE A PLAN", title: "Give your month a direction.", titleLead: "Give your month a", titleAccent: "direction.", copy: "Record income, set spending plans and build savings goals. Simple projections help you see how steady contributions can grow over time.", image: "assets/tour%202.png", imageAlt: "A 3D calendar, clock, and check mark for planning your month" },
    { icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/><path d="m9.2 12.2 1.8 1.8 3.8-4"/></svg>', label: "KEEP MOVING", title: "Progress, at your pace.", titleLead: "Progress,", titleAccent: "at your pace.", copy: "Turn goals into quests, follow milestones and review your progress. Mask amounts when you need privacy, and keep a downloadable backup of your data.", image: "assets/tour%203.png", imageAlt: "A 3D financial growth chart, check mark, and trophy" }
  ];
  appShell.hidden = true;
  publicShell.hidden = false;
  document.body.classList.remove("public-view");
  document.body.classList.add("auth-view", "phone-entry-view");
  setRoute("intro");
  const cards = slides.map((slide, index) => {
    const cardLabel = 'Card ' + (index + 1) + ' of ' + slides.length;
    const content = slide.image
      ? '<div class="phone-intro-hero"><div class="phone-intro-hero-glow" aria-hidden="true"></div><img src="' + slide.image + '" alt="' + slide.imageAlt + '" fetchpriority="' + (index ? 'low' : 'high') + '" loading="' + (index ? 'lazy' : 'eager') + '"></div><div class="phone-intro-content-card"><div class="phone-intro-eyebrow"><span class="phone-intro-icon" aria-hidden="true">' + slide.icon + '</span><span class="phone-intro-plan-label">' + slide.label + '</span></div><h1>' + slide.titleLead + '<br><em>' + slide.titleAccent + '</em></h1><p>' + slide.copy + '</p></div>'
      : '<span class="phone-intro-icon" aria-hidden="true">' + slide.icon + '</span><span class="phone-entry-kicker">' + slide.label + '</span><h1>' + slide.title + '</h1><p>' + slide.copy + '</p>';
    return '<article class="phone-intro-card' + (slide.image ? ' phone-intro-illustrated-card' : '') + '" data-intro-card aria-label="' + cardLabel + '" ' + (index ? 'hidden' : '') + '>' + content + '</article>';
  }).join("");
  const dots = slides.map((slide, index) => '<span class="phone-intro-dot' + (index ? '' : ' is-active') + '" data-intro-dot aria-hidden="true"></span>').join("");
  publicShell.innerHTML = '<main class="phone-entry phone-entry-intro"><header class="phone-intro-header"><span class="phone-intro-header-label">A QUICK TOUR</span><button class="phone-intro-skip" type="button" data-intro-skip>Skip</button></header><div class="phone-intro-progress"><span data-intro-progress></span></div><section class="phone-intro-stage" data-intro-track aria-live="polite">' + cards + '</section><footer class="phone-intro-footer"><span class="phone-intro-count" data-intro-count>1 / ' + slides.length + '</span><div class="phone-intro-dots" aria-hidden="true">' + dots + '</div><button class="phone-intro-next" type="button" data-intro-next>Next <span>→</span></button></footer></main>';
  const cardNodes = [...publicShell.querySelectorAll("[data-intro-card]")];
  const dotNodes = [...publicShell.querySelectorAll("[data-intro-dot]")];
  const next = publicShell.querySelector("[data-intro-next]");
  const count = publicShell.querySelector("[data-intro-count]");
  const progress = publicShell.querySelector("[data-intro-progress]");
  let active = 0;
  const finish = () => {
    try { appStorage.setItem(phoneIntroStorageKey, "true"); } catch { /* Continue even when browser storage is unavailable. */ }
    showPhoneWelcome();
  };
  let moving = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragX = 0;
  let dragCard = null;
  let dragPointerId = null;
  const render = () => {
    cardNodes.forEach((card, index) => {
      card.hidden = index < active || index > active + 1;
      card.classList.remove("is-top", "is-next", "is-dragging", "is-out-left", "is-out-right");
      card.style.removeProperty("transform");
      card.style.removeProperty("opacity");
      card.setAttribute("aria-hidden", index === active ? "false" : "true");
      if (index === active) card.classList.add("is-top");
      else if (index === active + 1) card.classList.add("is-next");
    });
    dotNodes.forEach((dot, index) => dot.classList.toggle("is-active", index === active));
    count.textContent = (active + 1) + " / " + slides.length;
    progress.style.width = ((active + 1) / slides.length * 100) + "%";
    next.innerHTML = active === slides.length - 1 ? 'Get started' : 'Next <span>→</span>';
  };
  const advance = (direction = 1) => {
    if (moving) return;
    if (active >= slides.length - 1) { finish(); return; }
    moving = true;
    const card = cardNodes[active];
    card.classList.add(direction < 0 ? "is-out-left" : "is-out-right");
    window.setTimeout(() => { active += 1; moving = false; render(); }, 260);
  };
  next.addEventListener("click", advance);
  publicShell.querySelector("[data-intro-skip]").addEventListener("click", finish);
  const track = publicShell.querySelector("[data-intro-track]");
  track.addEventListener("pointerdown", event => {
    if (moving || event.button > 0) return;
    const card = cardNodes[active];
    if (!card || !card.contains(event.target)) return;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    dragX = 0;
    dragCard = card;
    dragPointerId = event.pointerId;
    card.classList.add("is-dragging");
    card.setPointerCapture?.(event.pointerId);
  });
  track.addEventListener("pointermove", event => {
    if (!dragCard || event.pointerId !== dragPointerId) return;
    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;
    if (Math.abs(dy) > Math.abs(dx) * 1.2 && Math.abs(dy) > 10) {
      dragCard.classList.remove("is-dragging");
      dragCard = null;
      dragPointerId = null;
      return;
    }
    dragX = dx;
    const rotation = Math.max(-16, Math.min(16, dx * 0.055));
    dragCard.style.transform = `translate3d(${dx}px, ${dy * 0.12}px, 0) rotate(${rotation}deg)`;
    dragCard.style.opacity = String(Math.max(0.55, 1 - Math.abs(dx) / 700));
  });
  const endDrag = (event, canceled = false) => {
    if (!dragCard || (event && event.pointerId !== dragPointerId)) return;
    const card = dragCard;
    const distance = dragX;
    dragCard = null;
    dragPointerId = null;
    const threshold = Math.max(64, track.clientWidth * 0.2);
    if (!canceled && Math.abs(distance) >= threshold) {
      moving = true;
      card.classList.remove("is-dragging");
      card.classList.add(distance < 0 ? "is-out-left" : "is-out-right");
      card.style.removeProperty("transform");
      card.style.removeProperty("opacity");
      window.setTimeout(() => {
        if (active < slides.length - 1) { active += 1; moving = false; render(); }
        else finish();
      }, 260);
    } else {
      card.classList.remove("is-dragging");
      card.style.removeProperty("transform");
      card.style.removeProperty("opacity");
    }
  };
  track.addEventListener("pointerup", endDrag);
  track.addEventListener("pointercancel", event => endDrag(event, true));
  track.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); advance(event.key === "ArrowLeft" ? -1 : 1); }
  });
  render();
}

// Render public landing/auth pages and their responsive feature content.
// Shared fluid hero artwork used by the sign-in / sign-up cards and the phone welcome screen.
function renderFluidArt() {
  return `<div class="auth-fluid-art" aria-hidden="true">
          <span class="fluid-shape fluid-shape-a"></span><span class="fluid-shape fluid-shape-b"></span><span class="fluid-shape fluid-shape-c"></span><span class="fluid-shape fluid-shape-d"></span><span class="fluid-shape fluid-shape-e"></span><span class="fluid-shape fluid-shape-f"></span><span class="fluid-shape fluid-shape-g"></span>
          <svg class="auth-network-lines" viewBox="0 0 1200 560" preserveAspectRatio="xMidYMin slice"><path d="M105 288 238 187 348 254 492 119 622 203 760 121 875 210 1036 126M238 187l-24 157 134-90 144 146 130-197 138 173 115-166 161 176M348 254l-34 175 178-29 134 113 130-140 138 63 142-82"/><path class="network-wire" d="m492 119 38-65 85 12 7 137M875 210l35 140 126 0 36 103M214 344l-68 52 19 77 149-44"/><circle cx="105" cy="288" r="5"/><circle cx="238" cy="187" r="6"/><circle cx="348" cy="254" r="4"/><circle cx="492" cy="119" r="5"/><circle cx="622" cy="203" r="4"/><circle cx="760" cy="121" r="6"/><circle cx="875" cy="210" r="5"/><circle cx="1036" cy="126" r="4"/><circle cx="622" cy="429" r="5"/><circle cx="910" cy="350" r="4"/><circle cx="1061" cy="350" r="5"/><circle cx="165" cy="473" r="4"/><path class="network-hex" d="m530 44 21 12v24l-21 12-21-12V56zM1060 332l16 9v19l-16 9-16-9v-19zM163 456l18 10v20l-18 10-18-10v-20z"/></svg>
          <i class="fluid-speck speck-one"></i><i class="fluid-speck speck-two"></i><i class="fluid-speck speck-three"></i><i class="fluid-speck speck-four"></i>
        </div>`;
}

function signupPasswordRequirements(password) {
  return {
    length: Array.from(password).length >= 8,
    uppercase: /[A-Z]/.test(password),
    special: /[^A-Za-z0-9\s]/.test(password),
    number: /[0-9]/.test(password)
  };
}

function updateSignupPasswordChips(form) {
  const input = form?.querySelector('input[name="password"]');
  const group = form?.querySelector("[data-password-rules]");
  if (!input || !group) return signupPasswordRequirements("");
  const rules = signupPasswordRequirements(input.value);
  let satisfied = 0;
  group.querySelectorAll("[data-password-rule]").forEach(chip => {
    const passed = Boolean(rules[chip.dataset.passwordRule]);
    chip.classList.toggle("is-met", passed);
    chip.querySelector("span").textContent = passed ? "✓" : "○";
    chip.setAttribute("aria-label", `${chip.textContent.trim().replace(/^[✓○]\s*/, "")}: ${passed ? "met" : "not met"}`);
    if (passed) satisfied += 1;
  });
  group.setAttribute("aria-label", `Password requirements: ${satisfied} of 4 met`);
  return rules;
}

function showPublicPage(page = "landing", { preserveAuthCallback = false } = {}) {
  if (page === "landing" && window.matchMedia("(max-width: 880px)").matches) {
    showPhoneWelcome();
    return;
  }

  if (!publicShell || !appShell) return;
  appShell.hidden = true;
  publicShell.hidden = false;
  document.body.classList.remove("phone-entry-view");
  document.body.classList.toggle("public-view", page === "landing");
  document.body.classList.toggle("auth-view", page !== "landing");
  if (!preserveAuthCallback) setRoute(page === "landing" ? "home" : page);
  if (["terms", "privacy", "cookies"].includes(page)) document.querySelector("[data-cookie-banner]")?.remove();
  if (page === "landing") {
    publicShell.innerHTML = `
      <div class="public-page">
        <header class="public-header landing-header">
          <a class="public-brand" href="#home" data-public-action="landing" aria-label="NetraOS home">${renderBrandMark()}<span><strong>NETRA<span>OS</span></strong><small>YOUR FINANCIAL OPERATING SYSTEM</small></span></a>
          <nav class="public-nav" aria-label="Public navigation"><div class="landing-nav-links"><a class="landing-nav-current" href="#home">Home</a><a href="#features">Features</a><a href="#about">About</a><a href="#faq">FAQ</a><a href="#contact">Contact</a></div><button class="icon-button theme-toggle public-theme-toggle landing-theme-toggle" type="button" data-theme-toggle aria-pressed="false" aria-label="Enable dark mode" title="Enable dark mode"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="theme-moon"><path d="M20.4 15.2A8.5 8.5 0 0 1 8.8 3.6a8.6 8.6 0 1 0 11.6 11.6Z" /></g><g class="theme-sun"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></g></svg></button><button type="button" data-public-action="login">Log in</button><button class="public-nav-cta" type="button" data-public-action="signup">Open NetraOS <span>↗</span></button></nav>
        </header>
        <main>
          <section class="landing-hero landing-hero-v2">
            <div class="landing-copy landing-copy-v2">
              <div class="landing-eyebrow landing-manifesto" aria-label="Plan. Track. Grow."><span>Plan</span><b>·</b><span>Track</span><b>·</b><strong>Grow</strong></div>
              <h1>Your money,<br>with <em>a plan.</em></h1>
              <p>Track assets, debts, income, spending, savings goals, and Kenya take-home estimates in one clear place.</p>
              <div class="landing-actions"><button class="public-primary" type="button" data-public-action="signup">Get started <span>↗</span></button><a class="landing-text-link" href="#features">Learn more <span>↓</span></a></div>
              <a class="landing-download-link" href="https://github.com/XIVVIX988/NetraOS-APP/releases/latest/download/NetraOS-Setup.exe" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">↓</span> Download the desktop app for Windows</a>
            </div>
            <div class="landing-visual" aria-label="Illustrative NetraOS dashboard preview">
              <div class="landing-orbit orbit-one"></div><div class="landing-orbit orbit-two"></div>
              <div class="dashboard-mockup">
                <div class="mockup-topbar"><span class="mockup-brand">${renderBrandMark()}<b>NETRA<span>OS</span></b></span><span class="mockup-pill"><i></i> APP PREVIEW</span><span class="mockup-avatar" aria-hidden="true">A</span></div>
                <div class="mockup-greeting"><div><small>YOUR FINANCIAL SNAPSHOT</small><h2>Your money, in one view.</h2><p>Balances and plans, together.</p></div><span class="mockup-period">This month⌄</span></div>
                <div class="mockup-metrics"><article class="mockup-networth"><small>NET WORTH</small><strong>KSh 0</strong><span>Assets minus liabilities</span><svg viewBox="0 0 180 38" aria-hidden="true"><path d="M0 29 C18 26 18 15 36 18 S56 31 74 19 98 12 113 18 137 27 152 14 168 12 180 5" fill="none" stroke="#14835e" stroke-width="2.5"/></svg></article><article><small>MONTHLY INCOME</small><strong>KSh 0</strong><span>Ready for your first entry</span><i class="mockup-icon income">↙</i></article><article><small>MONTHLY SPENDING</small><strong>KSh 0</strong><span>Track your outflow</span><i class="mockup-icon spending">↗</i></article></div>
                <div class="mockup-lower"><article class="mockup-cashflow"><div class="mockup-section-title"><span><b>Cash flow</b><small>Income &amp; spending</small></span><small>KSh</small></div><div class="mockup-chart"><div class="mockup-chart-grid"><i></i><i></i><i></i></div><span><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div><div class="mockup-months"><span>Mar</span><span>Apr</span><span>May</span><span>Jun</span><span>Jul</span><span>Aug</span><span>Sep</span><span>Oct</span></div></article><article class="mockup-quest"><div class="mockup-section-title"><span><b>Active quest</b><small>Your next milestone</small></span><span class="mockup-quest-glyph">◈</span></div><strong>Emergency fund</strong><div class="mockup-quest-track"><i></i></div><small>Start with a goal that matters to you.</small></article></div>
                <div class="mockup-caption">Sample layout · Your figures appear when you add data</div>
              </div>
              <div class="floating-note floating-note-top"><span>◉</span><div><small>YOUR POSITION</small><strong>One clear view</strong></div></div>
              <div class="floating-note floating-note-bottom"><span>↗</span><div><small>YOUR NEXT MOVE</small><strong>Progress, at your pace</strong></div></div>
            </div>
          </section>
          <section class="landing-feature-strip" id="features" aria-label="NetraOS features"><article><span>◉</span><div><strong>See your full picture</strong><small>Assets, debts, cash flow, and net worth</small></div></article><article><span>↗</span><div><strong>Make informed decisions</strong><small>Income, spending, savings, and trends</small></div></article><article><span>◎</span><div><strong>Build lasting goals</strong><small>Quest progress, priorities, and achievements</small></div></article><article><span>％</span><div><strong>Plan with confidence</strong><small>Kenya take-home estimates and data controls</small></div></article></section>
          <section class="landing-deep-dive" id="about"><div class="landing-deep-copy"><div class="landing-eyebrow"><i></i> A BETTER VIEW, STEP BY STEP</div><h2>From the big picture<br>to your next move.</h2><p>Bring your financial basics together, then build from there. NetraOS helps you understand your money, stay focused on long-term goals, and keep control of your account.</p><ul><li><i>✓</i> Track bank, cash, and M-Pesa balances alongside debts, income, budgets, and spending</li><li><i>✓</i> Compare cash flow, savings, and net worth over time</li><li><i>✓</i> Turn financial goals into prioritized quests, progress, and achievements</li><li><i>✓</i> Project savings, estimate Kenya take-home pay, and manage display currency</li><li><i>✓</i> Protect your privacy and export backups or reports</li></ul><button class="public-primary" type="button" data-public-action="signup">Build your financial picture <span>↗</span></button></div><div class="insight-collage"><article class="insight-card insight-progress"><div class="insight-card-head"><span><small>QUEST PROGRESS</small><strong>Emergency fund</strong></span><i>◈</i></div><div class="insight-progress-line"><span></span></div><div class="insight-card-foot"><small>One goal at a time</small><strong>0%</strong></div></article><article class="insight-card insight-rate"><small>SAVINGS RATE</small><strong>0<span>%</span></strong><div class="insight-sparkline"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><small>Calculated from your monthly plan</small></article><article class="insight-card insight-budget"><i>▤</i><small>MONTHLY BUDGET</small><strong>KSh 0</strong><span>Set your first budget line</span></article><article class="insight-card insight-note"><span>✳</span><p>Your plan should work for your life—not the other way around.</p></article></div></section>
          ${renderLandingFaq()}
          <section class="landing-contact" id="contact" aria-labelledby="landing-contact-title">
            <div class="landing-contact-intro">
              <span class="landing-faq-index">NETRAOS / CONTACT</span>
              <h2 id="landing-contact-title">Talk to a<br>real person.</h2>
              <p>Questions about NetraOS, partnerships or press? Reach us through any channel below.</p>
            </div>
            <div class="landing-contact-grid">
              <article class="landing-contact-card"><span class="landing-contact-icon" aria-hidden="true">⌖</span><div><small>ADDRESS</small><address><strong>NetraOS Technologies Lab</strong>The Mirage Towers, 8th Floor, Tower 2<br>Chiromo Road, Westlands<br>Nairobi, Kenya</address></div></article>
              <a class="landing-contact-card" href="tel:+254700000988"><span class="landing-contact-icon" aria-hidden="true">☎</span><div><small>CALL</small><strong>+254 (0) 700 000 988</strong><em>Primary Operations Desk</em></div></a>
              <a class="landing-contact-card" href="https://wa.me/254799000988" target="_blank" rel="noopener"><span class="landing-contact-icon" aria-hidden="true">✉</span><div><small>WHATSAPP</small><strong>+254 (0) 799 000 988</strong><em>WhatsApp only</em></div></a>
              <article class="landing-contact-card"><span class="landing-contact-icon" aria-hidden="true">@</span><div><small>EMAIL</small><a href="mailto:hello@netraos.co.ke"><strong>hello@netraos.co.ke</strong></a><em>Support</em><a href="mailto:press@netraos.io"><strong>press@netraos.io</strong></a><em>Press</em></div></article>
            </div>
          </section>
          <section class="landing-bottom-cta"><div><small>START WHERE YOU ARE</small><h2>Make your next money move with clarity.</h2></div><button class="public-primary" type="button" data-public-action="signup">Open NetraOS <span>↗</span></button></section>
        </main>
        <button class="landing-back-top" type="button" aria-label="Back to top" title="Back to top">↑</button>
        <footer class="public-footer"><span>NETRAOS · YOUR FINANCIAL OPERATING SYSTEM</span><span>Kenyan shillings · KSh</span><nav aria-label="Legal"><a href="#terms" data-public-action="terms">Terms</a><a href="#privacy" data-public-action="privacy">Privacy</a><a href="#cookies" data-public-action="cookies">Cookies</a></nav>${renderSocialLinks("footer-social-links public-social-links")}<small>© ${new Date().getFullYear()} NetraOS. All rights reserved.</small></footer>
      </div>`;
    setupLandingScrollEffects();
    setupLandingFaq();
  } else if (page === "terms" || page === "privacy" || page === "cookies") {
    publicShell.innerHTML = renderLegalPage(page);
  } else {
    const isSignup = page === "signup";
    publicShell.innerHTML = `
      <div class="auth-page${isSignup ? " auth-signup-page" : " auth-login-page"}">
        <img class="auth-signup-background" src="assets/sign%20up.jpeg" alt="A bald eagle soaring above clouds and mountain peaks" fetchpriority="high">
        <button class="auth-back auth-back-icon" type="button" data-public-action="landing" aria-label="Back to NetraOS home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m7 7-7-7 7-7"/></svg><span>Home</span></button>
        <section class="auth-card">
          <div class="auth-content">
          <div class="section-kicker${isSignup ? "" : " auth-welcome-text"}">${isSignup ? "GET STARTED" : "WELCOME BACK"}</div>
          <h1>${isSignup ? "Create Your Account" : "Log in to NetraOS."}</h1>
          <form class="auth-form" data-auth-form="${isSignup ? "signup" : "login"}" novalidate>
            ${isSignup ? `<label class="inventory-form-field"><span>Full Name</span><span class="auth-input-shell"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4 21c0-4.2 3.4-7 8-7s8 2.8 8 7"/></svg><input name="name" type="text" autocomplete="name" maxlength="80" placeholder="Enter your full name" required></span></label>` : ""}
            ${isSignup ? `<label class="inventory-form-field"><span>Phone Number <small>Optional</small></span><span class="auth-input-shell"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M10 18h4"/></svg><input name="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="e.g. +254 712 345 678"></span></label>` : ""}
            <label class="inventory-form-field"><span>${isSignup ? "Email Address" : "Email address"}</span><span class="auth-input-shell"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg><input name="email" type="email" autocomplete="email" maxlength="120" placeholder="you@example.com" required></span></label>
            ${isSignup ? `<div class="inventory-form-field"><span>Password</span><span class="auth-input-shell password-field"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg><input name="password" aria-label="Password" type="password" autocomplete="new-password" minlength="8" placeholder="Create a password" required><button class="password-toggle" type="button" data-password-toggle aria-pressed="false" aria-label="Show password" title="Show password"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="eye-open" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle class="eye-open" cx="12" cy="12" r="3"/><path class="eye-off" d="M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6C3.9 9.3 2 12 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1"/></svg></button></span></div>` : `<div class="inventory-form-field"><span>Password</span><span class="auth-input-shell password-field"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg><input name="password" aria-label="Password" type="password" autocomplete="current-password" placeholder="Your password" required><button class="password-toggle" type="button" data-password-toggle aria-pressed="false" aria-label="Show password" title="Show password"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="eye-open" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle class="eye-open" cx="12" cy="12" r="3"/><path class="eye-off" d="M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6C3.9 9.3 2 12 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1"/></svg></button></span></div>`}
            ${isSignup ? `<ul class="password-rules" data-password-rules role="group" aria-label="Password requirements"><li data-password-rule="length"><span aria-hidden="true">○</span> 8+ characters</li><li data-password-rule="uppercase"><span aria-hidden="true">○</span> One uppercase letter</li><li data-password-rule="special"><span aria-hidden="true">○</span> One special character</li><li data-password-rule="number"><span aria-hidden="true">○</span> One number</li></ul>` : ""}
            ${isSignup ? `<label class="inventory-form-field"><span>Confirm Password</span><span class="auth-input-shell password-field"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg><input name="confirmPassword" aria-label="Confirm Password" type="password" autocomplete="new-password" placeholder="Confirm your password" required><button class="password-toggle" type="button" data-password-toggle aria-pressed="false" aria-label="Show re-entered password" title="Show password"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="eye-open" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 19 2 12Z"/><circle class="eye-open" cx="12" cy="12" r="3"/><path class="eye-off" d="M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6C3.9 9.3 2 12 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1"/></svg></button></span><small class="password-match" data-password-match hidden></small></label>` : ""}
            ${isSignup ? `<label class="terms-consent"><input name="acceptTerms" type="checkbox" required><span>I agree to the <a href="#terms" target="_blank" rel="noopener">Terms of Service</a> and <a href="#privacy" target="_blank" rel="noopener">Privacy Policy</a>. See our <a href="#cookies" target="_blank" rel="noopener">Cookie Policy</a>.</span></label>` : ""}
            ${isSignup ? "" : '<button class="auth-reset-password" type="button" data-password-reset>Forgot your password?</button>'}
            <div class="auth-error" role="status" aria-live="polite" hidden></div>
            <button class="public-primary auth-submit" type="submit">${isSignup ? 'Create Account <span aria-hidden="true">→</span>' : "Log in"}</button>
            ${isSignup ? "" : '<button class="auth-passkey-button" type="button" data-passkey-signin><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a7 7 0 0 0-7 7v2m14 0v-2a7 7 0 0 0-14 0v4m4 0v-3a3 3 0 1 1 6 0v5m-3-5v8m-4-5v3m8-3v3"/></svg>Use a passkey / fingerprint</button>'}
            <div class="auth-divider"><span>OR</span></div>
            <button class="auth-google-button" type="button" data-oauth-signin="google"><span class="google-g-mark" aria-hidden="true">G</span>Continue with Google</button>
            <p class="auth-social-prompt">Or continue with</p>
            <div class="auth-social-links" aria-label="Other sign-in options"><a class="auth-social-link" href="#facebook-signin" data-oauth-signin="facebook">Facebook</a><span aria-hidden="true">·</span><a class="auth-social-link" href="#apple-signin" data-oauth-signin="apple">Apple</a></div>
          </form>
          <p class="auth-switch">${isSignup ? "Already have an account?" : "New to NetraOS?"} <button type="button" data-public-action="${isSignup ? "login" : "signup"}">${isSignup ? "Log in" : "Create an account"}</button></p>
          <p class="auth-preview-note">${isSignup ? "Your account is protected by your password. Confirmation links arrive by email." : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 3v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6z"/><path d="m8.5 12 2.3 2.3 4.8-5"/></svg><span>Sign in with your password or a passkey. Passkeys can use Windows Hello or your device’s fingerprint reader.</span>'}</p>
          </div>
        </section>
      </div>`;
  }
  const signupPasswordForm = publicShell.querySelector('[data-auth-form="signup"]');
  if (signupPasswordForm) {
    const passwordInput = signupPasswordForm.querySelector('input[name="password"]');
    const confirmInput = signupPasswordForm.querySelector('input[name="confirmPassword"]');
    const matchStatus = signupPasswordForm.querySelector("[data-password-match]");
    const updatePasswordFeedback = () => {
      updateSignupPasswordChips(signupPasswordForm);
      if (!confirmInput || !matchStatus) return;
      matchStatus.hidden = !confirmInput.value;
      const matches = Boolean(confirmInput.value) && confirmInput.value === passwordInput.value;
      matchStatus.textContent = matches ? "Passwords match." : "Passwords don’t match yet.";
      matchStatus.classList.toggle("is-match", matches);
    };
    passwordInput?.addEventListener("input", updatePasswordFeedback);
    confirmInput?.addEventListener("input", updatePasswordFeedback);
    updateSignupPasswordChips(signupPasswordForm);
  }
  if (page === "login") {
    const loginError = publicShell.querySelector('[data-auth-form="login"] .auth-error');
    if (loginError) {
      loginError.textContent = "";
      loginError.hidden = true;
    }
  }
  publicShell.querySelectorAll("[data-oauth-signin]").forEach(oauthButton => oauthButton.addEventListener("click", async event => {
    event.preventDefault();
    if (oauthButton.getAttribute("aria-disabled") === "true") return;
    const provider = oauthButton.dataset.oauthSignin;
    const providerName = provider === "facebook" ? "Facebook" : provider === "apple" ? "Apple" : "Google";
    const authForm = oauthButton.closest("[data-auth-form]");
    const authError = authForm?.querySelector(".auth-error");
    const showGoogleError = message => {
      if (!authError) return;
      authError.textContent = message;
      authError.classList.remove("success");
      authError.hidden = false;
    };
    const isSignup = authForm?.dataset.authForm === "signup";
    if (isSignup && !authForm.elements.acceptTerms?.checked) {
      showGoogleError("Please accept the Terms and acknowledge the Privacy Policy before creating an account.");
      return;
    }
    if (!window.NetraSupabase?.enabled) {
      showGoogleError(`${providerName} sign-in isn’t available just now because the sign-in service couldn’t connect.`);
      return;
    }
    oauthButton.setAttribute("aria-disabled", "true");
    oauthButton.textContent = `Connecting to ${providerName}…`;
    try {
      sessionStorage.setItem(googleOAuthConsentStorageKey, isSignup ? "signup" : "login");
      const isLocalHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
      const redirectTo = isLocalHost
        ? `${window.location.origin}${window.location.pathname}`
        : window.NETRAOS_SUPABASE_CONFIG?.authRedirectUrl || `${window.location.origin}${window.location.pathname}`;
      const method = { google: "signInWithGoogle", facebook: "signInWithFacebook", apple: "signInWithApple" }[provider];
      const result = await window.NetraSupabase[method](redirectTo);
      if (result.error) throw result.error;
    } catch (error) {
      sessionStorage.removeItem(googleOAuthConsentStorageKey);
      oauthButton.removeAttribute("aria-disabled");
      if (provider === "google") {
        oauthButton.innerHTML = '<span class="google-g-mark" aria-hidden="true">G</span>Continue with Google';
      } else {
        oauthButton.textContent = providerName;
      }
      console.error(`${providerName} sign-in could not start:`, error?.message || error);
      showGoogleError(friendlyAuthMessage(error, `${providerName} sign-in couldn’t start. Check the provider setup and try again.`));
    }
  }));
  const passkeySignInButton = publicShell.querySelector("[data-passkey-signin]");
  passkeySignInButton?.addEventListener("click", async () => {
    const authForm = passkeySignInButton.closest("[data-auth-form]");
    const authError = authForm?.querySelector(".auth-error");
    const showError = message => {
      authError.textContent = message;
      authError.classList.remove("success");
      authError.hidden = false;
    };
    if (!window.NetraSupabase?.enabled || !window.NetraSupabase.passkeySupported) {
      showError("Passkey sign-in isn’t available in this browser or sign-in service yet.");
      return;
    }
    passkeySignInButton.disabled = true;
    passkeySignInButton.textContent = "Waiting for your passkey…";
    try {
      const result = await window.NetraSupabase.signInWithPasskey();
      if (result.error) throw result.error;
      const profile = await window.NetraSupabase.bootstrap();
      if (!profile) throw new Error("Passkey sign-in worked, but your account data couldn’t be loaded.");
      if (!profile.username) showPreferredNamePrompt(profile);
      else enterApp(profile);
    } catch (error) {
      console.error("Passkey sign-in failed:", { code: error?.code, message: error?.message || String(error) });
      showError(friendlyAuthMessage(error, "Passkey sign-in couldn’t finish. You can still use your email and password."));
      passkeySignInButton.disabled = false;
      passkeySignInButton.textContent = "Use a passkey / fingerprint";
    }
  });
  applyStoredSettings();
  if (["landing", "login", "signup"].includes(page)) window.setTimeout(showCookieBanner, 0);
}

// Auth calls that never answer should end with a message instead of an endless spinner.
// While the sign-in or sign-up page is scrolled, the eagle picture slowly shrinks and fades.
document.addEventListener("scroll", event => {
  const page = document.querySelector("#public-shell .auth-page");
  if (!page) return;
  const source = event.target;
  const offset = source === document || source === document.documentElement || source === document.body ? window.scrollY : source.scrollTop || 0;
  const amount = Math.min(1, Math.max(0, offset / 360));
  if (page.__shrink === amount) return;
  page.__shrink = amount;
  window.requestAnimationFrame(() => page.style.setProperty("--auth-shrink", amount.toFixed(3)));
}, { capture: true, passive: true });

function withAuthTimeout(promise, ms, message = "timeout") {
  return Promise.race([promise, new Promise((_, reject) => window.setTimeout(() => reject(new Error(message)), ms))]);
}

function showPasswordResetForm() {
  if (document.querySelector("dialog[data-password-reset-dialog]")) return;
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  dialog.dataset.passwordResetDialog = "";
  dialog.innerHTML = `<form class="inventory-form" novalidate><header class="inventory-dialog-heading"><div><span class="section-kicker">ACCOUNT SECURITY</span><h2>Choose a new password</h2></div></header><div class="inventory-form-fields"><p class="reset-copy">Your reset link is verified. A new password with at least 8 characters is needed.</p><label class="inventory-form-field"><span>New password</span><input name="password" type="password" minlength="8" autocomplete="new-password" required></label><p class="reset-status" role="status" aria-live="polite"></p></div><footer class="inventory-dialog-actions"><button class="inventory-submit" type="submit">Save password</button></footer></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const status = dialog.querySelector(".reset-status");
  const submitButton = form.querySelector('[type="submit"]');
  dialog.addEventListener("cancel", event => event.preventDefault());
  dialog.addEventListener("submit", async event => {
    event.preventDefault();
    if (submitButton.disabled) return;
    const password = String(form.elements.password.value || "");
    if (password.length < 8) { status.textContent = "A password with at least 8 characters is needed."; status.classList.add("error"); return; }
    submitButton.disabled = true;
    submitButton.textContent = "Saving…";
    status.textContent = "";
    status.classList.remove("error");
    try {
      const result = await withAuthTimeout(window.NetraSupabase.updatePassword(password), 20000);
      if (result?.error) throw result.error;
      // The password is already changed, so a slow sign-out must never leave this dialog stuck.
      try { await withAuthTimeout(window.NetraSupabase.signOut({ scope: "local" }), 5000); } catch { /* The old session clears on the next visit. */ }
      dialog.close();
      showPublicPage("login");
      showToast("Your password has been updated. You can sign in with it now.");
    } catch (error) {
      status.textContent = error?.message === "timeout"
        ? "This is taking too long. Check your connection and try again, or ask for a fresh reset link."
        : friendlyAuthMessage(error, "We couldn’t update your password just now. Please try again.");
      status.classList.add("error");
      submitButton.disabled = false;
      submitButton.textContent = "Save password";
    }
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (!hasCurrentCookieConsent()) window.setTimeout(showCookieBanner, 0);
  }, { once: true });
  dialog.showModal();
  form.elements.password.focus();
}

// Build profile and settings screens from the current browser-local preferences.
function renderProfilePage() {
  const profile = getStoredProfile() || { name: document.body.dataset.userName || "Jordan Davis", email: "" };
  const username = String(profile.username || profile.name.split(/\s+/)[0] || "");
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  const photoSource = getProfilePhotoSource(profile);
  const photo = photoSource
    ? `<img src="${escapeHTML(photoSource)}" alt="Profile photo">`
    : `<span>${escapeHTML(initials)}</span>`;
  const maxDate = localDateValue();
  return `
    <section class="account-page">
      <header class="inventory-heading"><div><div class="eyebrow"><span class="eyebrow-line"></span> YOUR ACCOUNT</div><h1>Your profile.</h1><p class="welcome-sub">Keep your name and contact details up to date.</p></div></header>
      <section class="panel account-panel">
        <div class="profile-summary"><span class="profile-initials profile-photo-preview">${photo}</span><div><strong>${escapeHTML(profile.username || profile.name)}</strong><small>${escapeHTML(profile.name)} · ${escapeHTML(profile.email || "No email added")}</small></div></div>
        <form class="account-form" data-account-form="profile">
          <div class="inventory-form-field profile-photo-field"><label for="profile-photo-input"><span>Profile image <small>Optional · any photo, up to 12 MB</small></span></label><input id="profile-photo-input" name="photo" type="file" accept="image/*"><button class="profile-photo-remove" type="button" data-remove-profile-image>Remove image</button></div>
          <label class="inventory-form-field"><span>Full name</span><input name="name" type="text" maxlength="80" value="${escapeHTML(profile.name)}" required></label>
          <label class="inventory-form-field"><span>Preferred name</span><input name="username" type="text" autocomplete="nickname" maxlength="40" value="${escapeHTML(username)}" required><small>Shown in greetings</small></label>
          <label class="inventory-form-field"><span>Email address</span><input name="email" type="email" maxlength="120" value="${escapeHTML(profile.email || "")}" required></label>
          <label class="inventory-form-field"><span>Phone number <small>Optional</small></span><input name="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="e.g. +254 712 345 678" value="${escapeHTML(profile.phone || "")}"></label>
          <label class="inventory-form-field"><span>Sex <small>Optional</small></span><select name="sex"><option value="">Prefer not to say</option><option value="female" ${profile.sex === "female" ? "selected" : ""}>Female</option><option value="male" ${profile.sex === "male" ? "selected" : ""}>Male</option><option value="intersex" ${profile.sex === "intersex" ? "selected" : ""}>Intersex</option><option value="other" ${profile.sex === "other" ? "selected" : ""}>Other</option></select></label>
          <label class="inventory-form-field profile-dob-field"><span>Date of birth <small>Optional</small></span><span class="profile-date-control"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg><input name="dateOfBirth" type="date" max="${maxDate}" value="${escapeHTML(profile.dateOfBirth || "")}" aria-describedby="profile-dob-help"></span><small id="profile-dob-help" class="profile-dob-help">Choose a date from the calendar. Future dates aren’t allowed.</small></label>
          <div class="account-form-actions settings-actions"><button class="inventory-submit" type="submit">Save changes</button></div>
        </form>
      </section>
    </section>
    ${renderAppFooter()}`;
}

function renderSettingsPage() {
  const settings = getStoredSettings();
  const currencyState = getCurrencyState();
  const profile = getStoredProfile() || { name: document.body.dataset.userName || "Jordan Davis", email: "" };
  const username = String(profile.username || profile.name.split(/\s+/)[0] || "");
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  const photoSource = getProfilePhotoSource(profile);
  const photo = photoSource ? `<img src="${escapeHTML(photoSource)}" alt="Profile photo">` : `<span>${escapeHTML(initials)}</span>`;
  const maxDate = localDateValue();
  const fiscalMonths = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const recentAudit = getSecurityAuditLog()
    .map(item => ({ ...item, timestamp: Date.parse(item.at) }))
    .filter(item => Number.isFinite(item.timestamp))
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 3);
  let privacyEnabled = false;
  try { privacyEnabled = appStorage.getItem(privacyModeStorageKey) === "true"; } catch { /* Use the visible default when storage is unavailable. */ }
  const pushConfigured = window.NetraPush?.isConfigured?.() === true;
  const pushPermission = window.NetraPush?.getPermission?.() || "default";
  const pushRegistrationState = window.NetraPush?.getRegistrationState?.() || "unknown";
  let pushStatus;
  if (!pushConfigured) pushStatus = "Firebase web settings and the public VAPID key still need to be configured.";
  else if (pushRegistrationState === "indeterminate") pushStatus = "Registration status is indeterminate. Close all NetraOS tabs, then open the app in a fresh tab before trying again.";
  else if (pushRegistrationState === "registering") pushStatus = "Registration is in progress. Keep this page open while Firebase responds.";
  else if (pushRegistrationState === "registered") pushStatus = "This device is registered for push notifications.";
  else if (pushRegistrationState === "deactivation_unconfirmed") pushStatus = "Device pause is unconfirmed. NetraOS will retry when this account is available online.";
  else if (pushRegistrationState === "paused") pushStatus = "Push notifications are paused for this device.";
  else if (window.NetraPush?.hasRegistered?.()) pushStatus = "This device is registered for push notifications.";
  else if (pushPermission === "denied") pushStatus = "Notifications are blocked for this site in your browser settings.";
  else if (pushPermission === "granted") pushStatus = "Notification permission is granted. Registration status is unknown in this page session; enable this device to check or register it.";
  else pushStatus = "This is optional. NetraOS will ask for permission only when you choose Enable.";
  const settingsTabs = [
    ["profile", "Profile"], ["privacy", "Privacy"], ["appearance", "Appearance"], ["currency", "Currency"], ["backups", "Backups"]
  ];
  const activeMobileSettingsTab = activeSettingsTab === "profile" ? "profile" : activeSettingsTab === "privacy" ? "security" : "preferences";
  const mobileSettingsTabs = [["profile", "Profile"], ["preferences", "Preferences"], ["security", "Security"]];
  return `
    <section class="account-page settings-page" data-mobile-view="${settingsMobileView}">
      <div class="settings-mobile-bar"><button type="button" data-settings-back aria-label="${settingsMobileView === "detail" ? "Back to settings" : "Back to dashboard"}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7"/></svg></button><strong data-settings-mobile-title>${escapeHTML(settingsMobileView === "detail" ? settingsMobileTitle : "Settings")}</strong></div>
      ${renderSettingsMobileMenu()}
      <header class="inventory-heading"><div><div class="eyebrow"><span class="eyebrow-line"></span> APP PREFERENCES</div><h1><span class="settings-title-desktop">Make it yours.</span><span class="settings-title-mobile">Settings</span></h1><p class="welcome-sub">Make your account and app work your way.</p></div></header>
      <div class="settings-tabs" role="tablist" aria-label="Settings categories">
        ${settingsTabs.map(([id, label]) => `<button class="settings-tab${activeSettingsTab === id ? " is-active" : ""}" id="settings-tab-${id}" type="button" role="tab" aria-selected="${activeSettingsTab === id}" aria-controls="settings-panel-${id}" data-settings-tab="${id}">${label}</button>`).join("")}
      </div>
      <div class="settings-mobile-tabs" role="tablist" aria-label="Settings categories">
        ${mobileSettingsTabs.map(([id, label]) => `<button class="settings-mobile-tab${activeMobileSettingsTab === id ? " is-active" : ""}" type="button" role="tab" data-settings-mobile-tab="${id}" aria-selected="${activeMobileSettingsTab === id}" aria-controls="settings-panel-${id === "preferences" ? "appearance" : id === "security" ? "privacy" : "profile"}">${label}</button>`).join("")}
      </div>
      <section class="settings-tab-panel settings-profile-tab" id="settings-panel-profile" role="tabpanel" aria-labelledby="settings-tab-profile" data-settings-panel="profile" tabindex="0" ${activeSettingsTab === "profile" ? "" : "hidden"}>
        <section class="panel settings-panel settings-profile-panel">
          <div class="panel-heading"><div><div class="section-kicker">YOUR ACCOUNT</div><h2>Profile information</h2></div></div>
          <div class="profile-summary"><span class="profile-initials profile-photo-preview">${photo}</span><div><strong>${escapeHTML(profile.username || profile.name)}</strong><small>${escapeHTML(profile.name)} · ${escapeHTML(profile.email || "No email added")}</small></div><button class="settings-edit-profile" type="button" data-settings-edit-profile aria-expanded="false">Edit Profile</button></div>
          <div class="settings-profile-mobile-details" aria-label="Profile details">
            <div><span>Full name</span><strong>${escapeHTML(profile.name || "Not set")}</strong></div>
            <div><span>Username</span><strong>${escapeHTML(username || "Not set")}</strong></div>
            <div><span>Email</span><strong>${escapeHTML(profile.email || "Not set")}</strong></div>
            <div><span>Phone</span><strong>${escapeHTML(profile.phone || "Add phone number")}</strong></div>
          </div>
          <form class="account-form settings-profile-form" data-account-form="profile">
            <div class="inventory-form-field profile-photo-field settings-profile-photo-field"><label for="profile-photo-input"><span>Profile photo <small>Optional · any photo, up to 12 MB</small></span></label><input id="profile-photo-input" name="photo" type="file" accept="image/*"><button class="inventory-submit profile-photo-choose" type="button" data-choose-profile-image>Choose photo</button></div>
            <label class="inventory-form-field"><span>Full name</span><input name="name" type="text" maxlength="80" value="${escapeHTML(profile.name)}" required></label>
            <label class="inventory-form-field"><span>Preferred name</span><input name="username" type="text" autocomplete="nickname" maxlength="40" value="${escapeHTML(username)}" required><small>Shown in greetings</small></label>
            <label class="inventory-form-field"><span>Email address</span><input name="email" type="email" maxlength="120" value="${escapeHTML(profile.email || "")}" required></label>
            <label class="inventory-form-field"><span>Phone number <small>Optional</small></span><input name="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="e.g. +254 712 345 678" value="${escapeHTML(profile.phone || "")}"></label>
            <label class="inventory-form-field"><span>Sex <small>Optional</small></span><select name="sex"><option value="">Prefer not to say</option><option value="female" ${profile.sex === "female" ? "selected" : ""}>Female</option><option value="male" ${profile.sex === "male" ? "selected" : ""}>Male</option><option value="intersex" ${profile.sex === "intersex" ? "selected" : ""}>Intersex</option><option value="other" ${profile.sex === "other" ? "selected" : ""}>Other</option></select></label>
            <label class="inventory-form-field profile-dob-field"><span>Date of birth <small>Optional</small></span><span class="profile-date-control"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg><input name="dateOfBirth" type="date" max="${maxDate}" value="${escapeHTML(profile.dateOfBirth || "")}" aria-describedby="profile-dob-help"></span><small id="profile-dob-help" class="profile-dob-help">Choose a date from the calendar. Future dates aren’t allowed.</small></label>
            <div class="account-form-actions settings-actions"><button class="inventory-submit" type="submit">Save profile</button></div>
          </form>
        </section>
      </section>
      <form class="settings-form" data-account-form="settings" data-mobile-section="${settingsMobileSection}" ${activeSettingsTab === "profile" ? "hidden" : ""}>
        <section class="settings-tab-panel" id="settings-panel-privacy" role="tabpanel" aria-labelledby="settings-tab-privacy" data-settings-panel="privacy" tabindex="0" ${activeSettingsTab === "privacy" ? "" : "hidden"}>
        <section class="panel settings-panel settings-privacy-panel" data-settings-section="security" id="autolock-settings" tabindex="-1"><div class="panel-heading"><div><h2>Keep it private</h2></div></div>
          <p class="settings-disclosure">Your PIN keeps nosy people out of the app on this device. It doesn’t encrypt your data.</p>
          <label class="settings-field" data-shield-field><span><strong>Hide my numbers</strong><small>Blurs amounts when someone’s peeking.</small></span><input name="privacyShield" type="checkbox" ${privacyEnabled ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Quick-hide key</strong></span><select name="privacyShortcut"><option value="Shift+S" ${settings.privacyShortcut === "Shift+S" ? "selected" : ""}>Shift + S</option><option value="Alt+Shift+S" ${settings.privacyShortcut === "Alt+Shift+S" ? "selected" : ""}>Alt + Shift + S</option><option value="Off" ${settings.privacyShortcut === "Off" ? "selected" : ""}>Off</option></select></label>
          <label class="settings-field" data-autolock-field><span><strong>Lock when I’m away</strong><small>Needs a 4-digit PIN.</small></span><select id="lock-timeout-minutes" name="lockTimeoutMinutes"><option value="0" ${settings.lockTimeoutMinutes === 0 ? "selected" : ""}>Never</option><option value="1" ${settings.lockTimeoutMinutes === 1 ? "selected" : ""}>After 1 minute</option><option value="5" ${settings.lockTimeoutMinutes === 5 ? "selected" : ""}>After 5 minutes</option><option value="15" ${settings.lockTimeoutMinutes === 15 ? "selected" : ""}>After 15 minutes</option></select></label>
          <div class="autolock-options settings-pin-card" data-autolock-options data-has-pin="${Boolean((settings.localPinHash || settings.accountPinEnabled))}" ${(settings.lockTimeoutMinutes || (settings.localPinHash || settings.accountPinEnabled)) ? "" : "hidden"}>
            <div class="settings-pin-head"><strong>Your PIN</strong><span class="settings-pin-state">${(settings.localPinHash || settings.accountPinEnabled) ? "All set" : "Not set yet"}</span></div>
            ${(settings.localPinHash || settings.accountPinEnabled) ? '<label class="settings-pin-row"><span>Current PIN</span><input class="pin-small" name="currentPin" type="password" inputmode="numeric" autocomplete="current-password" pattern="[0-9]{4}" maxlength="4" placeholder="••••" aria-label="Current four-digit PIN"></label>' : ""}
            <label class="settings-pin-row"><span>${(settings.localPinHash || settings.accountPinEnabled) ? "New PIN" : "Pick a PIN"}</span><input class="pin-small" name="newPin" type="password" inputmode="numeric" autocomplete="new-password" pattern="[0-9]{4}" maxlength="4" placeholder="••••" aria-label="New four-digit PIN"></label>
            <label class="settings-pin-row"><span>Say it again</span><input class="pin-small" name="confirmPin" type="password" inputmode="numeric" autocomplete="new-password" pattern="[0-9]{4}" maxlength="4" placeholder="••••" aria-label="Confirm four-digit PIN"></label>
            ${(settings.localPinHash || settings.accountPinEnabled) ? '<button class="settings-link-button pin-recovery-button" type="button" data-pin-recovery>Forgot your PIN?</button>' : ""}
            ${(settings.localPinHash || settings.accountPinEnabled) ? '<label class="settings-field settings-pin-remove"><span><strong>Remove my PIN</strong><small>We’ll ask for your account password first.</small></span><input name="clearPin" type="checkbox"></label>' : ""}
            <label class="settings-pin-row" data-pin-removal-password-field hidden><span>Account password</span><input name="pinRemovalPassword" type="password" autocomplete="current-password" placeholder="Your password"></label>
          </div>
          <div class="settings-passkeys" data-passkey-settings>
            <div class="settings-passkeys-heading"><strong>Fingerprint &amp; passkeys</strong><small>Sign in with a touch, no typing.</small></div>
            <div class="settings-inline-actions"><button class="secondary-button settings-small-button" type="button" data-settings-action="register-passkey">Add a passkey</button><button class="settings-link-button" type="button" data-settings-action="refresh-passkeys">Refresh</button></div>
            <p class="passkey-status" data-passkey-status role="status" aria-live="polite"></p>
            <ul class="passkey-list" data-passkey-list></ul>
          </div>
          <details class="settings-audit"><summary>Recent activity</summary><div class="settings-audit-body">${recentAudit.length ? `<ul>${recentAudit.map(item => `<li><span>${escapeHTML(item.action)}</span><time>${escapeHTML(new Date(item.timestamp).toLocaleString())}</time></li>`).join("")}</ul>` : `<p>Nothing yet. All quiet.</p>`}<div class="settings-audit-export"><select id="security-audit-period" data-security-audit-period aria-label="Download range"><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="1m">Last month</option><option value="6m">Last 6 months</option><option value="12m">Last 12 months</option></select><button type="button" class="secondary-button settings-small-button" data-security-audit-download>Download</button></div></div></details>
        </section>
        <section class="panel settings-panel" data-settings-section="reminders"><div class="panel-heading"><div><h2>Reminders</h2></div></div>
          <label class="settings-field"><span><strong>Quest cheers</strong><small>A shout-out when you hit a milestone.</small></span><input name="goalNotifications" type="checkbox" ${settings.goalNotifications ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Budget ideas</strong><small>Fresh split suggestions when your income changes.</small></span><input name="monthlyReminders" type="checkbox" ${settings.monthlyReminders ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Debt-free dance</strong><small>A heads-up when a liability is paid off.</small></span><input name="debtNotifications" type="checkbox" ${settings.debtNotifications ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Overspend alert</strong><small>A tap on the shoulder if spending outruns income.</small></span><input name="budgetNotifications" type="checkbox" ${settings.budgetNotifications ? "checked" : ""}></label>
          <section class="settings-push-registration" data-push-settings aria-labelledby="push-settings-title">
            <div><strong id="push-settings-title">Phone &amp; browser pings</strong><p class="settings-disclosure">Totally optional. We only ask your browser for permission when you tap Enable.</p></div>
            <div class="settings-inline-actions"><button class="secondary-button" type="button" data-push-register ${pushConfigured && pushRegistrationState !== "indeterminate" ? "" : "disabled"}>Enable on this device</button><button class="secondary-button" type="button" data-push-recover>Recover an old device</button><button class="secondary-button" type="button" data-push-pause>Pause this device</button><button class="secondary-button" type="button" data-push-test ${pushConfigured ? "" : "disabled"}>Send test to this browser</button></div>
            <p class="passkey-status" data-push-status role="status" aria-live="polite">${escapeHTML(pushStatus)}</p>
            <section class="settings-push-preferences" aria-labelledby="push-preferences-title">
              <div class="settings-push-preferences-heading"><h3 id="push-preferences-title">Pick your pings</h3><p>Choose what we’re allowed to send.</p></div>
              <div class="settings-push-preference-list" data-push-preferences aria-busy="true">
                <p class="settings-push-preference-status" data-push-preference-status role="status" aria-live="polite">Sign in to load push preferences.</p>
                <label class="settings-field settings-push-preference is-essential"><span><strong>Account and security</strong><small>Password, email and new-device changes. Always enabled.</small></span><input type="checkbox" checked disabled aria-label="Account and security notifications are always enabled"></label>
                <label class="settings-field settings-push-preference"><span><strong>Financial alerts</strong><small>A heads-up when your spending passes your planned income.</small></span><input type="checkbox" data-push-preference="financial_alerts" disabled aria-label="Financial alerts"></label>
                <label class="settings-field settings-push-preference"><span><strong>Reminders</strong><small>Income due today, plus quest and loan dates a week and a day ahead. Sent between 8am and 8pm. Separate from in-app reminders above.</small></span><input type="checkbox" data-push-preference="reminders" disabled aria-label="Push reminders"></label>
                <label class="settings-field settings-push-preference"><span><strong>Product updates</strong><small>Changes and new features in NetraOS.</small></span><input type="checkbox" data-push-preference="product_updates" disabled aria-label="Product updates"></label>
                <label class="settings-field settings-push-preference"><span><strong>Announcements and offers</strong><small>Optional NetraOS announcements and special offers.</small></span><input type="checkbox" data-push-preference="announcements_offers" disabled aria-label="Announcements and offers"></label>
              </div>
            </section>
            <div class="settings-push-devices" aria-label="Registered push devices"><h3>Registered devices</h3><div data-push-devices aria-live="polite"><p class="settings-push-device-empty">Sign in to view devices registered to this account.</p></div></div>
          </section>
        </section>
        <section class="panel settings-panel settings-danger-zone" data-settings-section="danger"><div class="panel-heading"><div><h2>Danger zone</h2></div></div>
          <p class="settings-disclosure">These can’t be undone, so we’ll ask you to confirm first.</p>
          <div class="settings-inline-actions"><button class="danger-button" type="button" data-settings-action="clear-data">Factory reset · Clear all NetraOS data</button><button class="danger-button" type="button" data-settings-action="delete-account">Delete account permanently</button></div>
        </section>
        </section>
        <section class="settings-tab-panel" id="settings-panel-appearance" role="tabpanel" aria-labelledby="settings-tab-appearance" data-settings-panel="appearance" tabindex="0" ${activeSettingsTab === "appearance" ? "" : "hidden"}>
        <section class="panel settings-panel settings-appearance-panel"><div class="panel-heading"><div><h2>Appearance</h2></div></div>
          <div class="settings-field settings-theme-field">
            <input type="hidden" name="themeMode" value="${settings.themeMode}">
            <div class="settings-theme-choice" role="radiogroup" aria-label="Theme">${[["system", "System"], ["light", "Light"], ["dark", "Dark"]].map(([value, label]) => `<button type="button" role="radio" data-theme-mode="${value}" class="theme-tile theme-tile-${value}${settings.themeMode === value ? " is-selected" : ""}" aria-checked="${settings.themeMode === value}" aria-pressed="${settings.themeMode === value}"><span class="theme-tile-art" aria-hidden="true"><i class="tt-notch"></i><i class="tt-bar"></i><i class="tt-line"></i><i class="tt-card"></i></span><span class="theme-tile-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6.5 12.5 3.6 3.6 7.4-8"/></svg></span><span class="theme-tile-name">${label}</span></button>`).join("")}</div>
          </div>
          <div class="settings-field settings-accent-field"><span class="settings-accent-heading"><strong>Theme accent</strong></span><div class="accent-picker" role="radiogroup" aria-label="Theme accent">${ACCENT_PRESETS.map(preset => `<button type="button" class="accent-choice${settings.accentProfile === preset.id ? " is-selected" : ""}" role="radio" aria-checked="${settings.accentProfile === preset.id}" tabindex="${settings.accentProfile === preset.id ? "0" : "-1"}" data-accent-choice="${preset.id}" style="--accent-swatch-primary:${preset.primary};--accent-swatch-color:${preset.accent};--accent-swatch-surface:${preset.surface}"><span class="accent-choice-swatch" aria-hidden="true"><i></i><i></i><i></i></span><span class="accent-choice-name">${preset.name}</span><svg class="accent-choice-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7 12 3.2 3.2L17.5 8"/></svg></button>`).join("")}</div><input type="hidden" name="accentProfile" value="${settings.accentProfile}"></div>
          <label class="settings-field"><span><strong>Always show cents</strong></span><input name="alwaysShowCents" type="checkbox" ${settings.alwaysShowCents ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Reduce motion</strong></span><input name="reduceMotion" type="checkbox" ${settings.reduceMotion ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Show XP points</strong></span><input name="showXpPoints" type="checkbox" ${settings.showXpPoints ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Quest completion sounds</strong></span><input name="questSounds" type="checkbox" ${settings.questSounds ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Quest completion animations</strong></span><input name="questAnimations" type="checkbox" ${settings.questAnimations ? "checked" : ""}></label>
        </section>
        </section>
        <section class="settings-tab-panel" id="settings-panel-currency" role="tabpanel" aria-labelledby="settings-tab-currency" data-settings-panel="currency" tabindex="0" ${activeSettingsTab === "currency" ? "" : "hidden"}>
        <section class="panel settings-panel settings-payday-panel" data-settings-section="payday" id="payday-settings" tabindex="-1"><div class="panel-heading"><div><h2>Payday</h2></div></div>
          <div class="settings-payday">
            <p class="settings-payday-lead">Pick the day the money lands. Your calendar and budget cycle follow it.</p>
            <div class="payday-stepper" role="group" aria-label="Payday, day of the month">
              <button type="button" data-payday-step="-1" aria-label="One day earlier">−</button>
              <label class="payday-value"><input name="paydayAnchorDay" type="number" min="1" max="31" step="1" inputmode="numeric" required value="${settings.paydayAnchorDay}" aria-label="Payday, day of the month (1 to 31)"><span>of every month</span></label>
              <button type="button" data-payday-step="1" aria-label="One day later">+</button>
            </div>
            <div class="payday-chips" role="group" aria-label="Quick picks">${[1, 5, 10, 15, 20, 25, 28, 30].map(day => `<button type="button" data-payday-pick="${day}" class="payday-chip${Number(settings.paydayAnchorDay) === day ? " is-selected" : ""}">${ordinalDay(day)}</button>`).join("")}</div>
            <p class="settings-payday-next" data-payday-preview>${(() => { try { return `Next payday: ${new Date(`${nextPaydayDate()}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}`; } catch { return ""; } })()}</p>
            <small class="settings-payday-hint">Short months use their last day.</small>
          </div>
        </section>
        <section class="panel settings-panel"><div class="panel-heading"><div><h2>Currency</h2></div></div>
          <label class="settings-field"><span><strong>Show money in</strong></span>${settingsDropdown("displayCurrency", currencyState.active, `${displayCurrencies[currencyState.active].symbol} · ${displayCurrencies[currencyState.active].name}`, "Choose display currency")}</label>
          <div class="settings-inline-actions"><button class="secondary-button" type="button" data-settings-action="manage-rates">Set exchange rates</button></div>
          <label class="settings-field"><span><strong>My year starts in</strong></span>${settingsDropdown("financialYearStartMonth", String(settings.financialYearStartMonth), fiscalMonths[settings.financialYearStartMonth - 1] || fiscalMonths[0], "Choose the month your year starts")}</label>
        </section>
        <section class="panel settings-panel" id="tax-settings"><div class="panel-heading"><div><h2>Take-home tax</h2></div></div>
          <p class="settings-disclosure">Just a rough guide. Check the latest Kenya rules before you rely on it.</p>
          <label class="settings-field"><span><strong>Income tax</strong><small>PAYE</small></span><input name="taxPaye" type="checkbox" ${settings.taxPaye ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Pension</strong><small>NSSF</small></span><input name="taxNssf" type="checkbox" ${settings.taxNssf ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Health cover</strong><small>SHIF</small></span><input name="taxShif" type="checkbox" ${settings.taxShif ? "checked" : ""}></label>
          <label class="settings-field"><span><strong>Housing levy</strong><small>1.5% of pay</small></span><input name="taxAhl" type="checkbox" ${settings.taxAhl ? "checked" : ""}></label>
          <div class="settings-relief-card">
            <div class="settings-pin-head"><strong>Tax breaks I get each month</strong></div>
            <label class="settings-pin-row"><span>Personal</span><span class="money-input"><em>KSh</em><input name="personalRelief" type="number" min="0" step="100" inputmode="numeric" placeholder="0" value="${settings.personalRelief || ""}"></span></label>
            <label class="settings-pin-row"><span>Insurance</span><span class="money-input"><em>KSh</em><input name="insuranceRelief" type="number" min="0" step="100" inputmode="numeric" placeholder="0" value="${settings.insuranceRelief || ""}"></span></label>
            <label class="settings-pin-row"><span>Other</span><span class="money-input"><em>KSh</em><input name="customRelief" type="number" min="0" step="100" inputmode="numeric" placeholder="0" value="${settings.customRelief || ""}"></span></label>
          </div>
        </section>
        </section>
        <section class="settings-tab-panel" id="settings-panel-backups" role="tabpanel" aria-labelledby="settings-tab-backups" data-settings-panel="backups" tabindex="0" ${activeSettingsTab === "backups" ? "" : "hidden"}>
          <section class="panel settings-panel"><div class="panel-heading"><div><div class="section-kicker">BACKUP &amp; DATA</div><h2>Backups and your data</h2></div></div>
          <p class="settings-disclosure">Download a copy of your information to keep, or restore it from a backup file.</p>
          <label class="settings-field"><span><strong>Monthly backup reminder</strong><small>Remind you to download a backup each month.</small></span><input name="monthlyBackupPrompt" type="checkbox" ${settings.monthlyBackupPrompt ? "checked" : ""}></label>
          <section class="settings-downloads" aria-labelledby="settings-downloads-heading">
            <div class="settings-downloads-heading"><h3 id="settings-downloads-heading">Downloads</h3><p>Choose a summary, data backup, or policy to save.</p></div>
            <div class="settings-download-group"><h4>Financial summary</h4><div class="settings-inline-actions"><button class="secondary-button" type="button" data-settings-action="download-summary-csv">Summary (CSV)</button><button class="secondary-button" type="button" data-settings-action="download-summary-excel">Summary (Excel)</button><button class="secondary-button" type="button" data-settings-action="download-summary-pdf">Financial report (PDF)</button></div></div>
            <div class="settings-download-group"><h4>Data backup</h4><div class="settings-inline-actions"><button class="secondary-button" type="button" data-settings-action="export-json">All data (JSON)</button><button class="secondary-button" type="button" data-settings-action="export-csv">All data (CSV)</button></div></div>
            <div class="settings-download-group"><h4>Policies</h4><div class="settings-inline-actions"><button class="secondary-button" type="button" data-settings-action="download-terms">Terms of Service (PDF)</button><button class="secondary-button" type="button" data-settings-action="download-privacy">Privacy Policy (PDF)</button><button class="secondary-button" type="button" data-settings-action="download-cookies">Cookie Policy (PDF)</button></div></div><div class="settings-download-group"><h4>Help</h4><div class="settings-inline-actions"><button class="secondary-button" type="button" data-settings-action="replay-tour">Replay app tour</button></div></div>
          </section>
          <div class="settings-inline-actions settings-cookie-actions"><button class="secondary-button" type="button" data-cookie-manage>Manage cookie preferences</button></div>
          <label class="settings-import-drop" data-settings-drop><strong>Restore a JSON backup</strong><span>Choose a file or drop it here. Existing matching NetraOS records will be replaced.</span><input name="backupFile" type="file" accept="application/json,.json" data-settings-import></label>
          <p class="legal-links"><a href="#terms" data-public-action="terms">Terms of Service</a><a href="#privacy" data-public-action="privacy">Privacy Policy</a><a href="#cookies" data-public-action="cookies">Cookie Policy</a></p>
        </section>
        </section>
        <div class="settings-actions"><button class="inventory-submit" type="submit">Save changes</button></div>
      </form>
    </section>
    ${renderAppFooter()}`;
}

async function refreshPasskeyList(section) {
  if (!section) return;
  const status = section.querySelector("[data-passkey-status]");
  const list = section.querySelector("[data-passkey-list]");
  if (!window.NetraSupabase?.enabled || !window.NetraSupabase.passkeySupported) {
    status.textContent = "Passkeys aren’t available here yet. You can still sign in with your email and password.";
    return;
  }
  status.textContent = "Loading passkeys…";
  try {
    const result = await window.NetraSupabase.listPasskeys();
    if (result.error) throw result.error;
    const passkeys = Array.isArray(result.data) ? result.data : [];
    status.textContent = passkeys.length ? `${passkeys.length} passkey${passkeys.length === 1 ? "" : "s"} registered to this account.` : "No passkeys registered yet.";
    list.innerHTML = passkeys.map(passkey => `<li><span><strong>${escapeHTML(passkey.friendly_name || "Passkey")}</strong><small>${escapeHTML(passkey.last_used_at ? `Last used ${new Date(passkey.last_used_at).toLocaleDateString()}` : `Added ${new Date(passkey.created_at).toLocaleDateString()}`)}</small></span><button type="button" class="secondary-button" data-delete-passkey="${escapeHTML(passkey.id)}">Remove</button></li>`).join("");
  } catch (error) {
    status.textContent = friendlyAuthMessage(error, "Couldn’t load your passkeys. Please try again later.");
    list.replaceChildren();
  }
}

async function handlePasskeySettingsAction(action, button) {
  const section = button.closest("[data-passkey-settings]");
  const status = section?.querySelector("[data-passkey-status]");
  if (!section || !status) return;
  if (!window.NetraSupabase?.enabled || !window.NetraSupabase.passkeySupported) {
    status.textContent = "Passkeys aren’t available here yet. You can still sign in with your email and password.";
    return;
  }
  button.disabled = true;
  try {
    if (action === "register-passkey") {
      const result = await window.NetraSupabase.registerPasskey();
      if (result.error) throw result.error;
      status.textContent = "Passkey added. You can use it the next time you sign in.";
      recordSecurityAudit("Added an account passkey");
    } else if (action === "delete-passkey") {
      const result = await window.NetraSupabase.deletePasskey(button.dataset.deletePasskey);
      if (result.error) throw result.error;
      status.textContent = "Passkey removed.";
      recordSecurityAudit("Removed an account passkey");
    }
    await refreshPasskeyList(section);
  } catch (error) {
    status.textContent = friendlyAuthMessage(error, "Couldn’t complete the passkey request.");
  } finally {
    button.disabled = false;
  }
}

function setupSettingsTabs(root = content) {
  const tabs = [...root.querySelectorAll("[data-settings-tab]")];
  if (!tabs.length) return;
  const mobileTabs = [...root.querySelectorAll("[data-settings-mobile-tab]")];
  const panels = [...root.querySelectorAll("[data-settings-panel]")];
  const settingsForm = root.querySelector("[data-account-form='settings']");
  const themeSelect = root.querySelector('[name="themeMode"]');
  const themeButtons = [...root.querySelectorAll("[data-theme-mode]")];
  const accentInput = root.querySelector('input[name="accentProfile"]');
  const accentButtons = [...root.querySelectorAll("[data-accent-choice]")];
  const profileTab = root.querySelector(".settings-profile-tab");
  refreshPasskeyList(root.querySelector("[data-passkey-settings]"));
  const editProfileButton = root.querySelector("[data-settings-edit-profile]");
  const mobileGroupForId = id => id === "profile" ? "profile" : id === "privacy" ? "security" : "preferences";
  const activate = (id, focusTab = false) => {
    if (!tabs.some(tab => tab.dataset.settingsTab === id)) id = "profile";
    activeSettingsTab = id;
    const mobileGroup = mobileGroupForId(id);
    tabs.forEach(tab => {
      const selected = tab.dataset.settingsTab === id;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    });
    const showAllPreferences = false;
    panels.forEach(panel => {
      const groupedPreferencePanel = showAllPreferences && ["appearance", "currency", "backups"].includes(panel.dataset.settingsPanel);
      panel.hidden = panel.dataset.settingsPanel !== id && !groupedPreferencePanel;
    });
    if (settingsForm) settingsForm.hidden = id === "profile";
    if (settingsForm) settingsForm.dataset.mobileSettingsGroup = mobileGroup;
    mobileTabs.forEach(tab => {
      const selected = tab.dataset.settingsMobileTab === mobileGroup;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    });
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activate(tab.dataset.settingsTab));
    tab.addEventListener("keydown", event => {
      let next = null;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next !== null) {
        event.preventDefault();
        activate(tabs[next].dataset.settingsTab, true);
      }
    });
  });
  mobileTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
      const id = tab.dataset.settingsMobileTab === "preferences" ? "appearance" : tab.dataset.settingsMobileTab === "security" ? "privacy" : "profile";
      if (id !== "profile" && profileTab?.classList.contains("is-editing")) {
        if (profilePreviewUrl) URL.revokeObjectURL(profilePreviewUrl);
        profilePreviewUrl = "";
        activeSettingsTab = id;
        showPage("Settings");
        return;
      }
      activate(id);
    });
    tab.addEventListener("keydown", event => {
      let next = null;
      if (event.key === "ArrowRight") next = (index + 1) % mobileTabs.length;
      if (event.key === "ArrowLeft") next = (index - 1 + mobileTabs.length) % mobileTabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = mobileTabs.length - 1;
      if (next !== null) {
        event.preventDefault();
        mobileTabs[next].click();
        mobileTabs[next].focus();
      }
    });
  });
  const settingsPage = root.querySelector(".settings-page");
  const mobileTitle = root.querySelector("[data-settings-mobile-title]");
  const backButton = root.querySelector("[data-settings-back]");
  const setMobileView = (view, title = "Settings") => {
    settingsMobileView = view;
    settingsMobileTitle = title;
    if (settingsPage) settingsPage.dataset.mobileView = view;
    if (mobileTitle) mobileTitle.textContent = title;
    if (backButton) backButton.setAttribute("aria-label", view === "detail" ? "Back to settings" : "Back to dashboard");
    window.scrollTo(0, 0);
  };
  root.querySelectorAll("[data-settings-go]").forEach(row => row.addEventListener("click", () => {
    settingsMobileSection = row.dataset.settingsSection || "";
    if (settingsForm) settingsForm.dataset.mobileSection = settingsMobileSection;
    activate(row.dataset.settingsGo);
    setMobileView("detail", row.dataset.menuTitle || "Settings");
    if (!settingsDetailEntry) {
      settingsDetailEntry = true;
      window.history.pushState({ netraosDetail: true }, "", "#settings");
    }
  }));
  // Returns false when unsaved profile edits keep the section open.
  settingsReturnToMenu = () => {
    if (profileTab?.classList.contains("is-editing")) {
      const leave = () => {
        if (profilePreviewUrl) URL.revokeObjectURL(profilePreviewUrl);
        profilePreviewUrl = "";
        settingsMobileView = "menu";
        showPage("Settings");
      };
      if (holdForUnsavedSettings(leave)) return false;
      leave();
      return true;
    }
    setMobileView("menu");
    return true;
  };
  backButton?.addEventListener("click", () => {
    if (settingsMobileView !== "detail") { showPage("Dashboard"); return; }
    if (settingsDetailEntry) window.history.back();
    else settingsReturnToMenu();
  });
  editProfileButton?.addEventListener("click", () => {
    if (!profileTab) return;
    const editing = !profileTab.classList.contains("is-editing");
    if (!editing) {
      if (profilePreviewUrl) URL.revokeObjectURL(profilePreviewUrl);
      profilePreviewUrl = "";
      activeSettingsTab = "profile";
      showPage("Settings");
      return;
    }
    profileTab.classList.toggle("is-editing", editing);
    editProfileButton.textContent = editing ? "Cancel" : "Edit Profile";
    editProfileButton.setAttribute("aria-expanded", String(editing));
    const profileForm = root.querySelector(".settings-profile-form");
    if (editing) profileForm?.querySelector('[name="name"]')?.focus();
    else profileForm?.reset();
  });
  const syncThemeButtons = value => themeButtons.forEach(button => {
    const selected = button.dataset.themeMode === value;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.setAttribute("aria-checked", String(selected));
  });
  themeButtons.forEach(button => button.addEventListener("click", () => {
    const mode = button.dataset.themeMode;
    if (!["light", "dark", "system"].includes(mode)) return;
    if (themeSelect) themeSelect.value = mode;
    syncThemeButtons(mode);
    saveSettingsPatch({ themeMode: mode, darkMode: mode === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : mode === "dark" });
  }));
  const syncAccentButtons = value => accentButtons.forEach(button => {
    const selected = button.dataset.accentChoice === value;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-checked", String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  accentButtons.forEach((button, index) => {
    button.addEventListener("click", () => {
      if (!accentInput || !ACCENT_IDS.includes(button.dataset.accentChoice)) return;
      accentInput.value = button.dataset.accentChoice;
      syncAccentButtons(accentInput.value);
      saveSettingsPatch({ accentProfile: accentInput.value });
    });
    button.addEventListener("keydown", event => {
      const nextIndex = event.key === "ArrowRight" || event.key === "ArrowDown" ? (index + 1) % accentButtons.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp" ? (index - 1 + accentButtons.length) % accentButtons.length
          : null;
      if (nextIndex === null) return;
      event.preventDefault();
      accentButtons[nextIndex].click();
      accentButtons[nextIndex].focus();
    });
  });
  if (settingsTabsMediaQuery && settingsTabsMediaHandler) settingsTabsMediaQuery.removeEventListener("change", settingsTabsMediaHandler);
  settingsTabsMediaQuery = window.matchMedia("(max-width: 600px)");
  settingsTabsMediaHandler = () => activate(activeSettingsTab);
  settingsTabsMediaQuery.addEventListener("change", settingsTabsMediaHandler);
  activate(activeSettingsTab);
  root.querySelectorAll("[data-account-form]").forEach(form => {
    formBaselines.set(form, formValues(form));
    if (form !== settingsForm) return;
    // While something is unsaved, Save stays in reach instead of at the bottom of the page.
    const mark = () => form.classList.toggle("has-changes", isFormChanged(form));
    form.addEventListener("input", mark);
    form.addEventListener("change", mark);
    form.addEventListener("click", () => window.setTimeout(mark, 0));
  });
}

// Start the local session, apply the profile and preferences, and open the dashboard.
function enterApp(profile, { restoredSession = false, page = "Dashboard", skipTour = false } = {}) {
  localAppSessionActive = true;
  content.querySelectorAll("[data-account-form]").forEach(form => formBaselines.delete(form));
  const lastActivityAt = getSessionLastActivityAt();
  if (restoredSession && lastActivityAt && Date.now() - lastActivityAt >= sessionInactivityLimitMs) {
    endSessionForInactivity();
    return;
  }
  scheduleSessionLogout({ markActivity: !restoredSession || !lastActivityAt });
  setProfileName(profile.username || profile.name);
  applyProfileAvatar();
  applyStoredSettings();
  setPrivacyMode(getSavedPrivacyMode());
  document.body.classList.remove("auth-view", "public-view", "phone-entry-view");
  publicShell.hidden = true;
  appShell.hidden = false;
  showPage(page);
  updateAssetBalancesDaily();
  if (!assetGrowthTimer) assetGrowthTimer = window.setInterval(updateAssetBalancesDaily, 60 * 60 * 1000);
  notifyBudgetRuleSuggestion();
  if (!restoredSession) recordSecurityAudit("Local profile signed in");
  scheduleAutoLock();
  maybePromptForBackup();
  if (appTourPending) autoLockNudgePendingAfterTour = true;
  else scheduleAutoLockNudge({ force: true });
  scheduleShortcutPrompt();
  if (skipTour) {
    markAppTourSeen(profile);
  } else maybeStartAppTour(profile, restoredSession);
  showCookieBanner();
  if (restoredSession || getPinFailureCount() > 0) {
    if (appTourPending) workspacePinPendingAfterTour = true;
    else lockWorkspace({ onLaunch: true });
  }
}

// One thing at a time: the tour, then the cookie choice, then at most one suggestion per visit.
var startupNudgeShown = false;
function startupIsBusy() {
  return Boolean(appTourPending || appTourState || document.querySelector("dialog[open], [data-cookie-banner]"));
}

function scheduleShortcutPrompt() {
  window.clearTimeout(shortcutPromptTimer);
  if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) return;
  try { if (sessionStorage.getItem(shortcutPromptSessionKey)) return; } catch { /* Prompt remains available if session storage is disabled. */ }
  shortcutPromptTimer = window.setTimeout(showShortcutPrompt, 5000);
}

function showShortcutPrompt() {
  if (appShell.hidden || window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) return;
  if (startupNudgeShown) return;
  if (startupIsBusy()) {
    shortcutPromptTimer = window.setTimeout(showShortcutPrompt, 5000);
    return;
  }
  startupNudgeShown = true;
  try { sessionStorage.setItem(shortcutPromptSessionKey, "1"); } catch { /* Optional. */ }

  const canInstall = Boolean(deferredInstallPrompt);
  const isPhone = window.matchMedia("(max-width: 880px)").matches;
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog shortcut-install-dialog";
  dialog.setAttribute("aria-labelledby", "shortcut-install-title");
  dialog.innerHTML = `
    <div class="inventory-form">
      <header class="inventory-dialog-heading">
        <div>
          <span class="section-kicker">KEEP NETRAOS CLOSE</span>
          <h2 id="shortcut-install-title">${canInstall ? "Add NetraOS to your device" : "Create a NetraOS shortcut"}</h2>
        </div>
        <button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button>
      </header>
      <p class="shortcut-install-copy">${canInstall
        ? "Install NetraOS for quick access from your home screen or apps list."
        : isPhone
          ? "For quicker access, open your browser menu and choose “Add to Home Screen” or “Install app”."
          : "For quicker access, open your browser menu and choose “Install NetraOS” or “Create shortcut”."}</p>
      <footer class="inventory-dialog-actions">
        <button class="inventory-cancel" type="button">Maybe later</button>
        ${canInstall ? '<button class="inventory-submit" type="button" data-shortcut-install>Install app</button>' : ""}
      </footer>
    </div>`;
  document.body.append(dialog);
  const close = () => dialog.close();
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", close);
  dialog.querySelector(".inventory-cancel").addEventListener("click", close);
  dialog.addEventListener("click", event => { if (event.target === dialog) close(); });
  dialog.addEventListener("close", () => {
    dialog.remove();
    showCookieBanner();
  }, { once: true });
  dialog.querySelector("[data-shortcut-install]")?.addEventListener("click", async event => {
    const installEvent = deferredInstallPrompt;
    if (!installEvent) { close(); return; }
    event.currentTarget.disabled = true;
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
      deferredInstallPrompt = null;
    } catch { /* Browser install UI can be unavailable if its event expired. */ }
    close();
  });
  dialog.showModal();
}

// Local data accessors keep each financial module's stored data in a consistent shape.
function getInventoryEntries() {
  try {
    const entries = JSON.parse(appStorage.getItem(inventoryStorageKey) || "[]");
    return Array.isArray(entries) ? entries.filter(item =>
      item && typeof item === "object" &&
      ["asset", "liability"].includes(item.type) &&
      typeof item.name === "string" && item.name.trim() !== "" &&
      typeof item.category === "string" &&
      item.amount !== null && item.amount !== "" &&
      Number.isFinite(Number(item.amount)) && Number(item.amount) >= 0
    ) : [];
  } catch {
    return [];
  }
}

function saveInventoryEntries(entries) {
  appStorage.setItem(inventoryStorageKey, JSON.stringify(entries));
  recordDashboardNetWorth(getInventoryTotals().netWorth);
}

function recordDashboardNetWorth(value) {
  try {
    const stored = JSON.parse(appStorage.getItem(dashboardNetWorthHistoryStorageKey) || "[]");
    const history = Array.isArray(stored) ? stored.filter(item => Number.isFinite(Number(item.value))) : [];
    history.push({ at: Date.now(), value: Number(value) || 0 });
    appStorage.setItem(dashboardNetWorthHistoryStorageKey, JSON.stringify(history.slice(-36)));
  } catch { /* Keep balance updates usable when browser storage is unavailable. */ }
}

function getDashboardNetWorthHistory(currentNetWorth) {
  let history = [];
  try {
    const stored = JSON.parse(appStorage.getItem(dashboardNetWorthHistoryStorageKey) || "[]");
    if (Array.isArray(stored)) history = stored.filter(item => Number.isFinite(Number(item.value))).slice(-36);
  } catch { /* Fall back to the current balance below. */ }
  if (!history.length) {
    history = [{ at: Date.now(), value: Number(currentNetWorth) || 0 }];
    try { appStorage.setItem(dashboardNetWorthHistoryStorageKey, JSON.stringify(history)); } catch { /* Optional chart history. */ }
  } else {
    history[history.length - 1] = { ...history.at(-1), value: Number(currentNetWorth) || 0 };
  }
  return history;
}

function getPowerUpData() {
  try {
    const data = JSON.parse(appStorage.getItem(powerUpStorageKey) || "{}");
    return {
      incomes: Array.isArray(data.incomes) ? data.incomes : [],
      budgets: Array.isArray(data.budgets) ? data.budgets.map(item => item.category === "Savings & investing" ? { ...item, category: "Savings" } : item) : [],
      spending: Array.isArray(data.spending) ? data.spending : []
    };
  } catch {
    return { incomes: [], budgets: [], spending: [] };
  }
}

function incomeFrequency(item) {
  if (item.recurring === false) return "once";
  return ["monthly", "quarterly", "semiannual", "yearly", "custom"].includes(item.frequency) ? item.frequency : "monthly";
}

// How many months pass between payments for each cadence.
function incomeIntervalMonths(item) {
  const frequency = incomeFrequency(item);
  if (frequency === "custom") return Math.min(60, Math.max(1, Math.round(Number(item.intervalMonths) || 1)));
  return { monthly: 1, quarterly: 3, semiannual: 6, yearly: 12 }[frequency] || 1;
}

function incomeCadenceLabel(item) {
  const frequency = incomeFrequency(item);
  if (frequency === "custom") {
    const months = incomeIntervalMonths(item);
    return months === 1 ? "Monthly" : `Every ${months} months`;
  }
  return { monthly: "Monthly", quarterly: "Quarterly", semiannual: "Semi-annually", yearly: "Annually" }[frequency] || "Monthly";
}

function incomeCadenceUnit(item) {
  const frequency = incomeFrequency(item);
  if (frequency === "custom") {
    const months = incomeIntervalMonths(item);
    return months === 1 ? "month" : `${months} months`;
  }
  return { monthly: "month", quarterly: "quarter", semiannual: "6 months", yearly: "year" }[frequency] || "month";
}

function incomeAnchorDate(item) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(item.expectedDate || "")) return item.expectedDate;
  if (/^\d{4}-\d{2}$/.test(item.startMonth || item.month || "")) return `${item.startMonth || item.month}-01`;
  return `${getReportMonth()}-01`;
}

function incomeExpectedInMonth(item, month) {
  if (item.status === "received") return false;
  const frequency = incomeFrequency(item);
  const anchor = incomeAnchorDate(item);
  if (frequency === "once") return anchor.slice(0, 7) === month && !(Array.isArray(item.receivedMonths) && item.receivedMonths.includes(month));
  const anchorDate = new Date(`${anchor}T12:00:00`);
  const [year, monthNumber] = month.split("-").map(Number);
  const target = new Date(year, monthNumber - 1, 1, 12);
  const monthDelta = (target.getFullYear() - anchorDate.getFullYear()) * 12 + target.getMonth() - anchorDate.getMonth();
  if (monthDelta < 0) return false;
  const cadence = incomeIntervalMonths(item);
  return monthDelta % cadence === 0 && !(Array.isArray(item.receivedMonths) && item.receivedMonths.includes(month));
}

function incomeForecastForMonth(entries, month) {
  return entries.filter(item => incomeExpectedInMonth(item, month))
    .reduce((total, item) => total + Number(item.amount || 0), 0);
}

function actualIncomeForMonth(entries, month) {
  return entries.filter(item => item.status === "received" && (item.date || item.expectedDate || "").slice(0, 7) === month)
    .reduce((total, item) => total + Number(item.amount || 0), 0);
}

function incomeOutlookForMonth(entries, month) {
  return actualIncomeForMonth(entries, month) + incomeForecastForMonth(entries, month);
}

function actualSpendingForMonth(entries, month) {
  return entries.reduce((total, item) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(item.date || "") ? item.date
      : /^\d{4}-\d{2}$/.test(item.month || "") ? `${item.month}-01` : "";
    if (!date) return total;
    const startMonth = date.slice(0, 7);
    const recurring = item.recurring === true;
    if (recurring ? month < startMonth : month !== startMonth) return total;

    // Recurring spending is carried into each later month, matching the monthly
    // occurrences used by the Power-Up reporting totals.
    if (recurring) {
      const [year, monthNumber] = month.split("-").map(Number);
      const day = Math.min(Number(date.slice(8, 10)) || 1, new Date(year, monthNumber, 0).getDate());
      if (month === startMonth && `${month}-${String(day).padStart(2, "0")}` < date) return total;
    }
    return total + Number(item.amount || 0);
  }, 0);
}

function forecastPaymentDate(item, month) {
  if (item.category === "Salary" && incomeFrequency(item) !== "once") {
    const [year, monthNumber] = month.split("-").map(Number);
    return localDateValue(paydayDate(year, monthNumber - 1, getStoredSettings().paydayAnchorDay));
  }
  const anchor = incomeAnchorDate(item);
  const anchorDay = Number(anchor.slice(8, 10)) || 1;
  const [year, monthNumber] = month.split("-").map(Number);
  const day = Math.min(anchorDay, new Date(year, monthNumber, 0).getDate());
  return `${month}-${String(day).padStart(2, "0")}`;
}

function renderIncomeForecast(incomes) {
  const now = new Date();
  const monthDate = new Date(now.getFullYear(), now.getMonth() + incomeCalendarOffset, 1, 12);
  const key = monthKey(monthDate);
  const payments = incomes.filter(item => incomeExpectedInMonth(item, key)).map(item => ({ ...item, paymentDate: forecastPaymentDate(item, key) }))
    .sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));
  const title = monthDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const weekdayOffset = monthDate.getDay();
  const dayCount = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
  const calendarDays = `${Array.from({ length: weekdayOffset }, () => `<span class="forecast-calendar-day is-blank"></span>`).join("")}${Array.from({ length: dayCount }, (_, index) => {
    const day = index + 1;
    const date = `${key}-${String(day).padStart(2, "0")}`;
    const dayPayments = payments.filter(item => item.paymentDate === date);
    const names = dayPayments.map(item => `${item.name} ${formatKsh(item.amount)}`).join(", ");
    const dayTotal = dayPayments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const accessibleDate = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    const accessibleLabel = dayPayments.length
      ? `${accessibleDate}: ${dayPayments.length} expected payment${dayPayments.length === 1 ? "" : "s"}, ${formatKsh(dayTotal)}`
      : `${accessibleDate}: no expected income scheduled`;
    // The payday always follows the day saved in Settings, in every month shown.
    const isPayday = paydayDate(monthDate.getFullYear(), monthDate.getMonth(), Number(getStoredSettings().paydayAnchorDay) || 1).getDate() === day;
    const dayReceived = incomes.filter(item => item.status === "received" && String(item.date || "").slice(0, 10) === date);
    return `<button type="button" class="forecast-calendar-day${date === localDateValue() ? " is-today" : ""}${dayPayments.length ? " has-income" : ""}${isPayday ? " is-payday" : ""}${dayReceived.length ? " is-received" : ""}" data-forecast-date="${date}" aria-pressed="false" aria-label="${escapeHTML(isPayday ? `${accessibleLabel}; payday` : accessibleLabel)}"${dayReceived.length ? ` title="${escapeHTML(`Income received on ${longOrdinalDate(date)}`)}"` : dayPayments.length ? ` title="${escapeHTML(names)}"` : ""}>${day}${dayPayments.length ? `<i aria-hidden="true"></i>` : ""}</button>`;
  }).join("")}`;
  const rows = payments.length ? payments.map(item => `<li><span><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.category || "Income")} · ${new Date(`${item.paymentDate}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</small></span><b>${formatKsh(item.amount)}</b></li>`).join("") : `<li class="forecast-month-empty">No expected payments</li>`;
  const paydayLabel = ordinalDay(getStoredSettings().paydayAnchorDay);
  const calendar = `<article class="forecast-month-card"><div class="forecast-month-heading"><div class="forecast-calendar-nav"><button type="button" data-forecast-month-nav="previous" aria-label="Previous month" ${incomeCalendarOffset <= -2 ? "disabled" : ""}>‹</button><h3>${escapeHTML(title)}</h3><button type="button" data-forecast-month-nav="next" aria-label="Next month" ${incomeCalendarOffset >= 11 ? "disabled" : ""}>›</button></div><small class="forecast-payday-note" title="Salary forecasts use this date">Payday · ${paydayLabel}</small></div><div class="forecast-calendar"><div class="forecast-calendar-weekdays" aria-hidden="true"><span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span></div><div class="forecast-calendar-days">${calendarDays}</div></div><section class="forecast-selected-day" data-forecast-selected-day aria-live="polite" hidden><strong>Choose a date</strong><span>Tap a calendar date to see its planned income.</span></section><ul>${rows}</ul></article>`;
  const received = incomes.filter(item => item.status === "received");
  const receivedThisMonth = received.filter(item => String(item.date || "").slice(0, 7) === key).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  // Once the month's income has arrived there is nothing left to record, so the button gives way to a note.
  const allReceived = !payments.length && receivedThisMonth.length > 0;
  const receivedNote = allReceived
    ? `<span class="forecast-received-note" tabindex="0" title="${escapeHTML(`On ${longOrdinalDate(String(receivedThisMonth[0].date).slice(0, 10))} the income was received.`)}">✓ Income received</span>`
    : `<button type="button" class="forecast-received-action" data-power-action="received-income">Record received</button>`;
  return `<section class="cashflow-forecast" aria-label="12-month income calendar">
    <header class="cashflow-forecast-heading"><h2 class="forecast-title">Income calendar</h2><div class="cashflow-forecast-actions"><button type="button" class="inventory-action" data-power-action="income">＋ Plan income</button></div></header>
    <div class="forecast-month-grid forecast-calendar-view">${calendar}</div>
    <div class="forecast-foot">${received.length ? `<p class="forecast-footnote">Planned amounts are estimates. Mark them received when the money arrives.</p>` : `<p class="forecast-footnote">These amounts are estimates. Mark income as received when the money arrives.</p>`}${receivedNote}</div>
  </section>`;
}

function savePowerUpData(data) {
  appStorage.setItem(powerUpStorageKey, JSON.stringify(data));
}

function adjustAccountBalanceForRecordChange(previous, next, kind) {
  const isPosted = record => kind === "income" ? record?.status === "received" : Boolean(record);
  const sign = kind === "income" ? 1 : -1;
  const deltas = new Map();
  const requiredAccounts = new Set();
  const isRealAccount = id => Boolean(id) && String(id) !== "income";
  if (isPosted(previous) && isRealAccount(previous.accountId)) deltas.set(String(previous.accountId), (deltas.get(String(previous.accountId)) || 0) - sign * Number(previous.amount || 0));
  if (isPosted(next) && isRealAccount(next.accountId)) {
    const accountId = String(next.accountId);
    deltas.set(accountId, (deltas.get(accountId) || 0) + sign * Number(next.amount || 0));
    requiredAccounts.add(accountId);
  }
  if (!deltas.size) return { changed: false };

  const entries = getInventoryEntries();
  for (const [accountId, delta] of deltas) {
    const account = entries.find(item => item.id === accountId && item.type === "asset");
    if (!account) {
      if (requiredAccounts.has(accountId)) return { error: "The selected account no longer exists. Choose another account or update the record." };
      continue;
    }
    const updatedBalance = Math.round((Number(account.amount || 0) + delta) * 100) / 100;
    if (updatedBalance < 0) return { error: `This expense is more than the recorded balance in ${account.name}. Update the balance or choose another account.` };
    account.amount = updatedBalance;
  }

  try {
    saveInventoryEntries(entries);
    return { changed: true };
  } catch {
    return { error: "Couldn’t update the account balance. Please try again." };
  }
}

function getPowerUpTotals() {
  return getPowerUpReportTotals();
}

// The gross figure the calculator starts from: the salary logged for payday.
function getPaydaySalaryGross() {
  const salaries = getPowerUpData().incomes.filter(item => item.category === "Salary" && item.status !== "received");
  const recurring = salaries.filter(item => incomeFrequency(item) !== "once");
  return (recurring.length ? recurring : salaries).reduce((sum, item) => sum + Number(item.grossAmount ?? item.amount ?? 0), 0);
}

function getLoggedGrossIncome() {
  const salary = getPaydaySalaryGross();
  if (salary > 0) return salary;
  const grossIncomeEntries = getPowerUpData().incomes.map(item => ({
    ...item,
    amount: Number(item.grossAmount ?? item.amount ?? 0)
  }));
  return incomeForecastForMonth(grossIncomeEntries, getReportMonth());
}

// Quest helpers load goals, calculate completion, and keep dashboard progress current.
function getQuests() {
  try {
    const saved = appStorage.getItem(questStorageKey);
    if (saved !== null) {
      const quests = JSON.parse(saved);
      return Array.isArray(quests) ? quests : [];
    }
  } catch {
    return [];
  }

  const starterQuest = [{ id: "emergency-fund", name: "Emergency fund", current: 0, target: 0 }];
  try {
    appStorage.setItem(questStorageKey, JSON.stringify(starterQuest));
  } catch {
    // Keep the starter quest visible for this session if storage is unavailable.
  }
  return starterQuest;
}

function saveQuests(quests) {
  let previousQuests = [];
  let earnedIds = [];
  try {
    previousQuests = JSON.parse(appStorage.getItem(questStorageKey) || "[]");
    if (!Array.isArray(previousQuests)) previousQuests = [];
  } catch { /* Treat an unreadable prior list as a new quest list. */ }
  appStorage.setItem(questStorageKey, JSON.stringify(quests));
  try {
    const saved = JSON.parse(appStorage.getItem(achievementStorageKey) || "[]");
    if (Array.isArray(saved)) earnedIds = saved.filter(id => typeof id === "string");
  } catch { /* Achievements can be rebuilt from quest progress. */ }
  const earned = new Set(earnedIds);
  const previousById = new Map(previousQuests.map(item => [String(item.id), item]));
  const unlocked = [];
  const milestoneLabels = { 25: "Quarterway there", 50: "Halfway there", 75: "Three-quarters there" };
  for (const quest of quests) {
    if (!(Number(quest.target) > 0)) continue;
    const before = questProgress(previousById.get(String(quest.id)) || { target: quest.target, current: 0 });
    const after = questProgress(quest);
    for (const threshold of [25, 50, 75]) {
      const id = `quest-${quest.id}-${threshold}`;
      if (before < threshold && after >= threshold && !earned.has(id)) {
        earned.add(id);
        unlocked.push({ id, quest, threshold, label: milestoneLabels[threshold] });
      }
    }
  }
  if (unlocked.length) {
    try { appStorage.setItem(achievementStorageKey, JSON.stringify([...earned])); } catch { /* The achievement still appears from its current quest progress. */ }
    unlocked.forEach(item => createInAppNotification({
      title: "Quest achievement unlocked",
      body: `${item.quest.name} reached ${item.threshold}% — ${item.label}.`,
      page: "Achievements",
      actionLabel: "View achievements",
      actionTarget: "Achievements",
      dedupeKey: `quest-achievement:${item.id}`,
      preference: "goalNotifications"
    }));
  }
  return unlocked;
}

function syncLinkedInventoryQuests(entries = getInventoryEntries()) {
  const linkedEntries = entries.filter(entry => entry.questId);
  if (!linkedEntries.length) return false;
  const quests = getQuests();
  let changed = false;
  let inventoryChanged = false;
  for (const entry of linkedEntries) {
    const quest = quests.find(item => item.id === entry.questId);
    if (!quest) continue;
    if (entry.type === "liability" && quest.category === "Debt Eradication" && !Number.isFinite(Number(entry.questStartAmount))) {
      entry.questStartAmount = Number(entry.amount || 0);
      inventoryChanged = true;
    }
    if (entry.type === "liability" && quest.category === "Debt Eradication") {
      const payoffTarget = Number(entry.questStartAmount ?? entry.amount ?? 0);
      if (Number(quest.target || 0) !== payoffTarget) {
        quest.target = payoffTarget;
        changed = true;
      }
    }
    const current = linkedInventoryQuestCurrent(entry, quest);
    if (Number(quest.current || 0) !== current) {
      quest.current = current;
      changed = true;
    }
  }
  if (inventoryChanged) saveInventoryEntries(entries);
  if (changed) {
    const unlocked = saveQuests(quests);
    if (unlocked?.length && !appShell.hidden) {
      const last = unlocked[unlocked.length - 1];
      showToast(unlocked.length === 1
        ? `${last.label} achievement unlocked for ${last.quest.name}.`
        : `${unlocked.length} progress achievements unlocked for ${last.quest.name}.`);
    }
  }
  return changed;
}

function linkedInventoryItemForQuest(questId) {
  return getInventoryEntries().find(entry => entry.questId === questId) || null;
}

function linkedInventoryQuestCurrent(entry, quest) {
  const balance = Number(entry.amount || 0);
  if (entry.type === "liability" && quest.category === "Debt Eradication") {
    const startingBalance = Number(entry.questStartAmount ?? balance);
    return Math.max(0, startingBalance - balance);
  }
  return balance;
}

function questProgress(quest) {
  const target = Number(quest.target || 0);
  return target > 0 ? Math.min(100, Math.round((Number(quest.current || 0) / target) * 100)) : 0;
}

function questMilestoneHint(progress, target, current) {
  if (!(Number(target) > 0)) return "Set a target to unlock quarterway, halfway, and three-quarters achievements.";
  const pct = Math.max(0, Math.min(100, Number(progress) || 0));
  if (pct >= 100) return "All three progress achievements are unlocked. This quest is complete.";
  const next = [
    { threshold: 25, label: "Quarterway there" },
    { threshold: 50, label: "Halfway there" },
    { threshold: 75, label: "Three-quarters there" }
  ].find(item => pct < item.threshold);
  if (!next) return "All three progress achievements are unlocked. Keep going toward 100% completion.";
  const needed = Math.max(0, Number(target || 0) * next.threshold / 100 - Number(current || 0));
  return `Next achievement: ${next.label} at ${next.threshold}% — ${formatKsh(Math.ceil(needed))} more progress needed.`;
}

function activeQuests(quests = getQuests()) {
  return quests.filter(quest => questProgress(quest) < 100);
}

function questsForFilter(quests, filter = activeQuestFilter) {
  if (filter === "completed") return quests.filter(quest => questProgress(quest) === 100);
  if (filter === "all") return quests;
  return activeQuests(quests);
}


// Milestones Engine: categories, priority tiers, required pace, XP and portfolio summary.
const questCategories = [
  "Emergency Buffer", "Debt Eradication", "Asset Accumulation", "Lifestyle & Major Purchase",
  "Education & Career", "Home & Property", "Health & Family", "Travel & Experiences",
  "Business & Entrepreneurship", "Vehicle & Transport", "Retirement & Financial Independence", "Giving & Community"
];
const questCategoryIcons = {
  "Emergency Buffer": '<svg viewBox="0 0 24 24"><path d="m12 3 7 3v5c0 4.5-2.8 7.7-7 10-4.2-2.3-7-5.5-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  "Debt Eradication": '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="15" rx="2"/><path d="M3 10h18M15 15h4M7 6V4h10v2"/></svg>',
  "Asset Accumulation": '<svg viewBox="0 0 24 24"><path d="M3 18 9 12l4 3 8-9M15 6h6v6"/><path d="M4 21h16"/></svg>',
  "Lifestyle & Major Purchase": '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>',
  "Education & Career": '<svg viewBox="0 0 24 24"><path d="m2 9 10-5 10 5-10 5L2 9Z"/><path d="M6 11v5c3.5 2.7 8.5 2.7 12 0v-5M22 9v6"/></svg>',
  "Home & Property": '<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z"/></svg>',
  "Health & Family": '<svg viewBox="0 0 24 24"><path d="M20.8 8.7c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.8 2.3Z"/><path d="M9 11h6m-3-3v6"/></svg>',
  "Travel & Experiences": '<svg viewBox="0 0 24 24"><path d="m2 12 20-9-7 18-3-7-10-2Z"/><path d="m12 14 5-5"/></svg>',
  "Business & Entrepreneurship": '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18m-11 0v2h4v-2"/></svg>',
  "Vehicle & Transport": '<svg viewBox="0 0 24 24"><path d="m5 16-1-7 2-4h12l2 4-1 7M5 16h14M7 16v3m10-3v3M4 9h16"/><path d="M7 13h.01M17 13h.01"/></svg>',
  "Retirement & Financial Independence": '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.4 6.4M4 12h2m12 0h2"/></svg>',
  "Giving & Community": '<svg viewBox="0 0 24 24"><path d="M20.8 8.7c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.8 2.3Z"/></svg>'
};

function questCategoryIcon(category) {
  return questCategoryIcons[category] || '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>';
}

const questTiers = [
  { tier: 1, label: "Tier 1 · Critical Safeguard" },
  { tier: 2, label: "Tier 2 · Structured Milestone" },
  { tier: 3, label: "Tier 3 · Growth & Lifestyle" }
];
const questPriorityByCategory = {
  "Emergency Buffer": 1,
  "Debt Eradication": 1,
  "Health & Family": 1,
  "Education & Career": 2,
  "Home & Property": 2,
  "Vehicle & Transport": 2,
  "Retirement & Financial Independence": 2,
  "Asset Accumulation": 3,
  "Lifestyle & Major Purchase": 3,
  "Travel & Experiences": 3,
  "Business & Entrepreneurship": 3,
  "Giving & Community": 3
};
const questCategoryAccents = {
  "Emergency Buffer": "#168660",
  "Debt Eradication": "#c65f4b",
  "Asset Accumulation": "#2b8a78",
  "Lifestyle & Major Purchase": "#8a65b6",
  "Education & Career": "#337cac",
  "Home & Property": "#5b8b51",
  "Health & Family": "#c05b74",
  "Travel & Experiences": "#287fa3",
  "Business & Entrepreneurship": "#4357a6",
  "Vehicle & Transport": "#ba762b",
  "Retirement & Financial Independence": "#337b61",
  "Giving & Community": "#a35c9c"
};
const XP_PER_PERCENT = 10;

function questPriorityTier(category) {
  return questPriorityByCategory[category] || 2;
}

function questCategoryAccent(category) {
  return questCategoryAccents[category] || "#168660";
}

function questXp(quest) {
  return questProgress(quest) * XP_PER_PERCENT;
}

function questTierLabel(quest) {
  return questTiers.find(item => item.tier === questPriorityTier(quest?.category))?.label || "";
}

// Remaining amount spread over the months left (at least one month) before the deadline.
function questPace(quest) {
  const target = Number(quest.target || 0);
  const current = Number(quest.current || 0);
  const remaining = Math.max(0, target - current);
  const out = { remaining, monthsLeft: null, required: null, overdue: false, velocity: null, status: "none" };
  if (remaining === 0) { out.status = "done"; return out; }
  if (quest.deadline) {
    const months = monthsUntil(quest.deadline);
    out.overdue = quest.deadline < localDateValue();
    out.monthsLeft = months;
    out.required = out.overdue ? remaining : remaining / Math.max(1, months);
  }
  if (quest.createdAt) {
    const elapsedMonths = (Date.now() - new Date(quest.createdAt).getTime()) / (30.44 * 86400000);
    if (elapsedMonths >= 0.25) out.velocity = Math.max(0, (current - Number(quest.startAmount || 0)) / elapsedMonths);
  }
  if (out.overdue) out.status = "overdue";
  else if (out.required !== null && out.velocity !== null) out.status = out.velocity >= out.required * 0.9 ? "on-track" : "behind";
  else if (out.required !== null) out.status = "planned";
  return out;
}

function sortQuestsByPriority(quests) {
  return [...quests].sort((a, b) =>
    questPriorityTier(a.category) - questPriorityTier(b.category) ||
    String(a.deadline || "9999").localeCompare(String(b.deadline || "9999")));
}

function getMilestonesEngine(quests = getQuests()) {
  const withTarget = quests.filter(quest => Number(quest.target) > 0);
  const active = withTarget.filter(quest => questProgress(quest) < 100);
  const target = withTarget.reduce((sum, quest) => sum + Number(quest.target), 0);
  const saved = withTarget.reduce((sum, quest) => sum + Math.min(Number(quest.current || 0), Number(quest.target)), 0);
  const paces = active.map(quest => ({ quest, pace: questPace(quest) }));
  return {
    count: active.length,
    completed: withTarget.length - active.length,
    target, saved,
    rate: target > 0 ? Math.round(saved / target * 100) : 0,
    monthly: paces.reduce((sum, item) => sum + (item.pace.required || 0), 0),
    behind: paces.filter(item => item.pace.status === "behind" || item.pace.status === "overdue"),
    top: sortQuestsByPriority(active)[0] || null
  };
}

function renderQuestMetrics(quest) {
  const linkedItem = linkedInventoryItemForQuest(quest.id);
  const debtPayoffQuest = linkedItem?.type === "liability" && quest.category === "Debt Eradication";
  const pace = questPace(quest);
  const progress = questProgress(quest);
  const monthly = progress === 100 ? (debtPayoffQuest ? "Paid off" : "Funded") : pace.required === null ? "Set a deadline" : `${formatKsh(Math.ceil(pace.required))}/mo`;
  const deadline = quest.deadline
    ? `${new Date(`${quest.deadline}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}${progress < 100 && pace.monthsLeft !== null ? (pace.overdue ? " · overdue" : ` · ${pace.monthsLeft} ${pace.monthsLeft === 1 ? "month" : "months"} left`) : ""}`
    : "Not set";
  const paceText = {
    "on-track": "On track", behind: "Behind pace", overdue: "Past deadline", done: "Complete", planned: "Pace builds as you update", none: "—"
  }[pace.status];
  const velocity = pace.velocity !== null ? ` · saving ${formatKsh(Math.round(pace.velocity))}/mo` : "";
  return `<span class="loan-metrics quest-metrics">
    <span><small>CATEGORY / PRIORITY</small><b>${escapeHTML(quest.category || "Not set")} · ${escapeHTML(questTierLabel(quest))}</b></span>
    <span><small>${debtPayoffQuest ? "REPAID" : "TARGET &amp; CURRENT"}</small><b>${debtPayoffQuest ? formatKsh(quest.current) : `${formatKsh(quest.current)} of ${formatKsh(quest.target)}`}</b></span>
    ${debtPayoffQuest ? `<span><small>STILL OWED</small><b>${formatKsh(linkedItem.amount)}</b></span>` : ""}
    <span><small>DEADLINE</small><b>${escapeHTML(deadline)}</b></span>
    <span><small>REQUIRED MONTHLY</small><b>${escapeHTML(monthly)}</b></span>
    <span><small>PACE</small><b class="pace-${pace.status}">${escapeHTML(paceText)}${escapeHTML(velocity)}</b></span>
  </span>`;
}

function renderQuestRows(quests, dashboard = false) {
  if (!quests.length) {
    return `<p class="empty-quests">No active goals yet. Add a quest when you are ready.</p>`;
  }

  if (!dashboard) return sortQuestsByPriority(quests).map(renderQuestCard).join("");

  return sortQuestsByPriority(quests).map(quest => {
    const progress = questProgress(quest);
    const pace = questPace(quest);
    const linkedItem = linkedInventoryItemForQuest(quest.id);
    const debtPayoffQuest = linkedItem?.type === "liability" && quest.category === "Debt Eradication";
    return `
      <div class="quest-row ${progress === 100 ? "is-complete" : ""}" data-quest-id="${escapeHTML(quest.id)}">
        <span class="quest-icon shield">${progress === 100 ? "✦" : questNavigationIcon}</span>
        <div class="quest-info">
          <div class="quest-title">
            ${escapeHTML(quest.name)}
            ${progress === 100 ? `<span class="quest-xp quest-complete-badge">COMPLETE</span>` : dashboard ? "" : `<span class="quest-xp">ACTIVE</span>`}
            <span class="quest-tier tier-${questPriorityTier(quest.category)}">TIER ${questPriorityTier(quest.category)}</span>
            <span class="quest-xp quest-xp-earned">+${questXp(quest)} XP</span>
          </div>
          <div class="quest-meta">${debtPayoffQuest ? `Repaid ${formatKsh(quest.current)} · Owed ${formatKsh(linkedItem.amount)}` : `${formatKsh(quest.current)} <span>of</span> ${formatKsh(quest.target)}`}${dashboard && progress < 100 && pace.required !== null ? ` <span>·</span> ${formatKsh(Math.ceil(pace.required))}/mo needed` : ""}</div>
          <div class="quest-track"><i style="width:${progress}%"></i></div>
          ${dashboard ? "" : renderQuestMetrics(quest)}
        </div>
        <strong class="quest-percent">${progress}%</strong>
        ${dashboard ? "" : `<button class="quest-update" type="button" data-edit-quest="${escapeHTML(quest.id)}" aria-label="Update ${escapeHTML(quest.name)} progress">Update progress</button>`}
        <button class="delete-quest" type="button" data-delete-quest="${escapeHTML(quest.id)}" aria-label="Delete ${escapeHTML(quest.name)} goal" title="Delete goal">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m3 3v7m6-7v7" /></svg>
        </button>
      </div>`;
  }).join("");
}

// Quest cards stay small; tapping one opens or closes its details. Open cards stay open after an update.
const openQuestCards = new Set();

function toggleQuestCard(card) {
  const open = !card.classList.contains("is-open");
  card.classList.toggle("is-open", open);
  card.querySelector("[data-quest-toggle]")?.setAttribute("aria-expanded", String(open));
  if (open) openQuestCards.add(card.dataset.questId); else openQuestCards.delete(card.dataset.questId);
}

document.addEventListener("click", event => {
  const header = event.target instanceof Element ? event.target.closest("[data-quest-toggle]") : null;
  if (header) toggleQuestCard(header.closest(".quest-card"));
});

document.addEventListener("keydown", event => {
  if ((event.key === "Enter" || event.key === " ") && event.target instanceof Element && event.target.matches("[data-quest-toggle]")) {
    event.preventDefault();
    toggleQuestCard(event.target.closest(".quest-card"));
  }
});

function renderQuestCard(quest) {
  const progress = questProgress(quest);
  const linkedInventoryItem = linkedInventoryItemForQuest(quest.id);
  const debtPayoffQuest = linkedInventoryItem?.type === "liability" && quest.category === "Debt Eradication";
  const complete = progress === 100;
  const pace = questPace(quest);
  const deadline = quest.deadline
    ? `Due ${new Date(`${quest.deadline}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
    : "No deadline";
  const monthly = complete ? (debtPayoffQuest ? "Paid off" : "Fully funded") : pace.required === null ? "Set a deadline" : `${formatKsh(Math.ceil(pace.required))}/mo needed`;
  const status = complete ? "Completed" : pace.status === "on-track" ? "On track" : pace.status === "behind" || pace.status === "overdue" ? "Needs attention" : "In progress";
  const statusClass = complete ? "is-complete" : status === "In progress" ? "is-progress" : status === "Needs attention" ? "is-attention" : status === "On track" ? "is-on-track" : "";
  const open = openQuestCards.has(quest.id);
  const subLine = debtPayoffQuest ? `Repaid ${formatKsh(quest.current)} · Owed ${formatKsh(linkedInventoryItem.amount)}` : `${formatKsh(quest.current)} of ${formatKsh(quest.target)}`;
  return `
    <article class="quest-card ${complete ? "is-complete" : ""}${open ? " is-open" : ""}" data-status="${statusClass}" style="--quest-accent:${questCategoryAccent(quest.category)}" data-quest-id="${escapeHTML(quest.id)}">
      <header class="quest-card-header" data-quest-toggle role="button" tabindex="0" aria-expanded="${open}" aria-label="Show or hide details for ${escapeHTML(quest.name)}">
        <span class="quest-card-icon ${complete ? "is-complete" : ""}" aria-hidden="true"><span class="quest-icon-default">${complete ? "✦" : questNavigationIcon}</span>${complete ? "" : `<span class="quest-icon-category">${questCategoryIcon(quest.category)}</span>`}</span>
        <div class="quest-card-title-group">
          <h3>${escapeHTML(quest.name)}</h3>
          <span class="quest-card-sub">${escapeHTML(quest.category || "Personal goal")}</span>
          <span class="quest-card-sub">${escapeHTML(subLine)}</span>
        </div>
        <strong class="quest-card-percent" aria-label="${progress} percent complete">${progress}%</strong>
        <span class="quest-card-chevron" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></span>
      </header>
      <div class="quest-card-body">
        <div class="quest-card-progress"><div class="quest-track" role="progressbar" aria-label="${escapeHTML(quest.name)} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><i style="width:${progress}%"></i></div></div>
        <div class="quest-card-details-grid">
          <span class="quest-card-detail"><small>STATUS</small><b>${status}</b></span>
          <span class="quest-card-detail"><small>DEADLINE</small><b>${escapeHTML(deadline)}</b></span>
          <span class="quest-card-detail"><small>MONTHLY PACE</small><b>${escapeHTML(monthly)}</b></span>
          <span class="quest-card-detail"><small>PRIORITY</small><b>${escapeHTML(questTierLabel(quest))}</b></span>
          ${linkedInventoryItem ? `<span class="quest-card-detail"><small>LINKED ${linkedInventoryItem.type.toUpperCase()}</small><b>${escapeHTML(linkedInventoryItem.name)}</b></span>` : ""}
        </div>
        <div class="quest-card-actions">
          <button class="quest-update" type="button" data-edit-quest="${escapeHTML(quest.id)}" aria-label="${complete ? "Edit" : "Update"} ${escapeHTML(quest.name)}"><span class="quest-update-label-full">${complete ? "Edit quest" : "Update progress"}</span><span class="quest-update-label-short">${complete ? "Edit" : "Update"}</span></button>
          <button class="quest-more" type="button" data-quest-actions="${escapeHTML(quest.id)}" aria-label="More actions for ${escapeHTML(quest.name)}" aria-haspopup="menu" aria-expanded="false">•••</button>
        </div>
      </div>
    </article>`;
}

// Summary shown on the Quests page and (compact) on the dashboard's Active quests panel.
function renderMilestonesSummary(compact = false) {
  const engine = getMilestonesEngine();
  if (engine.count + engine.completed === 0) return "";
  const insights = [];
  if (engine.count > 0) {
    insights.push(`To keep ${engine.count === 1 ? "your quest" : `all ${engine.count} quests`} on schedule, set aside about <b>${formatKsh(Math.ceil(engine.monthly))}</b> a month.`);
    if (engine.top) {
      const pct = questProgress(engine.top);
      insights.push(`Your top priority, <b>${escapeHTML(engine.top.name)}</b>${engine.top.tier ? ` (Tier ${Number(engine.top.tier)})` : ""}, is ${pct}% funded. Direct spare cash there first.`);
    }
    if (engine.behind.length) {
      insights.push(`Pace check: ${engine.behind.map(item => `<b>${escapeHTML(item.quest.name)}</b>${item.pace.status === "overdue" ? " is past its deadline" : item.pace.velocity !== null ? ` is saving ${formatKsh(Math.round(item.pace.velocity))}/mo against ${formatKsh(Math.ceil(item.pace.required))}/mo needed` : " is behind pace"}`).join("; ")}. A small monthly top-up would bring it back on track.`);
    }
  } else {
    insights.push("Every quest is fully funded. Create a new quest to keep your money working toward something.");
  }
  if (compact) {
    return `<div class="milestone-strip"><span><small>SAVED</small><b>${formatKsh(engine.saved)} / ${formatKsh(engine.target)}</b></span><span><small>COMPLETION</small><b>${engine.rate}%</b></span><span><small>NEEDED / MONTH</small><b>${formatKsh(Math.ceil(engine.monthly))}</b></span></div>`;
  }
  return `
    <section class="panel milestones-engine">
      <div class="panel-heading">
        <div><div class="section-kicker">NETRAOS MILESTONES ENGINE SUMMARY</div><h2>Progress &amp; pace</h2></div>
        <span class="inventory-account-count">${engine.completed} of ${engine.count + engine.completed} complete</span>
      </div>
      <div class="asset-engine-kpis">
        <article class="asset-engine-kpi"><span class="inventory-label">ACTIVE QUESTS IN MOTION</span><strong>${engine.count}</strong><span class="inventory-note">${engine.completed} completed</span></article>
        <article class="asset-engine-kpi"><span class="inventory-label">TOTAL MILESTONE TARGET</span><strong>${formatKsh(engine.target)}</strong><span class="inventory-note">Across all quests</span></article>
        <article class="asset-engine-kpi"><span class="inventory-label">TOTAL CAPITAL SAVED</span><strong>${formatKsh(engine.saved)}</strong><span class="inventory-note">${formatKsh(Math.max(0, engine.target - engine.saved))} to go</span></article>
        <article class="asset-engine-kpi highlight"><span class="inventory-label">OVERALL COMPLETION</span><strong>${engine.rate}%</strong><span class="inventory-note">${formatKsh(Math.ceil(engine.monthly))} / month needed</span></article>
      </div>
      <aside class="asset-insight"><span class="inventory-label">SYSTEM DISPATCH INSIGHT</span>${insights.map(text => `<p>${text}</p>`).join("")}</aside>
    </section>`;
}

function updateDashboardQuests() {
  const quests = getQuests();
  const active = activeQuests(quests);
  const list = document.querySelector(".quests-panel .quest-list");
  const badge = document.querySelector(".quests-panel .count-badge");
  if (list) {
    list.innerHTML = renderQuestRows(quests, true);
    list.parentElement.querySelector(".milestone-strip")?.remove();
    list.insertAdjacentHTML("beforebegin", renderMilestonesSummary(true));
  }
  if (badge) badge.textContent = active.length;
  updateDashboardOnboarding();
}

function updateDashboardOnboarding() {
  try { notifyIncomingIncomeSources(); notifyNextMonthIncome(); } catch { /* The alerts are a nice-to-have. */ }
  const card = document.querySelector("[data-onboarding]");
  if (!card) return;
  const inventory = getInventoryEntries();
  const quests = getQuests();
  const power = getPowerUpData();
  const stepState = {
    account: inventory.some(entry => entry.type === "asset"),
    goal: quests.some(quest => Number(quest.target) > 0),
    income: power.incomes.length > 0,
    budget: power.budgets.length > 0
  };
  const steps = [stepState.account, stepState.goal, stepState.income && stepState.budget];
  const completed = steps.filter(Boolean).length;
  card.hidden = completed === steps.length;
  const count = card.querySelector("[data-onboarding-count]");
  const progress = card.querySelector("[data-onboarding-progress]");
  const progressBar = card.querySelector(".onboarding-progress");
  if (count) count.textContent = `${completed} of ${steps.length} complete`;
  if (progress) progress.style.width = `${(completed / steps.length) * 100}%`;
  if (progressBar) progressBar.setAttribute("aria-valuenow", String(completed));
  card.querySelectorAll("[data-onboarding-step]").forEach((row, index) => {
    const key = row.dataset.onboardingStep;
    const done = steps[index];
    row.classList.toggle("is-complete", done);
    const mark = row.querySelector(".onboarding-step-mark");
    if (mark) mark.textContent = done ? "✓" : String(index + 1);
    row.querySelectorAll("[data-onboarding-action]").forEach(button => {
      const action = button.dataset.onboardingAction;
      const actionDone = action === "account" ? stepState.account
        : action === "goal" ? stepState.goal
          : action === "income" ? stepState.income
            : action === "budget" ? stepState.budget
              : false;
      button.hidden = actionDone;
    });
    if (key === "plan" && done) row.setAttribute("aria-label", "Monthly plan complete");
  });
  updateDashboardFinancialInsight(stepState, quests);
}

let dashboardInsightIndex = 0;
let dashboardInsightRotationTimer = null;

function updateDashboardFinancialInsight(stepState, quests = getQuests()) {
  const nextAction = document.querySelector("[data-dashboard-next-action]");
  if (!nextAction) return;
  const title = nextAction.querySelector("[data-next-action-title]");
  const copy = nextAction.querySelector("[data-next-action-copy]");
  const button = nextAction.querySelector("button[data-jump]");
  const buttonLabel = nextAction.querySelector("[data-next-action-button-label]");
  const insights = [];
  const add = (page, label, heading, message, destination = "") => insights.push({ page, label, heading, message, destination });
  const powerData = getPowerUpData();
  const insightMonth = monthKey();
  const monthlyIncome = incomeOutlookForMonth(powerData.incomes, insightMonth);
  const monthlySpending = actualSpendingForMonth(powerData.spending, insightMonth);
  const monthlyBudget = budgetTotalForMonth(powerData.budgets, insightMonth);
  const monthlyRemainder = monthlyIncome - monthlySpending;
  const balances = getInventoryTotals();
  const topQuest = getMilestonesEngine(quests).top;

  if (monthlySpending > 0 && monthlyRemainder < 0) {
    add("Power-Up", "Review expenses", "Spending exceeds income", `Short by ${formatKsh(Math.abs(monthlyRemainder))} this month.`, "spending");
  }
  if (monthlyBudget > 0 && monthlySpending > monthlyBudget) {
    add("Power-Up", "Review budget", "Over budget", `${formatKsh(monthlySpending - monthlyBudget)} above plan.`, "budget");
  }
  if (!stepState.account) {
    add("Inventory", "Add balances", "Add balances", "See your net worth across accounts.", "add-account");
  }
  if (balances.liabilities > balances.assets) {
    add("Inventory", "Review balances", "Liabilities exceed assets", `Difference: ${formatKsh(balances.liabilities - balances.assets)}.`);
  }
  if (!stepState.income) {
    add("Power-Up", "Add income", "Track your income", "Compare income with spending.", "add-income");
  }
  if (!stepState.budget) {
    add("Power-Up", "Add a budget", "Set a spending plan", "Compare expenses with your budget.", "add-budget");
  }
  if (monthlyIncome > 0 && monthlyRemainder > 0 && monthlyRemainder / monthlyIncome < .1) {
    add("Power-Up", "Review expenses", "Low monthly surplus", `${formatKsh(monthlyRemainder)} remains after spending.`, "spending");
  } else if (monthlyIncome > 0 && monthlyRemainder > 0) {
    add("Power-Up", "Review cash flow", "Positive cash flow", `${formatKsh(monthlyRemainder)} remains this month.`);
  } else if (monthlyIncome > 0 && monthlyRemainder === 0) {
    add("Power-Up", "Review cash flow", "Income matches spending", "Nothing remains after this month’s expenses.");
  } else if (monthlyIncome === 0 && monthlySpending === 0) {
    add("Power-Up", "Review cash flow", "No transactions this month", "Add income or expenses to see cash flow.");
  }
  if (topQuest) {
    const remaining = Math.max(0, Number(topQuest.target) - Number(topQuest.current || 0));
    add("Quests", "Update goal", `${topQuest.name}`, `${questProgress(topQuest)}% complete · ${formatKsh(remaining)} to go.`, topQuest.id);
  } else if (!stepState.goal) {
    add("Quests", "Set a goal", "Choose a savings goal", "Set a target to track progress.", "add");
  }
  if (balances.netWorth > 0) {
    add("Inventory", "Review balances", "Positive net worth", `${formatKsh(balances.netWorth)} across your assets and liabilities.`);
  } else if (stepState.account && balances.netWorth === 0) {
    add("Inventory", "Review balances", "Net worth is balanced", "Tracked assets and liabilities are equal.");
  }
  const monthSpendingEntries = powerData.spending.filter(item => (item.month || String(item.date || "").slice(0, 7)) === insightMonth);
  if (monthlyBudget > 0 && monthlySpending <= monthlyBudget) {
    add("Power-Up", "Review budget", "Within budget", `${formatKsh(monthlyBudget - monthlySpending)} left of your ${formatKsh(monthlyBudget)} budget.`, "budget");
  }
  if (monthSpendingEntries.length && monthlySpending > 0) {
    const byCategory = new Map();
    monthSpendingEntries.forEach(item => byCategory.set(item.category || "Other", (byCategory.get(item.category || "Other") || 0) + Number(item.amount || 0)));
    const [topName, topAmount] = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
    add("Power-Up", "See spending", `Most spent on ${topName}`, `${Math.round(topAmount / monthlySpending * 100)}% of this month’s spending (${formatKsh(topAmount)}).`, "spending");
  }
  if (monthlyIncome > 0 && monthlyRemainder > 0) {
    add("Stats", "See stats", "Savings rate", `You’re keeping ${Math.round(monthlyRemainder / monthlyIncome * 100)}% of this month’s income.`);
  }
  const receivedThisMonth = powerData.incomes
    .filter(item => item.status === "received" && String(item.date || "").slice(0, 7) === insightMonth)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  if (receivedThisMonth > 0) {
    add("Power-Up", "See income", "Income received", `${formatKsh(receivedThisMonth)} received so far this month.`);
  }
  try {
    const payday = nextPaydayDate();
    const noon = new Date();
    noon.setHours(12, 0, 0, 0);
    const days = Math.round((Date.parse(`${payday}T12:00:00`) - noon.getTime()) / 86400000);
    const paydayLabel = new Date(`${payday}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    add("Power-Up", "Open calendar", days === 0 ? "Payday is today" : `Payday in ${days} day${days === 1 ? "" : "s"}`, `${paydayLabel}.`);
  } catch { /* Payday is optional context for the loop. */ }
  if (balances.assets > 0 && balances.liabilities > 0 && balances.assets >= balances.liabilities) {
    add("Inventory", "Review balances", "Assets outweigh debts", `Assets cover your liabilities ${(balances.assets / balances.liabilities).toFixed(1)}×.`);
  }
  try {
    const endOfMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate();
    const nextPlan = endOfMonth <= 10 ? getNextMonthIncomePlan() : null;
    if (nextPlan) {
      const text = nextMonthIncomeText(nextPlan);
      add("Power-Up", "Open income calendar", text.title, text.advice);
    }
  } catch { /* The next-month heads-up is optional. */ }
  const largestAsset = getInventoryEntries().filter(item => item.type === "asset").sort((a, b) => Number(b.amount) - Number(a.amount))[0];
  if (largestAsset && balances.assets > 0) {
    add("Inventory", "Review balances", `Largest asset: ${largestAsset.name}`, `${formatKsh(Number(largestAsset.amount))} · ${Math.round(Number(largestAsset.amount) / balances.assets * 100)}% of your assets.`);
  }
  if (!insights.length) add("Inventory", "Review balances", "Your finances are on track", "Review your balances and monthly plan.");

  nextAction.hidden = false;
  const insight = insights[dashboardInsightIndex % insights.length];
  if (button) {
    button.dataset.jump = insight.page;
    if (insight.destination) button.dataset.jumpAction = insight.destination;
    else delete button.dataset.jumpAction;
  }
  if (buttonLabel) buttonLabel.textContent = insight.label;
  if (title) title.textContent = insight.heading;
  if (copy) copy.textContent = insight.message;

  nextAction.classList.remove("is-changing");
  void nextAction.offsetWidth;
  nextAction.classList.add("is-changing");
  startDashboardInsightRotation();
}

// The insight card moves to the next insight every 30 seconds while the dashboard is on screen.
function startDashboardInsightRotation() {
  if (dashboardInsightRotationTimer || appShell.hidden) return;
  dashboardInsightRotationTimer = window.setInterval(() => {
    if (appShell.hidden || crumb.textContent !== "Dashboard" || document.visibilityState !== "visible") return;
    dashboardInsightIndex += 1;
    suppressNotificationChecks = true;
    try { updateDashboardOnboarding(); } finally { suppressNotificationChecks = false; }
  }, 30000);
}

// Currency helpers manage manual exchange rates, switcher labels, and formatted amounts.
function getCurrencyState() {
  try {
    const saved = JSON.parse(appStorage.getItem(currencyStorageKey) || "{}");
    const rates = { KES: 1 };
    for (const code of Object.keys(displayCurrencies)) {
      const rate = Number(saved.rates?.[code]);
      if (code !== "KES" && Number.isFinite(rate) && rate > 0) rates[code] = rate;
    }
    return { active: rates[saved.active] ? saved.active : "KES", rates };
  } catch {
    return { active: "KES", rates: { KES: 1 } };
  }
}

function saveCurrencyState(state) {
  appStorage.setItem(currencyStorageKey, JSON.stringify(state));
}

function formatNavigationMonth(date) {
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" }).format(date);
}

function updateDateSwitcher(date = new Date()) {
  const label = document.querySelector(".date-select-label");
  if (label) label.textContent = formatNavigationMonth(date);
}

// Custom dropdown for Settings: a button that opens the shared popover menu, plus a hidden input so the
// form submit handler keeps reading the value by name.
function settingsDropdown(name, value, label, ariaLabel) {
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const state = getCurrencyState();
  const options = name === "financialYearStartMonth"
    ? months.map((month, index) => ({ value: String(index + 1), text: month }))
    : Object.entries(displayCurrencies).map(([code, currency]) => ({ value: code, text: `${currency.symbol} · ${currency.name}${state.rates[code] ? "" : " · needs a rate"}` }));
  return `<select name="${name}" aria-label="${escapeHTML(ariaLabel)}">${options.map(option => `<option value="${escapeHTML(option.value)}" ${String(value) === option.value ? "selected" : ""}>${escapeHTML(option.text)}</option>`).join("")}</select>`;
}

function setSettingsDropdown(name, value) {
  const field = document.querySelector(`[name="${name}"]`);
  if (field) field.value = String(value);
}

function settingsDropdownChoices(name) {
  const fiscal = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const input = document.querySelector(`input[name="${name}"]`);
  const current = input ? input.value : "";
  if (name === "financialYearStartMonth") {
    return fiscal.map((month, index) => ({ label: `${String(index + 1) === current ? "✓ " : ""}${month}`, action: `setting:${name}:${index + 1}` }));
  }
  const state = getCurrencyState();
  const choices = Object.entries(displayCurrencies).map(([code, currency]) => ({
    label: `${code === current ? "✓ " : ""}${currency.symbol} · ${currency.name}${state.rates[code] ? "" : " · Set rate first"}`,
    action: `setting:${name}:${code}`
  }));
  choices.push({ label: "Manage exchange rates…", action: "currency:rates" });
  return choices;
}

function getRecentNavigationMonths(count = 3) {
  const now = new Date();
  return Array.from({ length: count }, (_, offset) => {
    const month = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const label = formatNavigationMonth(month);
    return { label, action: `date:${label}` };
  });
}

function updateCurrencySwitcher() {
  const button = document.querySelector(".currency-select");
  if (!button) return;
  const currency = getCurrencyState().active;
  const details = displayCurrencies[currency];
  button.querySelector(".currency-select-label").textContent = currency === "KES" ? "KSh" : currency;
  const phoneLabel = document.querySelector("[data-phone-currency-label]");
  if (phoneLabel) phoneLabel.textContent = currency === "KES" ? "KSh" : currency;
  button.setAttribute("aria-label", `Display currency: ${details.name}`);
}

function formatKsh(amount) {
  const settings = getStoredSettings();
  const currencyState = getCurrencyState();
  const currency = displayCurrencies[currencyState.active];
  const rate = currencyState.rates[currencyState.active] || 1;
  const converted = Number(amount || 0) / rate;
  return currency.symbol + " " + converted.toLocaleString(currency.locale, {
    minimumFractionDigits: settings.alwaysShowCents ? 2 : 0,
    maximumFractionDigits: 2
  });
}

function formatCompactKpiCurrency(amount, compactThreshold = 1000) {
  const currencyState = getCurrencyState();
  const currency = displayCurrencies[currencyState.active];
  const rate = currencyState.rates[currencyState.active] || 1;
  const converted = Number(amount || 0) / rate;
  const absolute = Math.abs(converted);
  if (absolute < compactThreshold) return formatKsh(amount);

  const tiers = [
    { size: 1e3, suffix: "K" },
    { size: 1e6, suffix: "M" },
    { size: 1e9, suffix: "B" },
    { size: 1e12, suffix: "T" }
  ];
  let tierIndex = tiers.reduce((selected, tier, index) => absolute >= tier.size ? index : selected, 0);
  let compact = absolute / tiers[tierIndex].size;
  if (Number(compact.toFixed(2)) >= 1000 && tierIndex < tiers.length - 1) {
    tierIndex += 1;
    compact = absolute / tiers[tierIndex].size;
  }
  const formatted = compact.toLocaleString(currency.locale, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${converted < 0 ? "−" : ""}${currency.symbol} ${formatted}${tiers[tierIndex].suffix}`;
}

// "2026-12-14" becomes "14 Dec" (or "14 Dec 2025" in another year); "2026-12" becomes "Dec 2026".
function formatShortDate(value) {
  const text = String(value || "");
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  const month = /^(\d{4})-(\d{2})$/.exec(text);
  if (!day && !month) return text;
  const parts = (day || month).slice(1).map(Number);
  const date = new Date(parts[0], parts[1] - 1, parts[2] || 1, 12);
  if (month) return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" }).format(date);
  const options = { day: "numeric", month: "short" };
  if (date.getFullYear() !== new Date().getFullYear()) options.year = "numeric";
  return new Intl.DateTimeFormat("en-GB", options).format(date);
}

// Find currency amounts in rendered text so the privacy toggle can mask them.
function markPrivacySensitiveText(node) {
  if (!node || node.nodeType !== Node.TEXT_NODE || !currencyAmountPattern.test(node.nodeValue || "")) return;
  const element = node.parentElement;
  if (!element || element.closest("script, style, svg, [data-privacy-ignore]")) return;
  element.setAttribute("data-privacy-currency", "");
}

function markPrivacySensitiveSubtree(root) {
  if (!root) return;
  if (root.nodeType === Node.TEXT_NODE) {
    markPrivacySensitiveText(root);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let textNode;
  while ((textNode = walker.nextNode())) markPrivacySensitiveText(textNode);
}

function getSavedPrivacyMode() {
  try { return appStorage.getItem(privacyModeStorageKey) === "true"; } catch { return false; }
}

function setPrivacyMode(enabled) {
  const toggle = document.querySelector("[data-privacy-toggle]");
  appShell.classList.toggle("privacy-mode", enabled);
  document.body.classList.toggle("privacy-mode", enabled);
  if (toggle) {
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.setAttribute("aria-label", enabled ? "Show currency amounts" : "Hide currency amounts");
    toggle.title = enabled ? "Show currency amounts" : "Hide currency amounts";
  }
  document.querySelectorAll("[data-networth-privacy]").forEach(button => {
    button.setAttribute("aria-pressed", String(enabled));
    button.setAttribute("aria-label", enabled ? "Show currency amounts" : "Hide currency amounts");
    button.title = enabled ? "Show currency amounts" : "Hide currency amounts";
  });
  const input = document.querySelector('input[name="privacyShield"]');
  if (input) input.checked = enabled;
  try { appStorage.setItem(privacyModeStorageKey, String(enabled)); } catch { /* Keep privacy masking active for this session. */ }
}

function markRequiredFields(root = document) {
  const controls = [];
  if (root instanceof Element && root.matches("input[required], select[required], textarea[required]")) controls.push(root);
  root.querySelectorAll?.("input[required], select[required], textarea[required]").forEach(control => controls.push(control));
  controls.forEach(control => {
    if (control.closest(".terms-consent")) return;
    let label = control.closest("label");
    if (!label && control.id) label = document.querySelector(`label[for="${CSS.escape(control.id)}"]`);
    const field = label || control.closest(".inventory-form-field, .settings-field, .security-lock-card form");
    const title = field.querySelector(":scope > span, :scope > strong") || field;
    if (!field || title.querySelector(":scope > .required-marker")) return;
    const marker = document.createElement("span");
    marker.className = "required-marker";
    marker.setAttribute("aria-hidden", "true");
    marker.textContent = "*";
    title.append(marker);
  });
}

function initializePrivacyMode() {
  const toggle = document.querySelector("[data-privacy-toggle]");
  const netWorthToggle = document.querySelector("[data-networth-privacy]");
  if (!toggle && !netWorthToggle) return;
  let enabled = false;
  try {
    enabled = appStorage.getItem(privacyModeStorageKey) === "true";
  } catch {
    // Privacy masking remains available for this session when storage is unavailable.
  }
  setPrivacyMode(enabled);
  markPrivacySensitiveSubtree(document.body);
  const observer = new MutationObserver(records => {
    records.forEach(record => {
      if (record.type === "characterData") markPrivacySensitiveText(record.target);
      else record.addedNodes.forEach(node => markPrivacySensitiveSubtree(node));
    });
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  toggle?.addEventListener("click", () => setPrivacyMode(!appShell.classList.contains("privacy-mode")));
  // The net worth card eye is the dashboard's privacy control.
  document.addEventListener("click", event => {
    if (event.target instanceof Element && event.target.closest("[data-networth-privacy]")) {
      setPrivacyMode(!appShell.classList.contains("privacy-mode"));
    }
  });
  document.addEventListener("keydown", event => {
    const shortcut = getStoredSettings().privacyShortcut;
    const allowed = (shortcut === "Shift+S" && event.shiftKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === "s") ||
      (shortcut === "Alt+Shift+S" && event.altKey && event.shiftKey && !event.ctrlKey && event.key.toLowerCase() === "s");
    if (!allowed || event.target instanceof HTMLElement && event.target.matches("input, textarea, select, [contenteditable='true']")) return;
    event.preventDefault();
    setPrivacyMode(!appShell.classList.contains("privacy-mode"));
  });
}

// Format base KSh values without converting them to the selected display currency.
function formatBaseKsh(amount) {
  const alwaysShowCents = getStoredSettings().alwaysShowCents;
  return "KSh " + Number(amount || 0).toLocaleString("en-KE", {
    minimumFractionDigits: alwaysShowCents ? 2 : 0,
    maximumFractionDigits: 2
  });
}

// Show and persist the user's manual exchange-rate table in a native dialog.
function openCurrencyRatesDialog(requestedCurrency = "") {
  const state = getCurrencyState();
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog currency-rates-dialog";
  dialog.innerHTML = `
    <form class="inventory-form">
      <header class="inventory-dialog-heading">
        <div><span class="section-kicker">LOCAL DISPLAY SETTINGS</span><h2>Exchange rates</h2></div>
        <button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button>
      </header>
      <p class="currency-rate-note">Enter how many Kenyan shillings equal one unit of each currency.</p>
      <div class="inventory-form-fields">
        ${Object.entries(displayCurrencies).filter(([code]) => code !== "KES").map(([code, currency]) => `
          <label class="inventory-form-field"><span>${currency.name} (${code})</span><input name="rate-${code}" type="number" min="0.000001" step="any" inputmode="decimal" placeholder="KSh per 1 ${code}" value="${state.rates[code] || ""}" ${requestedCurrency === code ? "required" : ""}></label>
        `).join("")}
      </div>
      <footer class="inventory-dialog-actions"><button class="inventory-cancel" type="button">Cancel</button><button class="inventory-submit" type="submit">Save rates</button></footer>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", () => requestDialogClose(dialog));
  dialog.querySelector(".inventory-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const formData = new FormData(form);
    const rates = { KES: 1 };
    for (const code of Object.keys(displayCurrencies).filter(item => item !== "KES")) {
      const raw = String(formData.get(`rate-${code}`) || "").trim();
      const rate = Number(raw);
      if (raw && Number.isFinite(rate) && rate > 0) rates[code] = rate;
    }
    if (requestedCurrency && !rates[requestedCurrency]) {
      showToast(`Enter a valid KSh rate for ${requestedCurrency} to switch currencies.`);
      return;
    }
    const active = requestedCurrency || (rates[state.active] ? state.active : "KES");
    try {
      saveCurrencyState({ active, rates });
    } catch {
      showToast("Couldn’t save the exchange rates. Please try again.");
      return;
    }
    dialog.close();
    updateCurrencySwitcher();
    if (crumb.textContent === "Settings") {
      const active = getCurrencyState().active;
      setSettingsDropdown("displayCurrency", active, `${displayCurrencies[active].symbol} · ${displayCurrencies[active].name}`);
    } else showPage(crumb.textContent);
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
}

// Escape user-provided text before inserting it into generated HTML templates.
function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Inventory and Power-Up renderers summarize saved assets and monthly cash flow.
function getInventoryTotals() {
  const entries = getInventoryEntries();
  const assets = entries
    .filter(entry => entry.type === "asset")
    .reduce((total, entry) => total + Number(entry.amount || 0), 0);
  const liabilities = entries
    .filter(entry => entry.type === "liability")
    .reduce((total, entry) => total + Number(entry.amount || 0), 0);

  return { assets, liabilities, netWorth: assets - liabilities };
}

function updateDashboardAssetAllocation() {
  const chart = document.querySelector("[data-asset-allocation-chart]");
  const legend = document.querySelector("[data-asset-allocation-legend]");
  if (!chart || !legend) return;
  const assets = getInventoryEntries().filter(entry => entry.type === "asset");
  const groups = [
    { name: "Cash", categories: ["Bank accounts", "Mobile money", "Cash & savings"], color: "#12a17a" },
    { name: "Investments", categories: ["Money market funds", "SACCO deposits", "SACCO shares", "Treasury Bonds", "Treasury Bills", "Infrastructure Bonds", "Bonds", "Equities", "Cryptocurrency", "Investments"], color: "#5689d6" },
    { name: "Property", categories: ["Property & vehicles"], color: "#eca842" },
    { name: "Other", categories: ["Other assets"], color: "#8b9992" }
  ].map(group => ({
    ...group,
    value: assets.filter(asset => group.categories.includes(asset.category)).reduce((sum, asset) => sum + Number(asset.amount || 0), 0)
  })).filter(group => group.value > 0);
  const total = groups.reduce((sum, group) => sum + group.value, 0);
  if (!total) {
    chart.innerHTML = '<circle cx="50" cy="50" r="37" fill="none" stroke="var(--line)" stroke-width="16"/>';
    chart.setAttribute("aria-label", "No asset allocation recorded");
    legend.innerHTML = '<p class="allocation-empty">Add assets in Inventory to see their allocation.</p>';
    return;
  }
  const circumference = 2 * Math.PI * 37;
  let offset = 0;
  const slices = groups.map(group => {
    const length = circumference * group.value / total;
    const middleAngle = (offset + length / 2) / circumference * 2 * Math.PI - Math.PI / 2;
    const liftX = Math.cos(middleAngle) * 4;
    const liftY = Math.sin(middleAngle) * 4;
    const slice = `<g class="allocation-slice" tabindex="0" role="img" aria-label="${group.name}: ${Math.round(group.value / total * 100)} percent" style="--lift-x:${liftX}px;--lift-y:${liftY}px"><circle cx="50" cy="50" r="37" fill="none" stroke="${group.color}" stroke-width="16" stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}" transform="rotate(-90 50 50)"><title>${group.name}: ${Math.round(group.value / total * 100)}%</title></circle></g>`;
    offset += length;
    return slice;
  }).join("");
  chart.innerHTML = `<circle cx="50" cy="50" r="37" fill="none" stroke="var(--line)" stroke-width="16"/>${slices}`;
  chart.setAttribute("aria-label", `Asset allocation by category: ${groups.map(group => `${group.name} ${Math.round(group.value / total * 100)}%`).join(", ")}`);
  legend.innerHTML = groups.map(group => `<div><i style="background:${group.color}" aria-hidden="true"></i><span>${group.name}</span><strong>${Math.round(group.value / total * 100)}%</strong></div>`).join("");
}

function renderInventoryRows(type, categories) {
  const entries = getInventoryEntries();

  return categories
    .map(category => {
      const amount = entries
        .filter(entry => entry.type === type && entry.category === category.name)
        .reduce((total, entry) => total + Number(entry.amount || 0), 0);

      return `
        <div class="inventory-row">
          <span class="inventory-row-icon">${category.icon}</span>
          <span>${category.name}</span>
          <strong>${formatKsh(amount)}</strong>
        </div>`;
    })
    .join("");
}

function inventoryCategoryIcon(entry) {
  // Outline glyphs, drawn like the dashboard icons; colour comes from the tile (accent aware).
  const svg = body => `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${body}</svg>`;
  const house = svg('<path d="M3 11.2 12 3.6l9 7.6"/><path d="M5.2 9.8V20h13.6V9.8"/><path d="M9.8 20v-5.4a2.2 2.2 0 0 1 4.4 0V20"/>');
  const bag = svg('<path d="M9 3.2h6l-1.3 2.6h-3.4L9 3.2Z"/><path d="M10.3 5.8C7 8 4.8 11 4.8 14.6c0 3.4 2.4 5.8 5.8 5.8h2.8c3.4 0 5.8-2.4 5.8-5.8 0-3.6-2.2-6.6-5.5-8.8"/><path d="M12 10.4v7M14 12.2c-.4-.7-1.1-1-2-1-1.1 0-1.9.5-1.9 1.3 0 1.7 4 .7 4 2.5 0 .9-.8 1.5-2.1 1.5-.9 0-1.7-.4-2-1.1"/>');
  const card = svg('<rect x="2.8" y="5" width="18.4" height="14" rx="2.6"/><path d="M2.8 9.6h18.4M6.4 15h3"/>');
  const bank = svg('<path d="M12 3.6 3.4 8.4h17.2L12 3.6Z"/><path d="M5.2 10.8v6.4M9.7 10.8v6.4M14.3 10.8v6.4M18.8 10.8v6.4M3.4 20h17.2"/>');
  const phone = svg('<rect x="6.8" y="2.8" width="10.4" height="18.4" rx="2.6"/><path d="M10.2 5.8h3.6M11 18h2"/>');
  const chart = svg('<rect x="4.5" y="11.5" width="3.4" height="7.5" rx="1"/><rect x="10.3" y="5" width="3.4" height="14" rx="1"/><rect x="16.1" y="8.5" width="3.4" height="10.5" rx="1"/>');
  const doc = svg('<path d="M6.5 2.8h7.2l4.8 4.8v12c0 .9-.7 1.6-1.6 1.6H6.5c-.9 0-1.6-.7-1.6-1.6V4.4c0-.9.7-1.6 1.6-1.6Z"/><path d="M13.5 3v5h5M8.2 13h7.6M8.2 16.6h7.6"/>');
  const coin = svg('<circle cx="12" cy="12" r="8.8"/><path d="M9.6 8h3.6a2.1 2.1 0 0 1 0 4.2H9.6m0 0h4a2.1 2.1 0 0 1 0 4.2H9.6M11 6.6V8m0 8.4V18m2.4-11.4V8m0 8.4V18"/>');
  const icons = {
    "Property & vehicles": house, "Home loans": house,
    "Cash & savings": bag, "Money market funds": bag, "SACCO deposits": bag,
    "Bank accounts": bank, "Infrastructure Bonds": bank,
    "Mobile money": phone,
    "SACCO shares": chart, "Equities": chart, "Investments": chart,
    "Treasury Bonds": doc, "Treasury Bills": doc,
    "Cryptocurrency": coin,
    "Credit cards": card, "Personal loans": card
  };
  return icons[entry.category] || (entry.type === "asset" ? bag : card);
}

function renderAccountRows(entries) {
  if (entries.length === 0) {
    return `
      <div class="inventory-empty-state">
        <span class="inventory-empty-icon" aria-hidden="true">＋</span>
        <div>
          <strong>No accounts added yet</strong>
          <p>Use the + button above to add your first asset or liability.</p>
        </div>
      </div>`;
  }

  return `
    <div class="inventory-account-rows">
      ${[...entries.filter(entry => entry.type === "asset"), ...entries.filter(entry => entry.type === "liability")].map(entry => {
        const categoryIcon = inventoryCategoryIcon(entry);
        const categorySource = `${entry.category || "Other"}${entry.mobileType ? ` · ${entry.mobileType}` : ""}`;
        return `
        <div class="inventory-account-row" data-inventory-type="${entry.type}">
          <div class="inventory-row-summary">
            <div class="inventory-summary-cell inventory-account-source" data-label="Account / Source">
              <span class="inventory-account-type-disc">${categoryIcon}</span>
              <span class="inventory-account-source-text"><strong class="inventory-summary-item">${escapeHTML(entry.name)}</strong><small class="inventory-account-category">${escapeHTML(categorySource)}</small></span>
            </div>
            <strong class="inventory-row-amount">${formatKsh(entry.amount)}</strong><span class="inventory-item-badges"><span class="inventory-kind-chip ${entry.type === "asset" ? "is-asset" : "is-liability"}">${entry.type === "asset" ? "Asset" : "Liability"}</span><span class="inventory-state-chip"><i aria-hidden="true"></i>Active</span></span>
            <button class="inventory-row-toggle" type="button" data-inventory-toggle aria-expanded="false" aria-label="Show details for ${escapeHTML(entry.name)}">
              <svg class="inventory-row-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m5 6 3 3 3-3"/></svg>
            </button>
          </div>
          <div class="inventory-account-details" data-inventory-details hidden>
          <span class="inventory-row-icon" aria-hidden="true">${categoryIcon}</span>
          <span class="inventory-account-name">
            <small class="inventory-account-balance"><span>Amount</span><strong>${formatKsh(entry.amount)}</strong></small>
            ${entry.mobileReference ? `<small class="inventory-account-notes">${escapeHTML(entry.mobileReference)}</small>` : ""}
            ${entry.notes ? `<small class="inventory-account-notes">${escapeHTML(entry.notes)}</small>` : ""}
            ${entry.loan ? `<span class="loan-metrics">
              <span><small>LENDER / TYPE</small><b>${escapeHTML(entry.loan.lenderType)}</b></span>
              <span><small>INTEREST (APR / TYPE)</small><b>${escapeHTML(formatLoanRate(entry.loan))}</b></span>
              <span><small>INTEREST INCURRED THIS MONTH</small><b>${formatKsh(entry.loan.interestAccruedThisMonth || 0)}</b></span>
              ${(() => {
                const term = entry.loan.tenureMonths ?? (entry.loan.payoffDate ? monthsUntil(entry.loan.payoffDate) : null);
                const estimate = loanPayoffEstimate(entry.amount, entry.loan, term);
                if (!estimate) return "";
                const faster = term > 1 ? loanPayoffEstimate(entry.amount, entry.loan, term - 1) : null;
                return `<span><small>ESTIMATED INTEREST IN ${term} MONTHS</small><b>${formatKsh(estimate.totalInterest)}</b></span>
                  <span><small>PAYMENT NEEDED EACH MONTH</small><b>${formatKsh(estimate.monthlyPayment)}</b></span>
                  <span><small>SAVING IF PAID 1 MONTH SOONER</small><b>${faster ? formatKsh(Math.max(0, estimate.totalInterest - faster.totalInterest)) : "Already 1 month"}</b></span>`;
              })()}
              <span><small>MIN. MONTHLY INSTALLMENT</small><b>${entry.loan.minInstallment === null ? "Not set" : formatKsh(entry.loan.minInstallment) + "/mo"}</b></span>
              <span><small>REMAINING TENURE</small><b>${escapeHTML(formatLoanTenure(entry.loan))}</b></span>
            </span>` : ""}
            ${(() => {
              const y = entry.type === "asset" ? getAssetYield(entry) : null;
              if (!y) return "";
              const r = entry.returns;
              const rate = v => `${Math.round(v * 100) / 100}%`;
              return `<span class="loan-metrics asset-metrics">
                <span><small>EXPECTED RETURN</small><b>${rate(y.gross)} gross p.a. · ${y.taxFree ? "no withdrawal withholding" : `${Math.round(y.taxRate * 100)}% withholding on withdrawal`}</b></span>
                <span><small>COMPOUNDING / LIQUIDITY</small><b>${escapeHTML(r.compounding || "Not set")} · ${escapeHTML(r.liquidity || "Not set")}</b></span>
                <span><small>ESTIMATED DAILY GROSS GROWTH</small><b>${formatKsh(y.daily)}/day</b></span>
              </span>`;
            })()}
          </span>
          <span class="inventory-detail-type">${entry.type === "asset" ? "Asset details" : "Liability details"}</span>
          <button class="inventory-row-edit" type="button" data-edit-entry="${escapeHTML(entry.id)}" aria-label="Edit ${escapeHTML(entry.name)}" title="Edit item">Edit</button>
          <button class="inventory-delete" type="button" data-delete-entry="${escapeHTML(entry.id)}" aria-label="Delete ${escapeHTML(entry.name)}" title="Delete item">×</button>
          </div>
        </div>`;
      }).join("")}
    </div>`;
}

function renderInventoryPage() {
  const entries = getInventoryEntries();
  const totals = getInventoryTotals();
  const houseIcon = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.8 11.4 12 3l9.2 8.4"/><path d="M5.2 9.8v10.7h13.6V9.8"/><path d="M9.6 20.5v-5.2a2.4 2.4 0 0 1 4.8 0v5.2"/></svg>';
  const shieldIcon = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.8 20 5.8v5.6c0 4.8-3.3 8.1-8 9.8-4.7-1.7-8-5-8-9.8V5.8l8-3Z"/><path d="M12 8.2v5M12 16.4h.01"/></svg>';

  return `
    <section class="inventory-page">
      <section class="isc-row" aria-label="Assets, liabilities and add item">
        <article class="isc isc-assets">
          <span class="isc-shadow" aria-hidden="true"><span class="isc-shape"></span></span>
          <span class="isc-disc" aria-hidden="true">${houseIcon}</span>
          <span class="isc-text"><span class="isc-name">Assets</span><strong class="isc-amount">${formatCompactKpiCurrency(totals.assets)}</strong></span>
        </article>
        <button class="isc-add" type="button" data-inventory-action="add-account" aria-label="Add an inventory item" title="Add an inventory item">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v19M2.5 12h19"/></svg>
        </button>
        <article class="isc isc-liabilities">
          <span class="isc-shadow" aria-hidden="true"><span class="isc-shape"></span></span>
          <span class="isc-disc" aria-hidden="true">${shieldIcon}</span>
          <span class="isc-text"><span class="isc-name">Liabilities</span><strong class="isc-amount">${formatCompactKpiCurrency(totals.liabilities)}</strong></span>
        </article>
      </section>

      <section class="panel inventory-accounts">
        <div class="panel-heading">
          <h2>Your Financial Items</h2>
        </div>
        <div class="inventory-filters" role="group" aria-label="Filter inventory items">
          <button type="button" class="inventory-filter active" data-inventory-filter="all" aria-pressed="true">All (${entries.length})</button>
          <button type="button" class="inventory-filter" data-inventory-filter="asset" aria-pressed="false">Assets (${entries.filter(entry => entry.type === "asset").length})</button>
          <button type="button" class="inventory-filter" data-inventory-filter="liability" aria-pressed="false">Liabilities (${entries.filter(entry => entry.type === "liability").length})</button>
        </div>
        ${renderAccountRows(entries)}
        <p class="inventory-filter-empty" data-inventory-filter-empty hidden>No items in this category yet.</p>
      </section>
    </section>
    ${renderAppFooter()}`;
}

function updateDashboardInventorySummary() {
  const totals = getInventoryTotals();
  updateDashboardAssetAllocation();
  const netWorthValue = document.querySelector(".networth-card [data-networth-value]");

  if (netWorthValue) netWorthValue.textContent = formatCompactKpiCurrency(totals.netWorth, 100000);
  const netWorthSnapshots = !appShell.hidden && crumb.textContent === "Dashboard"
    ? getStatsNetWorthSnapshots(totals.netWorth).slice(-6)
    : [];
  const netWorthHistory = !appShell.hidden && crumb.textContent === "Dashboard"
    ? getDashboardNetWorthHistory(totals.netWorth)
    : [];
  const netWorthCard = document.querySelector(".networth-card");
  setMetricTrend(netWorthCard, totals.netWorth, netWorthSnapshots.at(-2)?.value);
  updateNetWorthCardMeta(netWorthCard, totals.netWorth, netWorthSnapshots);
  if (netWorthCard) netWorthCard.dataset.netWorthState = totals.netWorth < 0 ? "negative" : totals.netWorth > 0 ? "positive" : "zero";
  const netWorthChart = document.querySelector("[data-networth-chart]");
  if (netWorthChart) renderNetWorthTrendChart(netWorthChart, netWorthHistory);
}

// Smooth a list of [x, y] points into a cubic path (Catmull-Rom converted to Bezier).
function smoothChartPath(points, height) {
  const fmt = point => `${point[0].toFixed(1)},${point[1].toFixed(1)}`;
  if (points.length < 3) return points.map((point, index) => `${index ? "L" : "M"}${fmt(point)}`).join(" ");
  const clampY = value => Math.min(height, Math.max(0, value));
  let path = `M${fmt(points[0])}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, clampY(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, clampY(p2[1] - (p3[1] - p1[1]) / 6)];
    path += ` C${fmt(c1)} ${fmt(c2)} ${fmt(p2)}`;
  }
  return path;
}

function renderNetWorthTrendChart(chart, history) {
  const svg = chart.querySelector("[data-networth-sparkline]");
  const startLabel = chart.querySelector("[data-networth-start]");
  if (!svg) return;
  if (!history.length) {
    svg.replaceChildren();
    chart.hidden = true;
    return;
  }
  const values = history.map(item => Number(item.value));
  const width = 240;
  const height = 64;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  // Scale to the recorded range so the wave is readable; leave headroom above and below.
  const topPad = height * .22;
  const bottomPad = height * .16;
  // A single value (or an unchanged history) sits as a low, flat line instead of cutting through the text.
  const yAt = value => range === 0
    ? height * .8
    : topPad + (1 - (value - min) / range) * (height - topPad - bottomPad);
  const coords = values.length === 1
    ? [[width * .58, yAt(values[0])], [width, yAt(values[0])]]
    : values.map((value, index) => [index * width / (values.length - 1), yAt(value)]);
  const line = smoothChartPath(coords, height);
  // A single saved balance only gets a flat marker: no trend is invented.
  const area = values.length > 1 ? `<path class="nw-area" d="${line} L${width},${height} L0,${height} Z"/>` : "";
  svg.innerHTML = `<defs><linearGradient id="nw-area-gradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>${area}<path class="nw-line" d="${line}"/>`;
  if (startLabel) {
    const first = new Date(history[0].at);
    startLabel.textContent = Number.isNaN(first.getTime()) ? "" : first.toDateString() === new Date().toDateString()
      ? "Today"
      : first.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }
  chart.setAttribute("aria-label", values.length > 1
    ? `Net worth trend from ${formatKsh(values[0])} to ${formatKsh(values.at(-1))}`
    : `Net worth is ${formatKsh(values[0])}. A trend appears after another balance is recorded.`);
  chart.hidden = false;
}

// Fills the "Active / Growing" pill and the "x% from last month" line on the net worth card.
function updateNetWorthCardMeta(card, currentValue, snapshots) {
  if (!card || !snapshots.length) return;
  const current = Number(currentValue) || 0;
  const previous = snapshots.length > 1 ? snapshots.at(-2) : null;
  const changeNode = card.querySelector("[data-networth-change]");
  const textNode = card.querySelector("[data-networth-change-text]");
  const statusNode = card.querySelector("[data-networth-status]");
  let direction = "none";
  let text = "No earlier month to compare yet";
  if (previous && Number.isFinite(Number(previous.value)) && /^\d{4}-\d{2}$/.test(previous.month || "")) {
    const before = Number(previous.value);
    const delta = current - before;
    const [currentYear, currentMonthNumber] = monthKey().split("-").map(Number);
    const lastMonth = new Date(currentYear, currentMonthNumber - 2, 1);
    const lastMonthKey = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, "0")}`;
    const [previousYear, previousMonthNumber] = previous.month.split("-").map(Number);
    const since = previous.month === lastMonthKey
      ? "from last month"
      : `since ${new Date(previousYear, previousMonthNumber - 1, 1).toLocaleDateString(undefined, { month: "short", year: "numeric" })}`;
    if (Math.abs(delta) < .005) {
      direction = "flat";
      text = `No change ${since}`;
    } else {
      direction = delta > 0 ? "up" : "down";
      text = before !== 0
        ? `${(Math.abs(delta) / Math.abs(before) * 100).toFixed(1)}% ${since}`
        : `${delta > 0 ? "Up" : "Down"} from KSh 0 ${since.replace(/^from /, "")}`;
    }
  }
  if (changeNode) changeNode.dataset.direction = direction;
  if (textNode) textNode.textContent = text;
  const state = direction === "up" ? "growing" : direction === "down" ? "declining" : "active";
  card.dataset.nwState = state;
  if (statusNode) {
    statusNode.textContent = { growing: "Growing", declining: "Declining", active: "Steady" }[state];
    statusNode.hidden = direction === "none";
  }
}

function setMetricTrend(card, currentValue, previousValue) {
  if (!card) return;
  const current = Number(currentValue);
  const previous = Number(previousValue);
  const trend = !Number.isFinite(current) || !Number.isFinite(previous) || current === previous
    ? "unchanged"
    : current > previous ? "increase" : "decrease";
  card.dataset.trend = trend;
}

// Writes a dashboard KPI amount and records its length so the CSS can shrink long amounts on narrow cards.
function setKpiAmount(card, text) {
  const node = card?.querySelector("[data-kpi-value]");
  if (!node) return;
  node.textContent = text;
  node.dataset.size = text.length >= 14 ? "xs" : text.length >= 12 ? "sm" : "md";
}

function setKpiTrend(card, currentValue, previousValue, { lowerIsBetter = false } = {}) {
  const trend = card?.querySelector("[data-kpi-trend]");
  const value = trend?.querySelector("[data-kpi-trend-value]");
  const arrow = trend?.querySelector(".kpi-trend-arrow");
  if (!trend || !value) return;
  const current = Number(currentValue);
  const previous = Number(previousValue);
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    trend.dataset.direction = "none";
    trend.dataset.tone = "neutral";
    value.textContent = current === 0 && previous === 0 ? "0.0%" : "New";
    if (arrow) arrow.textContent = "";
    return;
  }
  const difference = current - previous;
  const percent = difference / Math.abs(previous) * 100;
  trend.dataset.direction = difference > 0 ? "up" : difference < 0 ? "down" : "flat";
  // Colour says good or bad: more income or savings is good, spending less is good.
  trend.dataset.tone = difference === 0 ? "neutral" : (difference > 0) !== lowerIsBetter ? "good" : "bad";
  value.textContent = `${difference > 0 ? "+" : ""}${percent.toFixed(1)}%`;
  if (arrow) arrow.textContent = difference > 0 ? "↑" : difference < 0 ? "↓" : "–";
}

function updateDashboardPowerUpSummary() {
  const data = getPowerUpData();
  const currentMonth = monthKey();
  // The dashboard shows this month's income outlook so planned payments are
  // visible immediately; past periods and recent activity use received income.
  const actualIncome = incomeOutlookForMonth(data.incomes, currentMonth);
  const actualSpending = actualSpendingForMonth(data.spending, currentMonth);
  const cashAfterSpending = actualIncome - actualSpending;
  const [currentYear, currentMonthNumber] = currentMonth.split("-").map(Number);
  const previousMonth = monthKey(new Date(currentYear, currentMonthNumber - 2, 1, 12));
  const previousIncome = incomeOutlookForMonth(data.incomes, previousMonth);
  const previousSpending = actualSpendingForMonth(data.spending, previousMonth);
  const previousSavings = previousIncome - previousSpending;
  const incomeCard = document.querySelector(".income-card");
  const savingsCard = document.querySelector(".savings-card");
  const spendingCard = document.querySelector(".spending-card");

  if (incomeCard) {
    const planned = incomeForecastForMonth(data.incomes, currentMonth) > 0;
    const incomeLabel = incomeCard.querySelector("[data-metric-label]");
    if (incomeLabel) incomeLabel.innerHTML = planned ? `Income<small class="kpi-name-note">+ planned</small>` : "Income";
    incomeCard.title = planned ? "Income received this month plus pay you expect before the month ends" : "";
    setKpiAmount(incomeCard, formatCompactKpiCurrency(actualIncome));
    setKpiTrend(incomeCard, actualIncome, previousIncome);
  }

  if (savingsCard) {
    setKpiAmount(savingsCard, `${cashAfterSpending < 0 ? "−" : ""}${formatCompactKpiCurrency(Math.abs(cashAfterSpending))}`);
    setKpiTrend(savingsCard, cashAfterSpending, previousSavings);
    savingsCard.dataset.cashflow = cashAfterSpending < 0 ? "deficit" : "within-income";
  }

  if (spendingCard) {
    spendingCard.dataset.cashflow = cashAfterSpending < 0 ? "deficit" : "within-income";
    setKpiAmount(spendingCard, formatCompactKpiCurrency(actualSpending));
    setKpiTrend(spendingCard, actualSpending, previousSpending, { lowerIsBetter: true });
  }

  updateDashboardCashflowChart();
  updateDashboardRecentActivity();
}

function updateDashboardRecentActivity() {
  const list = document.querySelector("[data-dashboard-recent-activity]");
  if (!list) return;
  const data = getPowerUpData();
  const activityDate = value => {
    const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})/);
    return match && Number.isFinite(Date.parse(`${match[1]}T12:00:00`)) ? match[1] : "";
  };
  const entries = [
    ...data.incomes.map(item => {
      const received = String(item.status || "").toLowerCase() === "received" || (!item.status && Boolean(item.date));
      const date = received
        ? activityDate(item.date || item.expectedDate)
        : activityDate(item.expectedDate || incomeAnchorDate(item));
      return {
        id: item.id, kind: "income", incomeStatus: received ? "received" : "expected",
        name: item.name || "Income", category: item.category || "Income",
        recordedAt: item.recordedAt || item.createdAt || item.timestamp || item.created_at || "",
        amount: Number(item.amount || 0), date
      };
    }),
    ...data.spending.map(item => ({
      id: item.id, kind: "spending", name: item.name || "Expense", category: item.category || "Spending", recordedAt: item.recordedAt || item.createdAt || item.timestamp || item.created_at || "",
      amount: Number(item.amount || 0), date: activityDate(item.date) || (/^\d{4}-\d{2}$/.test(item.month || "") ? `${item.month}-01` : "")
    }))
  ].filter(item => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(item.amount) && !(item.kind === "income" && item.incomeStatus === "expected"))
    .sort((a, b) => {
      const sortTime = item => {
        const recordedTime = Date.parse(item.recordedAt);
        if (Number.isFinite(recordedTime)) return recordedTime;
        const idTime = Number(String(item.id || "").split("-")[0]);
        if (idTime > 1e12) return idTime;
        return Date.parse(`${item.date}T12:00:00`);
      };
      return sortTime(b) - sortTime(a);
    })
    .slice(0, 5);
  if (!entries.length) {
    list.innerHTML = `<div class="dashboard-activity-empty"><span aria-hidden="true">⌁</span><div><strong>No activity yet</strong><p>Income you add and expenses you record will show here.</p></div><button type="button" data-jump="Power-Up">Open Power-Up <span aria-hidden="true">›</span></button></div>`;
    return;
  }
  const now = Date.now();
  list.innerHTML = entries.map(item => {
    const idTimestamp = Number(String(item.id || "").split("-")[0]);
    const savedTime = Date.parse(item.recordedAt);
    const recordedTime = Number.isFinite(savedTime) ? savedTime : idTimestamp > 1e12 ? idTimestamp : NaN;
    const age = now - recordedTime;
    const recent = Number.isFinite(recordedTime) && age >= 0 && age <= 48 * 60 * 60 * 1000;
    const displayDate = recent
      ? new Date(recordedTime).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
      : new Date(`${item.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const incoming = item.kind === "income";
    const incomeCategory = incoming ? incomeCategories.find(category => category.label === item.category) : null;
    const spendingIcon = Object.prototype.hasOwnProperty.call(budgetCategoryIcons, item.category)
      ? budgetCategoryIcons[item.category]
      : budgetCategoryIcons.Other;
    const icon = incomeCategory?.icon || (incoming ? incomeCategoryByLabel["Other income"].icon : spendingIcon);
    const categoryLabel = item.category;
    const timeStamp = recent ? new Date(recordedTime).toISOString() : item.date;
    return `<article class="dashboard-activity-row ${incoming ? "is-income" : "is-spending"}"><span class="dashboard-activity-name"><strong>${escapeHTML(item.name)}</strong><small class="dashboard-activity-category"><span class="dashboard-activity-icon" aria-hidden="true">${icon}</span>${escapeHTML(categoryLabel)}</small></span><span class="dashboard-activity-meta"><strong class="dashboard-activity-amount">${incoming ? "+" : "−"}${formatKsh(item.amount)}</strong><time datetime="${timeStamp}">${escapeHTML(displayDate)}</time></span></article>`;
  }).join("");
}

function dashboardCashflowSeries() {
  const data = getPowerUpData();
  // The chart is grouped by calendar month, independent of the user's payday cycle.
  const [year, month] = monthKey().split("-").map(Number);
  const count = dashboardCashflowRange;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(year, month - 1 - (count - index - 1), 1, 12);
    const key = monthKey(date);
    const monthlyIncome = actualIncomeForMonth(data.incomes, key);
    const expenses = actualSpendingForMonth(data.spending, key);
    return {
      date,
      month: date.toLocaleDateString(undefined, { month: "short" }),
      income: monthlyIncome,
      expenses,
      savings: monthlyIncome - expenses
    };
  });
}

function formatCompactKsh(amount) {
  const currencyState = getCurrencyState();
  const currency = displayCurrencies[currencyState.active];
  const converted = Number(amount || 0) / (currencyState.rates[currencyState.active] || 1);
  const compact = new Intl.NumberFormat(currency.locale, { notation: "compact", maximumFractionDigits: 1 }).format(converted);
  return `${currency.symbol} ${compact}`;
}

function updateDashboardCashflowChart() {
  const chart = document.querySelector(".cashflow-chart");
  if (!chart) return;
  const chartPanel = chart.closest(".cashflow-panel");
  const chartWrap = chart.closest(".cashflow-chart-wrap");
  const alternateChart = chartPanel?.querySelector("[data-dashboard-chart-alt]");
  const legend = chartPanel?.querySelector("[data-dashboard-cashflow-legend]");
  const periodControl = chartPanel?.querySelector("[data-dashboard-period-control]");
  const title = chartPanel?.querySelector(".panel-heading h2");
  const viewButtons = chartPanel?.querySelectorAll("[data-dashboard-chart-view]") || [];
  const viewMeta = {
    cashflow: "Cash flow",
    position: "Assets, liabilities & net worth",
    quests: "Quest progress"
  };
  const viewTitle = viewMeta[dashboardChartView] || viewMeta.cashflow;
  if (title) title.textContent = viewTitle;
  viewButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.dashboardChartView === dashboardChartView)));
  if (dashboardChartView !== "cashflow") {
    if (chartWrap) chartWrap.hidden = true;
    if (legend) legend.hidden = true;
    if (periodControl) periodControl.hidden = true;
    if (alternateChart) {
      alternateChart.hidden = false;
      alternateChart.innerHTML = dashboardChartView === "position"
        ? renderDashboardPositionChart()
        : renderDashboardQuestChart();
    }
    return;
  }
  if (chartWrap) chartWrap.hidden = false;
  if (legend) legend.hidden = false;
  if (periodControl) periodControl.hidden = false;
  if (alternateChart) { alternateChart.hidden = true; alternateChart.replaceChildren(); }
  const rangeSelect = document.querySelector("select[data-dashboard-range]");
  if (rangeSelect) rangeSelect.value = String(dashboardCashflowRange);
  const phoneLayout = window.matchMedia("(max-width: 600px)").matches;
  chart.setAttribute("viewBox", phoneLayout ? "0 0 380 260" : "0 0 760 260");
  const grid = chart.querySelector("[data-chart-grid]");
  const seriesLayer = chart.querySelector("[data-chart-series]");
  const barsLayer = chart.querySelector("[data-chart-bars]");
  const labels = chart.querySelector("[data-chart-labels]");
  if (!grid || !seriesLayer || !barsLayer || !labels) return;

  const months = dashboardCashflowSeries();
  const series = [
    { key: "income", label: "Income received", color: "#16a579" },
    { key: "expenses", label: "Expenses recorded", color: "#efa82e" },
    { key: "savings", label: "Net cash flow", color: "#064b38" }
  ];
  const updateLegend = month => series.forEach(item => {
    const itemNode = legend?.querySelector(`[data-cashflow-legend="${item.key}"]`);
    const label = itemNode?.querySelector("[data-cashflow-legend-label]");
    if (label) label.textContent = month
      ? `${month.month} · ${item.label} · ${formatCompactKsh(month[item.key])}`
      : item.label;
    if (itemNode) itemNode.title = month ? `${month.month} ${item.label}: ${formatKsh(month[item.key])}` : item.label;
  });
  const values = months.flatMap(month => series.map(item => month[item.key]));
  const hasTransactions = months.some(month => month.income !== 0 || month.expenses !== 0);
  if (!hasTransactions) {
    updateLegend(null);
    grid.replaceChildren();
    seriesLayer.innerHTML = '<text class="cashflow-empty-label" x="50%" y="48%" text-anchor="middle">Add income and expenses to see your cash flow.</text>';
    barsLayer.replaceChildren();
    labels.replaceChildren();
    chart.setAttribute("aria-label", "No received income or recorded expenses in this period. Record transactions to see actual cash flow.");
    return;
  }
  updateLegend([...months].reverse().find(month => month.income !== 0 || month.expenses !== 0) || months.at(-1));
  const rawMinimum = Math.min(...values);
  const rawMaximum = Math.max(...values);
  const dataRange = rawMaximum - rawMinimum;
  const padding = dataRange > 0 ? dataRange * .08 : Math.max(Math.abs(rawMaximum) * .08, 1);
  const minimum = rawMinimum - padding;
  const maximum = rawMaximum + padding;
  const range = maximum - minimum;
  const xStart = phoneLayout ? 68 : 76;
  const xEnd = phoneLayout ? 370 : 744;
  const yStart = 18;
  const yEnd = 211;
  const x = index => xStart + (xEnd - xStart) * index / (months.length - 1);
  const y = value => yEnd - ((value - minimum) / range) * (yEnd - yStart);
  const tickValues = Array.from({ length: 3 }, (_, index) => maximum - range * index / 2);

  grid.innerHTML = tickValues.map(value => {
    const position = y(value);
    return `<line class="cashflow-gridline" x1="${xStart}" y1="${position}" x2="${xEnd}" y2="${position}"/><text class="cashflow-axis-label" x="${xStart - 10}" y="${position + 4}" text-anchor="end">${formatCompactKsh(value)}</text>`;
  }).join("");
  labels.innerHTML = months.map((month, index) => `<text class="cashflow-month-label" x="${x(index)}" y="${yEnd + 25}" text-anchor="middle">${month.month}</text>`).join("");

  seriesLayer.innerHTML = series.map(item => {
    const points = months.map((month, index) => [x(index), y(month[item.key])]);
    const path = points.reduce((commands, point, index) => {
      if (index === 0) return `M${point[0]},${point[1]}`;
      const previous = points[index - 1];
      const before = points[Math.max(0, index - 2)];
      const after = points[Math.min(points.length - 1, index + 1)];
      const control1 = [previous[0] + (point[0] - before[0]) / 6, previous[1] + (point[1] - before[1]) / 6];
      const control2 = [point[0] - (after[0] - previous[0]) / 6, point[1] - (after[1] - previous[1]) / 6];
      return `${commands} C${control1[0]},${control1[1]} ${control2[0]},${control2[1]} ${point[0]},${point[1]}`;
    }, "");
    const area = `${path} L${x(months.length - 1)},${yEnd} L${x(0)},${yEnd} Z`;
    const dots = months.map((month, index) => `<circle class="cashflow-point ${item.key}" cx="${x(index)}" cy="${y(month[item.key])}" r="4"><title>${month.month}: ${item.label} ${formatKsh(month[item.key])}</title></circle>`).join("");
    return `<path class="cashflow-area ${item.key}" d="${area}" fill="${item.color}"/><path class="cashflow-line ${item.key}" d="${path}" stroke="${item.color}"/>${dots}`;
  }).join("");
  const zeroY = y(0);
  barsLayer.innerHTML = months.map((month, monthIndex) => series.map((item, seriesIndex) => {
    const valueY = y(month[item.key]);
    const barY = Math.min(zeroY, valueY);
    const rawHeight = Math.abs(valueY - zeroY);
    const height = month[item.key] === 0 ? 1 : Math.max(3, rawHeight);
    const barWidth = phoneLayout ? 5 : 10;
    const barX = x(monthIndex) + (seriesIndex - 1) * (phoneLayout ? 7 : 14) - barWidth / 2;
    return `<rect class="cashflow-bar ${item.key}" x="${barX}" y="${barY}" width="${barWidth}" height="${height}" rx="2"><title>${month.month}: ${item.label} ${formatKsh(month[item.key])}</title></rect>`;
  }).join("")).join("");
  chart.setAttribute("aria-label", `Income received, expenses recorded, and net cash flow over the last ${months.length} months. Net cash flow is income minus expenses, calculated from monthly transaction totals.`);
}

function renderDashboardPositionChart() {
  const totals = getInventoryTotals();
  const maximum = Math.max(totals.assets, totals.liabilities, Math.abs(totals.netWorth), 1);
  const rows = [
    { label: "Assets", value: totals.assets, kind: "assets" },
    { label: "Liabilities", value: totals.liabilities, kind: "liabilities" },
    { label: "Net worth", value: totals.netWorth, kind: totals.netWorth < 0 ? "negative" : "net-worth" }
  ];
  return `<div class="dashboard-balance-chart" role="img" aria-label="Current financial position: assets ${formatKsh(totals.assets)}, liabilities ${formatKsh(totals.liabilities)}, net worth ${formatKsh(totals.netWorth)}">${rows.map(row => {
    const width = Math.max(0, Math.min(100, Math.abs(row.value) / maximum * 100));
    return `<div class="dashboard-balance-row"><div><strong>${row.label}</strong><b>${formatKsh(row.value)}</b></div><div class="dashboard-balance-track"><span class="${row.kind}" style="width:${width.toFixed(1)}%"></span></div></div>`;
  }).join("")}<button type="button" data-jump="Inventory">Review assets and liabilities <span aria-hidden="true">›</span></button></div>`;
}

function renderDashboardQuestChart() {
  const quests = getQuests().filter(quest => Number(quest.target) > 0);
  if (!quests.length) return `<div class="dashboard-chart-empty"><strong>No quest targets yet</strong><span>Set a target to see your progress here.</span><button type="button" data-jump="Quests">Set a quest <span aria-hidden="true">›</span></button></div>`;
  const rows = quests.map(quest => {
    const progress = questProgress(quest);
    return `<div class="dashboard-quest-row"><div><strong>${escapeHTML(quest.name || "Savings quest")}</strong><span>${progress}%</span></div><div class="dashboard-quest-track" role="progressbar" aria-label="${escapeHTML(quest.name || "Savings quest")} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><i style="width:${progress}%"></i></div></div>`;
  }).join("");
  return `<div class="dashboard-quest-chart">${rows}<button type="button" data-jump="Quests">Manage quests <span aria-hidden="true">›</span></button></div>`;
}

function openTransferDialog() {
  const accounts = getInventoryEntries().filter(item => item.type === "asset");
  if (accounts.length < 2) {
    showToast("Add at least two asset accounts in Inventory to record a transfer.");
    showPage("Inventory");
    return;
  }
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  const options = accounts.map(item => `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)} · ${formatKsh(item.amount)}</option>`).join("");
  dialog.innerHTML = `<form method="dialog" class="inventory-form" data-transfer-form><div class="inventory-dialog-heading"><div><span class="section-kicker">MOVE BETWEEN ACCOUNTS</span><h2>Record a transfer</h2><p>This changes account balances without counting as income or spending.</p></div><button type="button" class="inventory-dialog-close" aria-label="Close">×</button></div><div class="inventory-form-fields"><label class="inventory-form-field"><span>From account</span><select name="from" required>${options}</select></label><label class="inventory-form-field"><span>To account</span><select name="to" required>${options}</select></label><label class="inventory-form-field"><span>Amount (KSh)</span><input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required></label></div><div class="inventory-dialog-actions"><button type="button" class="inventory-cancel" data-transfer-cancel>Cancel</button><button type="submit" class="inventory-submit">Save transfer</button></div></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("[data-transfer-form]");
  form.elements.to.selectedIndex = Math.min(1, accounts.length - 1);
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", () => requestDialogClose(dialog));
  guardFormDialog(dialog);
  dialog.querySelector("[data-transfer-cancel]").addEventListener("click", () => dialog.close());
  form.addEventListener("submit", event => {
    event.preventDefault();
    const from = accounts.find(item => item.id === form.elements.from.value);
    const to = accounts.find(item => item.id === form.elements.to.value);
    const amount = Number(form.elements.amount.value);
    if (!from || !to || from.id === to.id) { showToast("Choose two different accounts."); return; }
    if (!Number.isFinite(amount) || amount <= 0 || amount > Number(from.amount)) { showToast("Enter an amount up to the available balance."); return; }
    const entries = getInventoryEntries().map(item => item.id === from.id
      ? { ...item, amount: Number(item.amount) - amount }
      : item.id === to.id ? { ...item, amount: Number(item.amount) + amount } : item);
    try {
      saveInventoryEntries(entries);
      recordSecurityAudit("Recorded an asset transfer");
      dialog.close();
      refreshFinancialPage();
      showToast("Transfer recorded. Your total net worth is unchanged.");
    } catch { showToast("Couldn’t save the transfer. Please try again."); }
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
}

window.matchMedia("(max-width: 600px)").addEventListener?.("change", updateDashboardCashflowChart);

// Refresh the visible financial page after one of its saved records changes.
function reportMonthLabel() {
  if (getReportPeriod() === "Year to date") return "YTD";
  const cycle = getReportCycleBounds();
  const start = new Date(`${cycle.start}T12:00:00`);
  const end = new Date(`${cycle.end}T12:00:00`);
  end.setDate(end.getDate() - 1);
  const format = date => date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${format(start)}–${format(end)}`;
}

function refreshFinancialPage() {
  if (crumb.textContent === "Dashboard") {
    content.innerHTML = dashboardMarkup;
    updateDashboardWelcome();
    updateDashboardInventorySummary();
    updateDashboardPowerUpSummary();
    updateDashboardQuests();
  } else if (crumb.textContent === "Power-Up") {
    content.innerHTML = renderPowerUpPage();
    updateDashboardPowerUpSummary();
  } else if (crumb.textContent === "Quests") {
    content.innerHTML = renderQuestsPage();
  }
}

// Dialog builders collect or edit financial records without leaving the current page.
function openInventoryDialog(action, editId = null) {
  const editing = editId ? getInventoryEntries().find(item => item.id === editId) : null;
  const editingLinkedQuestId = editing?.questId || "";
  const otherLinkedQuestIds = new Set(getInventoryEntries()
    .filter(item => item.id !== editing?.id && item.questId)
    .map(item => item.questId));
  const availableAssetQuests = getQuests().filter(quest => quest.id === editingLinkedQuestId || !otherLinkedQuestIds.has(quest.id));
  const fixedType = action === "add-asset"
    ? "asset"
    : action === "add-liability"
      ? "liability"
      : null;
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";

  const typeField = fixedType
    ? `<input type="hidden" name="type" value="${fixedType}">
       <div class="inventory-form-field">
         <span>Type</span>
         <strong>${fixedType === "asset" ? "Asset" : "Liability"}</strong>
       </div>`
    : `<label class="inventory-form-field">
         <span>Type</span>
         <select name="type" id="inventory-entry-type">
           <option value="asset">Asset</option>
           <option value="liability">Liability</option>
         </select>
       </label>`;

  dialog.innerHTML = `
    <form class="inventory-form">
      <header class="inventory-dialog-heading">
        <div>
          <span class="section-kicker">YOUR BALANCE SHEET</span>
          <h2>${editing ? "Edit inventory item" : "Add an inventory item"}</h2>
        </div>
        <button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button>
      </header>
      <div class="inventory-form-fields">
        ${typeField}
        <label class="inventory-form-field">
          <span>Name</span>
          <input name="name" type="text" maxlength="60" placeholder="e.g. Main savings account" required>
        </label>
        <label class="inventory-form-field">
          <span>Category</span>
          <span class="income-category-select-wrap inventory-category-select-wrap"><span class="income-category-select-icon inventory-category-select-icon" aria-hidden="true"></span><select name="category" id="inventory-entry-category" data-dd-icons="inventory" required></select></span>
        </label>
        <div class="inventory-form-fields mobile-money-fields" hidden>
          <label class="inventory-form-field"><span>Mobile account type</span><select name="mobileType"><option>Mobile wallet</option><option>Till</option><option>Paybill</option></select></label>
          <label class="inventory-form-field"><span>Phone, Till or Paybill number <small>Optional</small></span><input name="mobileReference" type="text" maxlength="60" placeholder="e.g. 07xx xxx xxx or 123456"></label>
        </div>
        <label class="inventory-form-field">
          <span id="inventory-amount-label">Current balance (KSh)</span>
          <input name="amount" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0" required>
        </label>
        <label class="inventory-form-field withdrawal-field" hidden>
          <span>Withdrawal amount (KSh)</span>
          <input name="withdrawalAmount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0">
        </label>
        <div class="inventory-form-fields asset-fields">
          <div class="liability-rate-row">
            <label class="inventory-form-field"><span>Expected annual return (% gross)</span><input name="grossRate" type="number" min="0" step="0.01" inputmode="decimal" placeholder="e.g. 11.5"></label>
            <label class="inventory-form-field"><span>Tax treatment</span><select name="taxTreatment"><option value="taxable">15% withholding on withdrawal</option><option value="exempt">No withholding on withdrawal</option></select></label>
          </div>
          <div class="liability-rate-row">
            <label class="inventory-form-field"><span>Compounding</span><select name="compounding">${compoundingFrequencies.map(item => `<option>${item}</option>`).join("")}</select></label>
            <label class="inventory-form-field"><span>Liquidity tier</span><select name="liquidity">${liquidityTiers.map(item => `<option>${item}</option>`).join("")}</select></label>
          </div>
          <small class="liability-hint asset-net-hint">Optional. Add an annual gross return for estimated daily growth. Growth accrues once per day using the selected compounding method; withholding is estimated on the earnings portion when you record a withdrawal.</small>
        </div>
        <div class="inventory-form-fields liability-fields" hidden>
          <label class="inventory-form-field"><span>Lender / type</span><select name="lenderType">${lenderTypes.map(type => `<option>${type}</option>`).join("")}</select></label>
          <div class="liability-rate-row">
            <label class="inventory-form-field"><span>Interest rate (%)</span><input name="interestRate" type="number" min="0" step="0.01" inputmode="decimal" placeholder="e.g. 14"></label>
            <label class="inventory-form-field"><span>Rate type</span><select name="rateType">${interestRateTypes.map(type => `<option>${type}</option>`).join("")}</select></label>
          </div>
          <label class="inventory-form-field"><span>Minimum monthly installment (KSh)</span><input name="minInstallment" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0"></label>
          <div class="liability-rate-row">
            <label class="inventory-form-field"><span>Months remaining</span><input name="tenureMonths" type="number" min="0" step="1" inputmode="numeric" placeholder="e.g. 18"></label>
            <label class="inventory-form-field"><span>Or target payoff date</span><input name="payoffDate" type="date"></label>
          </div>
          <small class="liability-hint">Enter months remaining or a payoff date; the other is worked out for you.</small>
        </div>
        <div class="asset-quest-link inventory-quest-link">
          <label><input type="checkbox" name="linkQuest" ${editingLinkedQuestId ? "checked" : ""}> <span data-quest-link-label>Link this ${editing?.type === "liability" ? "liability" : "asset"} to a quest</span></label>
          <select name="questId" ${editingLinkedQuestId ? "" : "disabled"} aria-label="Choose a quest">
            <option value="">Choose a quest</option>
            ${availableAssetQuests.map(quest => `<option value="${escapeHTML(quest.id)}" ${quest.id === editingLinkedQuestId ? "selected" : ""}>${escapeHTML(quest.name)}</option>`).join("")}
          </select>
          <small data-quest-link-help>When linked, this balance automatically updates that quest’s progress.</small>
        </div>
        <div class="loan-payoff-preview" data-loan-payoff-preview hidden aria-live="polite"></div>
        <label class="inventory-form-field">
          <span>Notes <small>Optional</small></span>
          <textarea name="notes" rows="3" maxlength="500" placeholder="Add a note about this item"></textarea>
        </label>
      </div>
      <footer class="inventory-dialog-actions">
        <button class="inventory-cancel" type="button">Cancel</button>
        <button class="inventory-submit" type="submit">${editing ? "Save changes" : "Save item"}</button>
      </footer>
    </form>`;

  document.body.append(dialog);
  const form = dialog.querySelector(".inventory-form");
  const typeSelect = dialog.querySelector("#inventory-entry-type");
  const categorySelect = dialog.querySelector("#inventory-entry-category");
  const categoryIconPreview = dialog.querySelector(".inventory-category-select-icon");
  let activeCategoryOptions = [];
  const syncInventoryCategoryIcon = () => {
    const selectedCategory = activeCategoryOptions.find(category => category.name === categorySelect.value);
    categoryIconPreview.textContent = selectedCategory?.icon || "◇";
  };
  const linkQuestToggle = form.elements.linkQuest;
  const questSelect = form.elements.questId;
  linkQuestToggle?.addEventListener("change", () => {
    questSelect.disabled = !linkQuestToggle.checked;
  });
  const refreshQuestLinkCopy = () => {
    const type = fixedType || typeSelect?.value || editing?.type || "asset";
    dialog.querySelector("[data-quest-link-label]").textContent = `Link this ${type} to a quest`;
    dialog.querySelector("[data-quest-link-help]").textContent = type === "liability"
      ? "When linked, the outstanding balance automatically updates that quest’s progress."
      : "When linked, the asset balance automatically updates that quest’s progress.";
  };

  function refreshLoanPayoffPreview() {
    const preview = dialog.querySelector("[data-loan-payoff-preview]");
    if (!preview) return;
    const amount = Number(form.elements.amount.value);
    const rateRaw = String(form.elements.interestRate.value || "").trim();
    const dateValue = String(form.elements.payoffDate.value || "");
    const monthsRaw = String(form.elements.tenureMonths.value || "").trim();
    const months = monthsRaw ? Number(monthsRaw) : dateValue ? monthsUntil(dateValue) : null;
    const estimate = rateRaw && months ? loanPayoffEstimate(amount, {
      interestRate: Number(rateRaw),
      rateType: form.elements.rateType.value
    }, months) : null;
    preview.hidden = !estimate || typeSelect?.value === "asset";
    if (!estimate) {
      preview.innerHTML = "";
      return;
    }
    const faster = months > 1 ? loanPayoffEstimate(amount, {
      interestRate: Number(rateRaw),
      rateType: form.elements.rateType.value
    }, months - 1) : null;
    preview.innerHTML = `<div><small>ESTIMATED INTEREST OVER ${estimate.months} MONTHS</small><strong>${formatKsh(estimate.totalInterest)}</strong></div><div><small>PAYMENT NEEDED EACH MONTH</small><strong>${formatKsh(estimate.monthlyPayment)}</strong></div><div><small>ESTIMATED SAVING IF PAID 1 MONTH SOONER</small><strong>${faster ? formatKsh(Math.max(0, estimate.totalInterest - faster.totalInterest)) : "Already 1 month"}</strong></div><p>Estimate uses the current balance and rate. Actual lender calculations, fees and payment timing may differ.</p>`;
  }

  ["amount", "interestRate", "rateType", "tenureMonths", "payoffDate"].forEach(name => {
    form.elements[name]?.addEventListener("input", refreshLoanPayoffPreview);
    form.elements[name]?.addEventListener("change", refreshLoanPayoffPreview);
  });

  function applyAssetDefaults() {
    const defaults = assetCategoryDefaults[categorySelect.value];
    if (!defaults) return;
    form.elements.compounding.value = defaults.compounding;
    form.elements.liquidity.value = defaults.liquidity;
  }

  function refreshAssetTaxTreatment() {
    const taxSelect = form.elements.taxTreatment;
    const taxLabel = taxSelect?.closest("label")?.querySelector("span");
    if (!taxSelect) return;
    if (["SACCO deposits", "SACCO shares", "SACCO deposits & shares"].includes(categorySelect.value)) {
      taxSelect.innerHTML = '<option value="sacco-shares">10% withholding on withdrawal</option>';
      taxSelect.value = "sacco-shares";
      taxSelect.disabled = true;
      if (taxLabel) taxLabel.textContent = "Tax on SACCO returns";
      return;
    }
    if (["Infrastructure Bonds", "Treasury Bonds", "Treasury Bills"].includes(categorySelect.value)) {
      const infrastructureBond = categorySelect.value === "Infrastructure Bonds";
      taxSelect.innerHTML = infrastructureBond
        ? '<option value="exempt">Infrastructure Bonds (no withholding)</option>'
        : '<option value="taxable">Treasury security (15% withholding on withdrawal)</option>';
      taxSelect.value = infrastructureBond ? "exempt" : "taxable";
      taxSelect.disabled = true;
      if (taxLabel) taxLabel.textContent = "Tax treatment";
      return;
    }
    const wasSpecialTax = taxSelect.value === "sacco-shares" || taxSelect.disabled;
    taxSelect.disabled = false;
    taxSelect.innerHTML = '<option value="taxable">15% withholding on withdrawal</option><option value="exempt">No withholding on withdrawal</option>';
    if (wasSpecialTax || !["taxable", "exempt"].includes(taxSelect.value)) taxSelect.value = "taxable";
    if (taxLabel) taxLabel.textContent = "Tax treatment";
  }

  function refreshCategories() {
    // The type is a <select> on "Add an account" but a hidden input on
    // "Add asset" / "Add liability", so read it from whichever exists.
    const entryType = fixedType || typeSelect?.value || "asset";
    const categories = entryType === "liability"
      ? liabilityCategories
      : [...assetCategories];
    const legacyAssetCategory = editing?.type === "asset" && ["SACCO deposits & shares", "Bonds & equities", "Bonds"].includes(editing.category)
      ? editing.category
      : "";
    if (legacyAssetCategory && !categories.some(category => category.name === legacyAssetCategory)) {
      const afterCategory = legacyAssetCategory === "SACCO deposits & shares" ? "SACCO deposits" : legacyAssetCategory === "Bonds" ? "Treasury Bonds" : "Equities";
      categories.splice(assetCategories.findIndex(category => category.name === afterCategory) + 1, 0, {
        name: legacyAssetCategory,
        icon: legacyAssetCategory === "Bonds & equities" ? "▲" : legacyAssetCategory === "Bonds" ? "▤" : "◈"
      });
    }
    activeCategoryOptions = categories;
    categorySelect.innerHTML = categories
      .map(category => `<option value="${category.name}">${category.name}</option>`)
      .join("");
    syncInventoryCategoryIcon();
    dialog.querySelector(".mobile-money-fields").hidden = categorySelect.value !== "Mobile money";
    const isLiability = entryType === "liability";
    refreshQuestLinkCopy();
    dialog.querySelector(".liability-fields").hidden = !isLiability;
    dialog.querySelector(".asset-fields").hidden = isLiability;
    const withdrawalField = dialog.querySelector(".withdrawal-field");
    const withdrawalInput = form.elements.withdrawalAmount;
    const supportsWithdrawal = editing?.type === "asset" && Boolean(editing.returns);
    withdrawalField.hidden = !supportsWithdrawal;
    if (withdrawalInput) withdrawalInput.required = false;
    if (supportsWithdrawal) form.elements.amount.readOnly = true;
    if (!isLiability) refreshAssetTaxTreatment();
    applyAssetDefaults();
    dialog.querySelector("#inventory-amount-label").textContent = isLiability ? "Current outstanding principal (KSh)" : "Current balance (KSh)";
    dialog.querySelector("h2").textContent = editing ? "Edit " + (isLiability ? "liability" : "asset") : isLiability ? "Add a liability" : "Add an inventory item";
    refreshLoanPayoffPreview();
  }

  refreshCategories();
  if (editing) {
    form.elements.type.value = editing.type;
    refreshCategories();
    form.elements.name.value = editing.name || "";
    form.elements.category.value = editing.category || "";
    syncInventoryCategoryIcon();
    refreshAssetTaxTreatment();
    form.elements.amount.value = editing.amount ?? "";
    form.elements.mobileType.value = editing.mobileType || "Mobile wallet";
    form.elements.mobileReference.value = editing.mobileReference || "";
    form.elements.notes.value = editing.notes || "";
    if (editing.loan) {
      form.elements.lenderType.value = editing.loan.lenderType || lenderTypes[0];
      form.elements.interestRate.value = editing.loan.interestRate ?? "";
      form.elements.rateType.value = editing.loan.rateType || interestRateTypes[0];
      form.elements.minInstallment.value = editing.loan.minInstallment ?? "";
      form.elements.tenureMonths.value = editing.loan.tenureMonths ?? "";
      form.elements.payoffDate.value = editing.loan.payoffDate || "";
    }
    if (editing.returns) {
      form.elements.withdrawalAmount.value = "";
      form.elements.grossRate.value = editing.returns.grossRate ?? "";
      if (!["SACCO deposits", "SACCO shares", "SACCO deposits & shares", "Infrastructure Bonds", "Treasury Bonds", "Treasury Bills"].includes(editing.category)) {
        form.elements.taxTreatment.value = editing.returns.taxFree ? "exempt" : "taxable";
      }
      form.elements.compounding.value = editing.returns.compounding || compoundingFrequencies[0];
      form.elements.liquidity.value = editing.returns.liquidity || liquidityTiers[0];
    }
  }
  typeSelect?.addEventListener("change", refreshCategories);
  categorySelect.addEventListener("change", () => {
    syncInventoryCategoryIcon();
    dialog.querySelector(".mobile-money-fields").hidden = categorySelect.value !== "Mobile money";
    applyAssetDefaults();
    refreshAssetTaxTreatment();
  });
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", () => requestDialogClose(dialog));
  dialog.querySelector(".inventory-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) requestDialogClose(dialog);
  });
  guardFormDialog(dialog);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const formData = new FormData(form);
    const amount = Number(formData.get("amount"));
    const name = String(formData.get("name") || "").trim();
    const withdrawalRaw = String(formData.get("withdrawalAmount") || "").trim();
    const withdrawalAmount = withdrawalRaw === "" ? 0 : Number(withdrawalRaw);

    if (!name) {
      showToast("Enter a name for this item.");
      form.elements.name.focus();
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      showToast("Enter a valid amount of zero or more.");
      form.elements.amount.focus();
      return;
    }
    if (withdrawalRaw !== "" && (!Number.isFinite(withdrawalAmount) || withdrawalAmount <= 0 || withdrawalAmount > Number(editing?.amount || 0))) {
      showToast("Enter a withdrawal between zero and the current asset balance.");
      return;
    }

    const entryType = String(formData.get("type"));
    let loan = null;
    if (entryType === "liability") {
      const rateRaw = String(formData.get("interestRate") || "").trim();
      const installmentRaw = String(formData.get("minInstallment") || "").trim();
      const monthsRaw = String(formData.get("tenureMonths") || "").trim();
      let payoffDate = String(formData.get("payoffDate") || "");
      let tenureMonths = monthsRaw === "" ? null : Math.round(Number(monthsRaw));
      const interestRate = rateRaw === "" ? null : Number(rateRaw);
      const minInstallment = installmentRaw === "" ? null : Number(installmentRaw);
      if ([interestRate, minInstallment, tenureMonths].some(value => value !== null && (!Number.isFinite(value) || value < 0))) {
        showToast("Interest, installment and months must be zero or more.");
        return;
      }
      if (payoffDate && payoffDate <= localDateValue()) {
        showToast("Choose a payoff date in the future.");
        return;
      }
      if (tenureMonths === null && payoffDate) tenureMonths = monthsUntil(payoffDate);
      else if (tenureMonths !== null && !payoffDate && tenureMonths > 0) payoffDate = addMonthsToToday(tenureMonths);
      loan = {
        lenderType: String(formData.get("lenderType") || "Other"),
        interestRate,
        rateType: String(formData.get("rateType") || interestRateTypes[0]),
        minInstallment,
        tenureMonths,
        payoffDate,
        interestThroughDate: editing?.loan?.interestThroughDate || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`,
        interestMonth: editing?.loan?.interestMonth || monthKey(new Date()),
        interestAccruedThisMonth: editing?.loan?.interestAccruedThisMonth || 0,
        interestBasis: editing?.loan?.interestBasis ?? amount
      };
    }

    let returns = null;
    if (entryType === "asset") {
      const grossRaw = String(formData.get("grossRate") || "").trim();
      const grossRate = grossRaw === "" ? null : Number(grossRaw);
      if (grossRate !== null && (!Number.isFinite(grossRate) || grossRate < 0 || grossRate > 100)) {
        showToast("Expected return must be between 0% and 100%.");
        return;
      }
      if (grossRate !== null) {
        const category = String(formData.get("category"));
        const saccoReturn = ["SACCO deposits", "SACCO shares", "SACCO deposits & shares"].includes(category);
        const infrastructureBond = category === "Infrastructure Bonds";
        const treasurySecurity = ["Treasury Bonds", "Treasury Bills"].includes(category);
        const taxFree = infrastructureBond || (!saccoReturn && !treasurySecurity && formData.get("taxTreatment") === "exempt");
        returns = {
          grossRate,
          taxFree,
          withholdingRate: saccoReturn ? SACCO_WITHHOLDING_TAX : taxFree ? 0 : WITHHOLDING_TAX,
          compounding: String(formData.get("compounding") || compoundingFrequencies[0]),
          liquidity: String(formData.get("liquidity") || liquidityTiers[0])
        };
      }
    }

    if (formData.get("linkQuest") && !availableAssetQuests.some(quest => quest.id === String(formData.get("questId") || ""))) {
      showToast("Choose a quest to link, or turn off the link toggle.");
      return;
    }

    const entries = getInventoryEntries();
    let savedAmount = amount;
    let growthBasis = editing ? Number(editing.growthBasis ?? editing.amount) + amount - Number(editing.amount) : amount;
    let withdrawalTax = 0;
    if (editing?.type === "asset" && editing.returns && withdrawalAmount > 0) {
      const priorBalance = Number(editing.amount || 0);
      const priorBasis = Math.max(0, Number(editing.growthBasis ?? priorBalance));
      const gainRatio = priorBalance > 0 ? Math.max(0, (priorBalance - priorBasis) / priorBalance) : 0;
      const taxableGain = withdrawalAmount * gainRatio;
      withdrawalTax = taxableGain * assetWithholdingRate(editing);
      savedAmount = Math.max(0, Math.round((priorBalance - withdrawalAmount) * 100) / 100);
      growthBasis = Math.max(0, Math.round((priorBasis - withdrawalAmount * (1 - gainRatio)) * 100) / 100);
    }
    const updatedEntry = {
      id: editing?.id || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      type: entryType,
      name,
      category: String(formData.get("category")),
      amount: savedAmount,
      mobileType: String(formData.get("category") === "Mobile money" ? formData.get("mobileType") || "Mobile wallet" : ""),
      mobileReference: String(formData.get("category") === "Mobile money" ? formData.get("mobileReference") || "" : "").trim(),
      notes: String(formData.get("notes") || "").trim(),
      ...(entryType === "asset" ? {
        growthThroughDate: editing?.growthThroughDate || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`,
        growthBasis
      } : {}),
      ...(formData.get("linkQuest") && formData.get("questId") ? { questId: String(formData.get("questId")) } : {}),
      ...(loan ? { loan } : {}),
      ...(returns ? { returns } : {})
    };
    const existingIndex = entries.findIndex(entry => entry.id === updatedEntry.id);
    const wasLiabilityPaidOff = Boolean(editing?.type === "liability" && Number(editing.amount) > 0 && amount === 0);
    if (existingIndex >= 0) entries[existingIndex] = updatedEntry;
    else entries.push(updatedEntry);

    try {
      saveInventoryEntries(entries);
      if (updatedEntry.questId || editing?.questId) syncLinkedInventoryQuests(entries);
    } catch {
      showToast("Couldn’t save this item. Please try again.");
      return;
    }

    if (updatedEntry.type === "liability" || editing?.type === "liability") notifyBudgetRuleSuggestion();

    dialog.close();
    dialog.remove();
    content.innerHTML = renderInventoryPage();
    const debtNoticeEnabled = getStoredSettings().debtNotifications;
    if (wasLiabilityPaidOff) {
      const installment = Number(editing.loan?.minInstallment || 0);
      createInAppNotification({ title: "Liability marked as paid off", body: installment > 0 ? `${name} is now recorded at zero. Its recorded monthly installment is ${formatKsh(installment)}.` : `${name} is now recorded at zero in Inventory.`, page: "Inventory", dedupeKey: `liability-paid:${updatedEntry.id}`, preference: "debtNotifications" });
    }
    showToast(withdrawalAmount > 0
      ? `${formatKsh(withdrawalAmount - withdrawalTax)} withdrawn after ${formatKsh(withdrawalTax)} withholding on earnings.`
      : wasLiabilityPaidOff && debtNoticeEnabled ? `${name} marked paid off. See Notifications for details.` : editing ? `${name} updated.` : `${name} added to your inventory.`);
  });

  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
  window.requestAnimationFrame(() => {
    if (!dialog.open) return;
    const nameInput = form.elements.name;
    nameInput?.focus({ preventScroll: true });
  });
}

function openPowerUpDialog(kind, editId = null, preset = {}) {
  const dataAtOpen = getPowerUpData();
  const targetList = ["income", "received-income"].includes(kind) ? "incomes" : kind === "spending" ? "spending" : "budgets";
  const editing = editId ? dataAtOpen[targetList].find(item => item.id === editId) : null;
  const isReceivedIncome = kind === "received-income";
  const isIncome = kind === "income" || isReceivedIncome;
  const isSpending = kind === "spending";
  const incomeDate = preset.date || editing?.date || editing?.expectedDate || nextPaydayDate();
  const expectedSources = dataAtOpen.incomes.filter(item => item.status !== "received");
  const transactionAccounts = getInventoryEntries().filter(item => item.type === "asset" && ["Bank accounts", "Mobile money", "Cash & savings", "Money market funds", "SACCO deposits"].includes(item.category));
  const amountField = `<label class="inventory-form-field">
          <span data-income-amount-label>${isIncome ? "Amount per month (KSh)" : "Amount (KSh)"}</span>
          <input name="amount" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0" required>
          ${isIncome ? `<small data-salary-net-preview hidden></small>` : ""}
        </label>`;
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  dialog.innerHTML = `
    <form class="inventory-form">
      <header class="inventory-dialog-heading">
        <div>
          <span class="section-kicker">${isIncome ? (isReceivedIncome ? "INCOME RECEIVED" : "EXPECTED INCOME") : isSpending ? "MONEY SPENT" : "MONTHLY PLAN"}</span>
          <h2>${editing ? "Edit " + (isIncome ? "income" : isSpending ? "expense" : "budget line") : isReceivedIncome ? "Record income received" : isIncome ? "Plan an income payment" : isSpending ? "Record an expense" : "Add a budget line"}</h2>
        </div>
        <button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button>
      </header>
      <div class="inventory-form-fields">
        <label class="inventory-form-field">
          <span>${isIncome ? "Source name" : isSpending ? "Expense name" : "Budget name"}</span>
          <input name="name" type="text" maxlength="60" placeholder="${isIncome ? "e.g. Salary, dividend, or interest" : isSpending ? "e.g. Groceries" : "e.g. Rent"}" required>
        </label>
        ${isSpending ? amountField : ""}
        ${isIncome ? `<label class="inventory-form-field">
          <span>Income category</span>
          <span class="income-category-select-wrap"><span class="income-category-select-icon" aria-hidden="true">${incomeCategories[0].icon}</span><select name="category" data-dd-icons="income" required>${incomeCategories.map(category => `<option value="${category.label}">${category.label}</option>`).join("")}</select></span>
        </label>` : isSpending ? `<label class="inventory-form-field">
          <span>Category</span>
          <span class="income-category-select-wrap budget-category-select-wrap"><span class="income-category-select-icon budget-category-select-icon" aria-hidden="true">${budgetCategoryIcons[budgetCategories[0]]}</span><select name="category" data-dd-icons="budget" required><option value="" selected hidden>Choose a category</option>${budgetCategories.map(category => `<option value="${category}">${category}</option>`).join("")}</select></span>
        </label>` : `<label class="inventory-form-field">
          <span>Category</span>
          <span class="income-category-select-wrap budget-category-select-wrap"><span class="income-category-select-icon budget-category-select-icon" aria-hidden="true">${budgetCategoryIcons[budgetCategories[0]]}</span><select name="category" data-dd-icons="budget" required>${budgetCategories.map(category => `<option value="${category}">${category}</option>`).join("")}</select></span>
        </label>`}
        ${isSpending ? `<label class="inventory-form-field">
          <span>Expense date</span>
          <input name="date" type="date" value="${getDefaultSpendingDate()}" required>
        </label>
        <label class="inventory-form-field budget-repeat-field">
          <span>Repeat this expense</span>
          <span class="budget-repeat-control"><input name="recurring" type="checkbox"><span><strong>Repeat monthly</strong><small>Include it in future monthly cash-flow totals. The account balance changes once when saved.</small></span></span>
        </label>` : ""}
        ${isReceivedIncome ? `<label class="inventory-form-field"><span>Match an expected source <small>Optional</small></span><select name="sourceId"><option value="">Unplanned income</option>${expectedSources.map(item => `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)} · ${formatKsh(item.amount)}</option>`).join("")}</select><small>Matching a forecast marks this month’s expected payment as received.</small></label>` : ""}
        ${isIncome ? `<label class="inventory-form-field">
          <span>${isReceivedIncome ? "Date received" : "Expected payment date"}</span>
          <input name="incomeDate" type="date" value="${escapeHTML(incomeDate)}" required>
          <small>${isReceivedIncome ? "This will be counted as actual income in cash-flow history." : "Used to place this payment in the monthly forecast."}</small>
        </label>` : ""}
        ${isReceivedIncome || isSpending ? `<label class="inventory-form-field">
          <span>${isReceivedIncome ? "Deposit into account" : "Paid from account"} <small>Optional</small></span>
          <select name="accountId"><option value="">None</option>${isSpending && !isReceivedIncome ? `<option value="income">Income</option>` : ""}${transactionAccounts.map(item => `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)} · ${formatKsh(item.amount)}</option>`).join("")}</select>
          <small>${isSpending && !isReceivedIncome ? "Pick an account to lower its balance, or Income if you paid from money you received." : transactionAccounts.length ? "Choose an account to update its recorded balance when you save this entry." : "Add a bank, mobile money, or cash account in Inventory to connect this entry to a balance."}</small>
        </label>` : ""}
        ${isSpending ? "" : amountField}
        ${!isSpending && !isReceivedIncome ? `<label class="inventory-form-field budget-repeat-field">
          <span>Repeat this ${isIncome ? "income" : "budget"}</span>
          <span class="budget-repeat-control"><input name="recurring" type="checkbox" checked><span><strong>${isIncome ? "Repeat this income" : "Repeat monthly"}</strong><small>${isIncome ? "Pick how often it arrives below." : "Keep this budget in future months automatically."}</small></span></span>
        </label>${isIncome ? `<label class="inventory-form-field" data-income-frequency-field>
          <span>Payment cadence</span>
          <select name="frequency"><option value="monthly">Monthly</option><option value="quarterly">Quarterly (every 3 months)</option><option value="semiannual">Semi-annually (every 6 months)</option><option value="yearly">Annually (every year)</option><option value="custom">Custom</option></select>
        </label>
        <label class="inventory-form-field" data-income-custom-field hidden>
          <span>Repeat every (months)</span>
          <input name="intervalMonths" type="number" min="1" max="60" step="1" inputmode="numeric" value="2">
        </label>` : ""}` : ""}
        <label class="inventory-form-field">
          <span>Notes <small>Optional</small></span>
          <textarea name="notes" rows="3" maxlength="500" placeholder="Add a note"></textarea>
        </label>
      </div>
      <footer class="inventory-dialog-actions">
        <button class="inventory-cancel" type="button">Cancel</button>
        <button class="inventory-submit" type="submit">${editing ? "Save changes" : "Save " + (isIncome ? "income" : isSpending ? "spending" : "budget")}</button>
      </footer>
    </form>`;

  document.body.append(dialog);
  const form = dialog.querySelector(".inventory-form");
  const incomeCategorySelect = isIncome ? form.querySelector('select[name="category"]') : null;
  const budgetCategorySelect = !isIncome ? form.querySelector('select[name="category"]') : null;
  const incomeRecurrenceToggle = isIncome && !isReceivedIncome ? form.querySelector('input[name="recurring"]') : null;
  const syncIncomeCategoryIcon = () => {
    const icon = incomeCategoryByLabel[incomeCategorySelect?.value] || incomeCategories[0];
    const preview = form.querySelector(".income-category-select-icon");
    if (preview) preview.innerHTML = icon.icon;
  };
  if (editing) {
    form.elements.name.value = editing.name || "";
    if (form.elements.category) form.elements.category.value = editing.category || (isIncome ? incomeCategories[0].label : budgetCategories[0]);
    if (form.elements.date) form.elements.date.value = editing.date || (editing.month ? `${editing.month}-01` : getDefaultSpendingDate());
    if (form.elements.incomeDate) form.elements.incomeDate.value = editing.date || editing.expectedDate || `${editing.startMonth || editing.month || getReportMonth()}-01`;
    if (form.elements.sourceId) form.elements.sourceId.value = editing.sourceId || "";
    if (form.elements.accountId) form.elements.accountId.value = editing.accountId || "";
    form.elements.amount.value = isIncome && ["Salary", "Sacco returns"].includes(editing.category) ? (editing.grossAmount ?? editing.amount ?? "") : (editing.amount ?? "");
    form.elements.notes.value = editing.notes || "";
    if (form.elements.recurring) form.elements.recurring.checked = isSpending ? editing.recurring === true : editing.recurring !== false;
    if (form.elements.frequency) form.elements.frequency.value = incomeFrequency(editing);
    if (form.elements.intervalMonths) form.elements.intervalMonths.value = String(incomeIntervalMonths(editing) > 1 || incomeFrequency(editing) === "custom" ? incomeIntervalMonths(editing) : 2);
  }
  const syncIncomeAmountLabel = () => {
    const label = form.querySelector("[data-income-amount-label]");
    if (label && isIncome) {
      const grossBased = ["Salary", "Sacco returns"].includes(incomeCategorySelect.value);
      if (isReceivedIncome) {
        label.textContent = "Amount received (KSh)";
        return;
      }
      const base = incomeRecurrenceToggle?.checked === false ? "One-time amount" : "Amount per payment";
      label.textContent = `${base} (KSh)${grossBased ? " (gross)" : ""}`;
    }
  };
  const syncSalaryNetPreview = () => {
    if (!isIncome || isReceivedIncome) return;
    const preview = form.querySelector("[data-salary-net-preview]");
    const gross = Number(form.elements.amount.value);
    const category = incomeCategorySelect.value;
    const isSalary = category === "Salary";
    const isSaccoReturn = category === "Sacco returns";
    preview.hidden = !(isSalary || isSaccoReturn) || !Number.isFinite(gross) || gross < 0;
    if ((isSalary || isSaccoReturn) && Number.isFinite(gross) && gross >= 0) {
      const net = isSalary ? computeKenyaPayroll(gross).net : Math.round(gross * 0.9);
      preview.textContent = isSalary
        ? `Estimated take-home (net): ${formatKsh(net)}. Saved for your income plan.`
        : `After 10% withholding: ${formatKsh(net)} net. Saved for your income plan.`;
    }
  };
  if (incomeRecurrenceToggle) {
    syncIncomeAmountLabel();
    incomeRecurrenceToggle.addEventListener("change", () => {
      syncIncomeAmountLabel();
      const cadence = form.querySelector("[data-income-frequency-field]");
      if (cadence) cadence.hidden = !incomeRecurrenceToggle.checked;
    });
    if (!incomeRecurrenceToggle.checked) form.querySelector("[data-income-frequency-field]").hidden = true;
    // "Custom" asks how many months apart the payments are.
    const customField = form.querySelector("[data-income-custom-field]");
    const syncCustomCadence = () => { if (customField) customField.hidden = !(incomeRecurrenceToggle.checked && form.elements.frequency?.value === "custom"); };
    form.elements.frequency?.addEventListener("change", syncCustomCadence);
    incomeRecurrenceToggle.addEventListener("change", syncCustomCadence);
    syncCustomCadence();
  }
  if (incomeCategorySelect) {
    syncIncomeCategoryIcon();
    syncIncomeAmountLabel();
    syncSalaryNetPreview();
    incomeCategorySelect.addEventListener("change", () => {
      syncIncomeCategoryIcon();
      syncIncomeAmountLabel();
      syncSalaryNetPreview();
    });
    form.elements.amount.addEventListener("input", syncSalaryNetPreview);
  }
  if (isReceivedIncome && form.elements.sourceId) {
    form.elements.sourceId.addEventListener("change", () => {
      const source = expectedSources.find(item => item.id === form.elements.sourceId.value);
      if (!source) return;
      form.elements.name.value = source.name || "";
      if (form.elements.category) form.elements.category.value = source.category || incomeCategories[0].label;
      form.elements.amount.value = source.amount ?? "";
      syncIncomeCategoryIcon();
      syncSalaryNetPreview();
    });
    if (preset.sourceId && expectedSources.some(item => item.id === preset.sourceId)) {
      form.elements.sourceId.value = preset.sourceId;
      form.elements.sourceId.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  if (budgetCategorySelect) {
    const syncBudgetCategoryIcon = () => {
      const preview = form.querySelector(".budget-category-select-icon");
      if (preview) preview.innerHTML = budgetCategoryIcons[budgetCategorySelect.value] || budgetCategoryIcons.Other;
    };
    syncBudgetCategoryIcon();
    budgetCategorySelect.addEventListener("change", syncBudgetCategoryIcon);
  }
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", () => requestDialogClose(dialog));
  dialog.querySelector(".inventory-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) requestDialogClose(dialog);
  });
  guardFormDialog(dialog);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const formData = new FormData(form);
    const name = String(formData.get("name") || "").trim();
    const amount = Number(formData.get("amount"));
    if (!name) {
      showToast("Enter a name for this item.");
      form.elements.name.focus();
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      showToast("Enter a valid amount of zero or more.");
      form.elements.amount.focus();
      return;
    }
    const expenseDate = String(formData.get("date") || "");
    if (isSpending && !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      showToast("Choose a valid date for this expense.");
      return;
    }
    const paymentDate = String(formData.get("incomeDate") || "");
    if (isIncome && !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      showToast("Choose a valid income payment date.");
      return;
    }

    const data = getPowerUpData();
    const totalsBeforeUpdate = getPowerUpTotals();
    const entry = {
      id: editing?.id || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name,
      amount,
      recordedAt: editing?.recordedAt || new Date().toISOString(),
      notes: String(formData.get("notes") || "").trim()
    };
    const category = String(formData.get("category"));
    const isSalary = isIncome && category === "Salary";
    const isSaccoReturn = isIncome && category === "Sacco returns";
    const payroll = isSalary ? computeKenyaPayroll(amount) : null;
    const netAmount = payroll ? payroll.net : isSaccoReturn ? Math.round(amount * 0.9) : amount;
    const savedEntry = isIncome ? isReceivedIncome
      ? { ...entry, amount, category, status: "received", date: paymentDate, sourceId: String(formData.get("sourceId") || ""), accountId: String(formData.get("accountId") || ""), recurring: false }
      : { ...entry, amount: netAmount, ...((isSalary || isSaccoReturn) ? { grossAmount: amount } : {}), category, status: "expected", expectedDate: paymentDate, frequency: formData.has("recurring") ? String(formData.get("frequency") || "monthly") : "once", ...(formData.has("recurring") && formData.get("frequency") === "custom" ? { intervalMonths: Math.min(60, Math.max(1, Math.round(Number(formData.get("intervalMonths")) || 1))) } : {}), recurring: formData.has("recurring"), startMonth: paymentDate.slice(0, 7) }
      : isSpending ? { ...entry, date: expenseDate, month: expenseDate.slice(0, 7), category, accountId: String(formData.get("accountId") || ""), recurring: formData.has("recurring") } : { ...entry, category, recurring: formData.has("recurring"), startMonth: editing?.startMonth || getReportMonth() };
    if (isReceivedIncome && editing?.sourceId && (editing.sourceId !== savedEntry.sourceId || editing.date?.slice(0, 7) !== paymentDate.slice(0, 7))) {
      const oldSourceIndex = data.incomes.findIndex(item => item.id === editing.sourceId);
      if (oldSourceIndex >= 0) {
        const oldMonth = editing.date?.slice(0, 7);
        data.incomes[oldSourceIndex] = { ...data.incomes[oldSourceIndex], receivedMonths: (data.incomes[oldSourceIndex].receivedMonths || []).filter(month => month !== oldMonth) };
      }
    }
    const entryIndex = data[targetList].findIndex(item => item.id === savedEntry.id);
    if (isReceivedIncome && savedEntry.sourceId) {
      const sourceIndex = data.incomes.findIndex(item => item.id === savedEntry.sourceId);
      if (sourceIndex >= 0) {
        const source = data.incomes[sourceIndex];
        data.incomes[sourceIndex] = { ...source, receivedMonths: [...new Set([...(source.receivedMonths || []), paymentDate.slice(0, 7)])] };
      }
    }
    if (entryIndex >= 0) data[targetList][entryIndex] = savedEntry;
    else data[targetList].push(savedEntry);

    const accountUpdate = isSpending || isReceivedIncome || editing?.status === "received"
      ? adjustAccountBalanceForRecordChange(editing, savedEntry, isIncome ? "income" : "spending")
      : { changed: false };
    if (accountUpdate.error) {
      showToast(accountUpdate.error);
      return;
    }
    try {
      savePowerUpData(data);
    } catch {
      if (accountUpdate.changed) adjustAccountBalanceForRecordChange(savedEntry, editing, isIncome ? "income" : "spending");
      showToast("Couldn’t save this plan. Please try again.");
      return;
    }

    const totalsAfterUpdate = getPowerUpTotals();
    if (isIncome && !isReceivedIncome) { notifyIncomingIncomeSources(); notifyNextMonthIncome(); }
    const salaryAdded = isIncome && !isReceivedIncome && savedEntry.category === "Salary" && Number(amount) > 0 && !editing;
    if (salaryAdded) {
      const payday = Number(getStoredSettings().paydayAnchorDay) || 1;
      const paydayLabel = ordinalDay(payday);
      createInAppNotification({
        title: "Set your payday",
        body: `You added your salary. Your cycle currently starts on the ${paydayLabel} of each month. Set the date that matches when you get paid.`,
        page: "Settings",
        actionLabel: "Set payday",
        actionTarget: "settings:payday",
        dedupeKey: `salary-payday:${savedEntry.id}`
      });
    }
    if (isIncome && !isReceivedIncome && getStoredSettings().monthlyReminders) {
      const recurringNetIncome = incomeForecastForMonth(data.incomes, monthKey());
      if (recurringNetIncome > 0) notifyBudgetRuleSuggestion();
      else createInAppNotification({ title: "Income plan updated", body: `${name} is in your income plan. Add a recurring monthly income source to get a personalized budget split.`, page: "Power-Up", actionLabel: "Review income", actionTarget: "Power-Up:income", dedupeKey: `income-plan:${savedEntry.id}:${monthKey()}`, preference: "monthlyReminders" });
    } else if (!isIncome && !isSpending) {
      notifyBudgetRuleSuggestion();
    }
    const spendingShortfall = getStoredSettings().budgetNotifications && totalsAfterUpdate.reportIncome > 0 && totalsAfterUpdate.cashAfterSpending < 0 && totalsBeforeUpdate.cashAfterSpending >= 0;
    if (spendingShortfall) {
      createInAppNotification({ title: "Spending is above planned income", body: `Your recorded spending is now ${formatKsh(Math.abs(totalsAfterUpdate.cashAfterSpending))} above income in the selected reporting period. Review your spending entries and budget.`, page: "Power-Up", actionLabel: "Review spending", actionTarget: "Power-Up:spending", dedupeKey: `spending-shortfall:${getReportPeriod()}:${monthKey()}`, preference: "budgetNotifications" });
    }

    dialog.close();
    refreshFinancialPage();
    showToast(spendingShortfall ? "Recorded spending is above planned income. See Notifications for details." : editing ? `${name} updated.` : isReceivedIncome ? `${name} recorded as received income.` : isSpending ? `${name} expense recorded.` : `${name} added to your income forecast.`);
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
  window.requestAnimationFrame(() => {
    if (!dialog.open) return;
    const firstField = form.elements.name;
    firstField?.focus({ preventScroll: true });
  });
}

// Quest and achievement pages show goals, completion celebrations, and earned badges.
function renderQuestsPage() {
  const quests = getQuests();
  const active = activeQuests(quests);
  const completed = quests.filter(quest => questProgress(quest) === 100).length;
  const canAddQuest = active.length < 4;
  const engine = getMilestonesEngine(quests);
  const visibleQuests = questsForFilter(quests);
  const filters = [
    { id: "active", label: "Active", count: active.length },
    { id: "completed", label: "Completed", count: completed },
    { id: "all", label: "All", count: quests.length }
  ];
  return `
    <section class="quests-page">
      <header class="inventory-heading">
        <div>
          <div class="eyebrow"><span class="eyebrow-line"></span> GOALS WITH MOMENTUM</div>
          <h1><span class="quests-title-desktop">Financial quests</span><span class="quests-title-mobile">Quests</span></h1>
          <p class="welcome-sub">Set a goal. Track progress. Celebrate each win.</p>
        </div>
        <button class="inventory-action quest-heading-add" type="button" data-quest-action="add" aria-label="Create a quest" ${canAddQuest ? "" : "disabled"} title="${canAddQuest ? "Create a quest" : "Complete or remove an active quest to make room"}">
          <span class="inventory-add-plus quest-heading-add-plus" aria-hidden="true">+</span><span class="quest-heading-add-label">Add quest</span>
        </button>
      </header>
      <section class="quest-overview" aria-label="Quest overview">
        <article class="quest-overview-card active"><span class="inventory-label">ACTIVE QUESTS</span><strong>${active.length}<small> / 4</small></strong><span class="inventory-note">${canAddQuest ? `${4 - active.length} active ${4 - active.length === 1 ? "spot" : "spots"} available` : "All active spots in use"}</span></article>
        <article class="quest-overview-card completed"><span class="inventory-label">COMPLETED</span><strong>${completed}</strong><span class="inventory-note">Finished goals kept for you</span></article>
        <article class="quest-overview-card quest-overall-progress">
          <div class="quest-overall-heading"><span class="inventory-label">OVERALL SAVINGS PROGRESS</span><strong>${engine.rate}%</strong></div>
          <div class="quest-overall-amounts"><span>${formatKsh(engine.saved)} saved</span><span>${formatKsh(engine.target)} total</span></div>
          <div class="quest-track" role="progressbar" aria-label="Overall quest savings progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${engine.rate}"><i style="width:${engine.rate}%"></i></div>
        </article>
      </section>
      
      <section class="panel quest-page-panel">
        <div class="quest-list-heading">
          <div><h2>Your quests</h2></div>
          <span class="inventory-account-count">${visibleQuests.length} ${visibleQuests.length === 1 ? "goal" : "goals"}</span>
        </div>
        <div class="quest-filters" role="group" aria-label="Filter quests">
          ${filters.map(filter => `<button class="quest-filter ${activeQuestFilter === filter.id ? "active" : ""}" type="button" data-quest-filter="${filter.id}" aria-pressed="${activeQuestFilter === filter.id}">${filter.label}<span>${filter.count}</span></button>`).join("")}
        </div>
        <div class="quest-page-list" data-quest-list>
          ${visibleQuests.length ? renderQuestRows(visibleQuests) : renderQuestEmptyState(activeQuestFilter, canAddQuest)}
        </div>
      </section>
    </section>
    ${renderAppFooter()}`;
}

function renderQuestEmptyState(filter, canAddQuest) {
  const isCompleted = filter === "completed";
  const title = isCompleted ? "No completed quests yet" : filter === "active" ? "Ready for your first quest?" : "No quests yet";
  const copy = isCompleted ? "Finished goals will be saved here so you can look back on your progress." : "";
  return `<div class="quest-empty-state"><span class="quest-empty-icon" aria-hidden="true">${isCompleted ? "✦" : questNavigationIcon}</span><strong>${title}</strong>${copy ? `<p>${copy}</p>` : ""}${!isCompleted && canAddQuest ? `<button class="quest-update" type="button" data-quest-action="add">Create a quest</button>` : ""}</div>`;
}

function openQuestDialog(questId = "") {
  const quests = getQuests();
  const quest = quests.find(item => item.id === questId);
  const linkedInventoryItem = quest ? linkedInventoryItemForQuest(quest.id) : null;
  if (questId && !quest) return;
  if (!quest && activeQuests(quests).length >= 4) {
    showToast("You can have up to four active quests. Complete or delete one to make room.");
    return;
  }

  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  dialog.innerHTML = `
    <form class="inventory-form">
      <header class="inventory-dialog-heading"><div><span class="section-kicker">GOALS WITH MOMENTUM</span><h2>${quest ? "Update quest progress" : "Create a quest"}</h2></div><button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button></header>
      <div class="inventory-form-fields">
        <label class="inventory-form-field"><span>Quest name</span><input name="name" type="text" maxlength="60" placeholder="e.g. Emergency fund" value="${escapeHTML(quest?.name || "")}" required></label>
        <div class="liability-rate-row">
          <label class="inventory-form-field"><span>Category</span><span class="income-category-select-wrap quest-category-select-wrap"><span class="income-category-select-icon quest-category-select-icon" aria-hidden="true">${questCategoryIcon(quest?.category || questCategories[0])}</span><select name="category" data-dd-icons="quest">${questCategories.map(item => `<option value="${escapeHTML(item)}" ${quest?.category === item ? "selected" : ""}>${escapeHTML(item)}</option>`).join("")}</select></span></label>
          <div class="quest-priority-preview" aria-live="polite"><span>Suggested priority</span><strong data-quest-tier-preview></strong><small>Picked automatically from the goal category</small></div>
        </div>
        <label class="inventory-form-field"><span data-quest-current-label>${linkedInventoryItem?.type === "liability" && quest?.category === "Debt Eradication" ? "Amount repaid (KSh)" : linkedInventoryItem ? `Linked ${linkedInventoryItem.type} balance (KSh)` : "Current amount (KSh)"}</span><input name="current" type="text" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="0" value="${Number(linkedInventoryItem ? linkedInventoryQuestCurrent(linkedInventoryItem, quest) : quest?.current ?? 0) || ""}" ${linkedInventoryItem ? "readonly" : ""} required></label>
        ${quest && !linkedInventoryItem ? `<label class="inventory-form-field"><span>Top up (KSh) <small>Optional</small></span><input name="topUp" type="text" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="Add an amount to what you have saved"><small class="quest-topup-preview" data-quest-topup-preview></small></label>` : ""}
        ${linkedInventoryItem ? `<small class="liability-hint" data-linked-quest-help>${linkedInventoryItem.type === "liability" && quest?.category === "Debt Eradication" ? `Progress follows repayments on ${escapeHTML(linkedInventoryItem.name)}. ${formatKsh(linkedInventoryItem.amount)} is still owed.` : `Progress follows the linked ${linkedInventoryItem.type}, ${escapeHTML(linkedInventoryItem.name)}. Edit that inventory item to change its balance or unlink it.`}</small>` : ""}
        <label class="inventory-form-field" data-quest-target-field ${linkedInventoryItem?.type === "liability" && quest?.category === "Debt Eradication" ? "hidden" : ""}><span>Target amount (KSh)</span><input name="target" type="text" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="0" value="${Number(quest?.target || 0) || ""}" ${linkedInventoryItem?.type === "liability" && quest?.category === "Debt Eradication" ? "" : "required"}></label>
        <label class="inventory-form-field"><span>Target deadline <small>Optional</small></span><input name="deadline" type="date" value="${escapeHTML(quest?.deadline || "")}"></label>
        <small class="liability-hint" data-quest-pace-hint></small>
      </div>
      <footer class="inventory-dialog-actions"><button class="inventory-cancel" type="button">Cancel</button><button class="inventory-submit" type="submit">${quest ? "Save progress" : "Create quest"}</button></footer>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector(".inventory-form");
  const questCategorySelect = form.querySelector('select[name="category"]');
  const questCurrentInput = form.elements.current;
  const questTargetField = form.querySelector("[data-quest-target-field]");
  const questTargetInput = form.elements.target;
  const updateQuestTargetField = () => {
    const debtPayoffQuest = linkedInventoryItem?.type === "liability" && questCategorySelect.value === "Debt Eradication";
    questTargetField.hidden = debtPayoffQuest;
    questTargetInput.required = !debtPayoffQuest;
    if (debtPayoffQuest) questTargetInput.value = String(Number(linkedInventoryItem.questStartAmount ?? linkedInventoryItem.amount ?? 0) || "");
  };
  const updateQuestCurrentCopy = () => {
    if (!linkedInventoryItem) return;
    const debtPayoffQuest = linkedInventoryItem.type === "liability" && questCategorySelect.value === "Debt Eradication";
    form.querySelector("[data-quest-current-label]").textContent = debtPayoffQuest ? "Amount repaid (KSh)" : `Linked ${linkedInventoryItem.type} balance (KSh)`;
    questCurrentInput.value = String(linkedInventoryQuestCurrent(linkedInventoryItem, { category: questCategorySelect.value }) || "");
    form.querySelector("[data-linked-quest-help]").textContent = debtPayoffQuest
      ? `Progress follows repayments on ${linkedInventoryItem.name}. ${formatKsh(linkedInventoryItem.amount)} is still owed.`
      : `Progress follows the linked ${linkedInventoryItem.type}, ${linkedInventoryItem.name}. Edit that inventory item to change its balance or unlink it.`;
  };
  const questPaceHint = form.querySelector("[data-quest-pace-hint]");
  const updateQuestPaceHint = () => {
    // Rebuild from current form values; don't append to the previous live hint.
    questPaceHint.textContent = "";
    const debtQuest = questCategorySelect.value === "Debt Eradication";
    const linkedDebtPayoffQuest = linkedInventoryItem?.type === "liability" && debtQuest;
    const verb = debtQuest ? "repay" : "save";
    const current = Number(String(questCurrentInput.value || "0").replace(",", ".")) || 0;
    const target = linkedDebtPayoffQuest
      ? Number(linkedInventoryItem.questStartAmount ?? linkedInventoryItem.amount ?? 0)
      : Number(String(questTargetInput.value || "0").replace(",", ".")) || 0;
    const remaining = Math.max(0, target - current);
    const deadline = form.elements.deadline.value;
    if (target <= 0) {
      questPaceHint.textContent = "Set a target amount to see the remaining amount and monthly pace.";
    } else if (remaining === 0) {
      questPaceHint.textContent = debtQuest ? "This debt repayment quest is complete." : "This quest is fully funded.";
    } else if (!deadline) {
      questPaceHint.textContent = `Add a deadline to see how much to ${verb} each month to reach this goal.`;
    } else {
      const pace = questPace({ target, current, deadline });
      if (pace.overdue) {
        questPaceHint.textContent = `${formatKsh(remaining)} remains to ${verb}; this deadline has passed. Choose a future deadline to calculate a monthly pace.`;
      } else {
        questPaceHint.textContent = `About ${formatKsh(Math.ceil(pace.required))} per month will ${verb} the remaining ${formatKsh(remaining)} by the deadline.`;
      }
    }
    const progress = target > 0 ? Math.min(100, Math.round(current / target * 100)) : 0;
    questPaceHint.textContent = `${questPaceHint.textContent} ${questMilestoneHint(progress, target, current)}`;
  };
  const questCategoryPreview = form.querySelector(".quest-category-select-icon");
  const questTierPreview = form.querySelector("[data-quest-tier-preview]");
  const updateQuestCategoryPreview = () => {
    const tier = questPriorityTier(questCategorySelect.value);
    questTierPreview.textContent = questTiers.find(item => item.tier === tier)?.label || "";
    form.querySelector(".quest-priority-preview").style.setProperty("--quest-accent", questCategoryAccent(questCategorySelect.value));
  };
  updateQuestCategoryPreview();
  questCategorySelect.addEventListener("change", () => {
    questCategoryPreview.innerHTML = questCategoryIcon(questCategorySelect.value);
    updateQuestCategoryPreview();
    updateQuestCurrentCopy();
    updateQuestTargetField();
    updateQuestPaceHint();
  });
  [questCurrentInput, questTargetInput, form.elements.deadline].forEach(input => {
    input.addEventListener("input", updateQuestPaceHint);
    input.addEventListener("change", updateQuestPaceHint);
  });
  updateQuestPaceHint();
  // Show the new total as the top-up amount is typed.
  const topUpInput = form.elements.topUp;
  const topUpPreview = dialog.querySelector("[data-quest-topup-preview]");
  const showTopUpPreview = () => {
    if (!topUpInput || !topUpPreview) return;
    const add = Number(String(topUpInput.value || "").trim().replace(",", ".")) || 0;
    const base = Number(String(form.elements.current.value || "").trim().replace(",", ".")) || 0;
    topUpPreview.textContent = add > 0 ? `New total: ${formatKsh(base + add)}` : "";
  };
  topUpInput?.addEventListener("input", showTopUpPreview);
  form.elements.current?.addEventListener("input", showTopUpPreview);
  guardFormDialog(dialog);
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", () => requestDialogClose(dialog));
  dialog.querySelector(".inventory-cancel").addEventListener("click", () => dialog.close());
  form.addEventListener("submit", event => {
    event.preventDefault();
    const formData = new FormData(form);
    const name = String(formData.get("name") || "").trim();
    const current = Number(String(formData.get("current") || "").trim().replace(",", "."));
    const category = String(formData.get("category") || questCategories[0]);
    const currentLinkedInventoryItem = quest ? linkedInventoryItemForQuest(quest.id) : null;
    const debtPayoffQuest = currentLinkedInventoryItem?.type === "liability" && category === "Debt Eradication";
    const target = debtPayoffQuest
      ? Number(currentLinkedInventoryItem.questStartAmount ?? currentLinkedInventoryItem.amount ?? 0)
      : Number(String(formData.get("target") || "").trim().replace(",", "."));
    const topUp = Number(String(formData.get("topUp") || "").trim().replace(",", ".")) || 0;
    if (topUp < 0 || !Number.isFinite(topUp)) { showToast("Enter a top-up of zero or more."); return; }
    const savedCurrent = currentLinkedInventoryItem ? linkedInventoryQuestCurrent(currentLinkedInventoryItem, { category }) : current + topUp;
    if (!name || !Number.isFinite(savedCurrent) || !Number.isFinite(target) || savedCurrent < 0 || target <= 0) return;
    const wasComplete = quest ? questProgress(quest) === 100 : false;
    const deadline = String(formData.get("deadline") || "");
    if (deadline && !quest && deadline <= localDateValue()) {
      showToast("Choose a deadline in the future.");
      return;
    }
    const updatedQuest = {
      ...(quest || {}),
      id: quest?.id || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name, current: savedCurrent, target,
      category,
      tier: questPriorityTier(category),
      deadline,
      createdAt: quest?.createdAt || new Date().toISOString(),
      startAmount: quest?.startAmount ?? (quest?.createdAt ? 0 : current)
    };
    const updatedQuests = quest ? quests.map(item => item.id === quest.id ? updatedQuest : item) : [...quests, updatedQuest];
    let unlockedAchievements = [];
    try {
      unlockedAchievements = saveQuests(updatedQuests) || [];
      syncLinkedInventoryQuests();
    } catch {
      showToast("Couldn’t save this quest. Please try again.");
      return;
    }
    notifyBudgetRuleSuggestion();
    dialog.close();
    refreshFinancialPage();
    if (!wasComplete && questProgress(updatedQuest) === 100) {
      createInAppNotification({ title: "Quest completed", body: `${name} reached its target. Choose your next goal when you’re ready.`, page: "Quests", dedupeKey: `quest-complete:${updatedQuest.id}`, preference: "goalNotifications" });
      celebrateQuestCompletion(name);
      const next = getMilestonesEngine(updatedQuests).top;
      if (next) {
        const need = questPace(next).required;
        window.setTimeout(() => showToast(`Overflow: re-route this monthly saving to ${next.name}${need !== null ? ` (needs ${formatKsh(Math.ceil(need))}/mo)` : ""}.`), 1200);
      }
    } else {
      if (unlockedAchievements.length) {
        const last = unlockedAchievements[unlockedAchievements.length - 1];
        showToast(unlockedAchievements.length === 1
          ? `${last.label} achievement unlocked for ${name}.`
          : `${unlockedAchievements.length} progress achievements unlocked for ${name}.`);
      } else showToast(quest ? "Quest progress updated." : `${name} added to your quests.`);
    }
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
  dialog.querySelector('input[name="name"]').focus();
}

function celebrateQuestCompletion(name) {
  const settings = getStoredSettings();
  if (settings.questSounds && globalThis.AudioContext) {
    try {
      const audio = new AudioContext();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 740;
      gain.gain.setValueAtTime(0.07, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.22);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + 0.22);
      oscillator.onended = () => audio.close();
    } catch { /* Sound is optional and must not interrupt quest progress. */ }
  }
  if (!settings.questAnimations || settings.reduceMotion) {
    showToast(`${name} completed.`);
    return;
  }
  document.querySelector(".quest-celebration")?.remove();
  const celebration = document.createElement("div");
  celebration.className = "quest-celebration";
  celebration.setAttribute("role", "status");
  celebration.setAttribute("aria-live", "polite");
  const particles = Array.from({ length: 14 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 14;
    const distance = 28 + (index % 3) * 8;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    return `<i style="--particle-x:${x.toFixed(1)}px;--particle-y:${y.toFixed(1)}px;--particle-delay:${(index % 4) * 35}ms"></i>`;
  }).join("");
  celebration.innerHTML = `
    <div class="quest-celebration-particles" aria-hidden="true">${particles}</div>
    <span class="quest-celebration-badge" aria-hidden="true">✦</span>
    <span class="quest-celebration-copy"><small>MILESTONE UNLOCKED</small><strong data-celebrated-quest></strong><span>Quest complete · 100%</span></span>
    <span class="quest-celebration-check" aria-hidden="true">✓</span>`;
  celebration.querySelector("[data-celebrated-quest]").textContent = name;
  document.body.append(celebration);
  requestAnimationFrame(() => celebration.classList.add("is-visible"));
  window.setTimeout(() => celebration.remove(), 4600);
}

async function deleteQuest(button) {
  const id = typeof button === "string" ? button : button.dataset.deleteQuest;
  if (!id) return;
  const name = getQuests().find(quest => quest.id === id)?.name || "this goal";
  if (await confirmAction({ title: `Delete “${name}”?`, text: "Its progress goes too. Your accounts stay as they are. This can’t be undone.", confirm: "Delete", danger: true }) !== "confirm") return;
  try {
    const entries = getInventoryEntries();
    let unlinked = false;
    entries.forEach(entry => {
      if (entry.questId === id) {
        delete entry.questId;
        unlinked = true;
      }
    });
    if (unlinked) saveInventoryEntries(entries);
    const quests = getQuests().filter(quest => quest.id !== id);
    saveQuests(quests);
    recordSecurityAudit("Removed a savings quest");
    refreshFinancialPage();
    showToast("Quest removed.");
  } catch {
    showToast("Couldn’t save your changes. Please try again.");
  }
}

function getStatsMonthlySeries(monthCount = 6) {
  const data = getPowerUpData();
  const now = new Date();
  return Array.from({ length: monthCount }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (monthCount - index - 1), 1, 12);
    const key = monthKey(date);
    const income = actualIncomeForMonth(data.incomes, key);
    const spending = actualSpendingForMonth(data.spending, key);
    return { key, label: date.toLocaleDateString(undefined, { month: "short" }), income, spending, saved: income - spending };
  });
}

function getStatsNetWorthSnapshots(currentNetWorth) {
  let snapshots = [];
  try {
    const stored = JSON.parse(appStorage.getItem(statsSnapshotStorageKey) || "[]");
    if (Array.isArray(stored)) snapshots = stored.filter(item => /^\d{4}-\d{2}$/.test(item.month) && Number.isFinite(Number(item.value)));
    const key = monthKey();
    const current = { month: key, value: Number(currentNetWorth) || 0 };
    const index = snapshots.findIndex(item => item.month === key);
    if (index >= 0) snapshots[index] = current;
    else snapshots.push(current);
    snapshots.sort((a, b) => a.month.localeCompare(b.month));
    appStorage.setItem(statsSnapshotStorageKey, JSON.stringify(snapshots.slice(-36)));
  } catch { /* Keep the chart usable when browser storage is unavailable. */ }
  return snapshots;
}

const statsIcons = {
  bars: '<svg class="is-solid" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="12" width="4" height="8" rx="1.2"/><rect x="10" y="4" width="4" height="16" rx="1.2"/><rect x="16" y="9" width="4" height="11" rx="1.2"/></svg>',
  pie: '<svg class="is-solid" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3.2A9 9 0 1 0 20.800 13H11V3.200Z"/><path d="M13.500 2.800A9 9 0 0 1 21.200 10.500H13.500V2.800Z"/></svg>',
  target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12h.01"/></svg>',
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M9.600 9h3.400a1.900 1.900 0 0 1 0 3.800H9.600m0 0h3.800a1.900 1.900 0 0 1 0 3.800H9.600"/></svg>',
  trend: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 17 5-5 4 3 7-8"/><path d="M15 7h5v5"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
};

function renderStatsTrend(view, months, currentNetWorth) {
  if (view === "savings") {
    const current = months.at(-1) || { income: 0, saved: 0 };
    const previous = months.at(-2) || { saved: 0 };
    const rate = current.income > 0 ? Math.round(current.saved / current.income * 1000) / 10 : 0;
    const gaugeValue = Math.max(0, Math.min(100, rate));
    let comparison = "No prior-month comparison";
    let comparisonClass = "neutral";
    if (previous.saved > 0) {
      const delta = (current.saved - previous.saved) / Math.abs(previous.saved) * 100;
      comparison = `${delta > 0 ? "+" : ""}${delta.toFixed(1)}% vs. last month`;
      comparisonClass = delta > 0 ? "positive" : delta < 0 ? "negative" : "neutral";
    } else if (current.saved > 0) {
      comparison = "Up from no savings last month";
      comparisonClass = "positive";
    }
    const savedLabel = current.saved < 0 ? `${formatKsh(Math.abs(current.saved))} shortfall after spending` : `${formatKsh(current.saved)} saved this month`;
    return `<div class="stats-savings-view"><div class="stats-savings-gauge" style="--savings-progress:${gaugeValue}%" role="img" aria-label="Savings rate ${rate}%"><div><strong>${rate}%</strong><span>SAVINGS RATE</span></div></div><div class="stats-savings-copy"><strong>${escapeHTML(savedLabel)}</strong><span class="stats-savings-comparison ${comparisonClass}">${escapeHTML(comparison)}</span></div></div>`;
  }
  if (view === "cash-flow") {
    if (!months.some(item => item.income > 0 || item.spending > 0)) {
      return `<div class="stats-empty">No actual income or expense transactions yet. Record income received and expenses in Power-Up to build your cash-flow history.</div>`;
    }
    const max = Math.max(1, ...months.flatMap(item => [item.income, item.spending]));
    const ticks = [0, 1, 2, 3].map(index => Math.round(max * (1 - index / 3)));
    const monthEvery = months.length >= 24 ? 2 : 1;
    return `<div class="stats-cashflow-chart" role="img" aria-label="Actual monthly income received and expenses recorded">
      <div class="stats-cf-y-axis">${ticks.map(value => `<span>${escapeHTML(formatCompactKsh(value))}</span>`).join("")}</div>
      <div class="stats-cf-plot">
        <div class="stats-cf-gridlines" aria-hidden="true">${ticks.map(() => "<span></span>").join("")}</div>
        <div class="stats-cf-columns" style="grid-template-columns:repeat(${months.length},minmax(0,1fr))">${months.map(item => `<div class="stats-cf-month-group"><i class="income" style="height:${item.income ? Math.max(1, item.income / max * 100) : 0}%" title="${escapeHTML(item.label)} income: ${escapeHTML(formatKsh(item.income))}"></i><i class="spending" style="height:${item.spending ? Math.max(1, item.spending / max * 100) : 0}%" title="${escapeHTML(item.label)} expenses: ${escapeHTML(formatKsh(item.spending))}"></i></div>`).join("")}</div>
      </div>
      <span aria-hidden="true"></span>
      <div class="stats-cf-months" style="grid-template-columns:repeat(${months.length},minmax(0,1fr))">${months.map((item, index) => `<span title="${escapeHTML(item.key)}">${index % monthEvery === 0 ? escapeHTML(item.label) : ""}</span>`).join("")}</div>
    </div>`;
  }
  const phoneChart = window.matchMedia("(max-width: 600px)").matches;
  const width = phoneChart ? 380 : 760;
  const height = view === "net-worth" ? 280 : 220;
  const left = phoneChart ? 52 : 60;
  const right = phoneChart ? 370 : 740;
  const labelEvery = phoneChart ? Math.ceil(months.length / 6) : 1;
  const top = view === "net-worth" ? 30 : 20;
  const bottom = view === "net-worth" ? 236 : 178;
  const selected = view === "net-worth"
    ? getStatsNetWorthSnapshots(currentNetWorth).filter(item => item.month >= months[0]?.key && item.month <= months.at(-1)?.key)
    : months;
  const keyIndex = new Map(months.map((item, index) => [item.key, index]));
  const values = selected.map(item => item.value);
  // Start the net worth axis near the recorded values so ordinary month-to-month
  // changes remain visible even when the account total is large.
  const dataMin = values.length ? Math.min(...values) : 0;
  const dataMax = values.length ? Math.max(...values) : 1;
  const dataRange = dataMax - dataMin;
  const padding = dataRange > 0 ? dataRange * 0.12 : Math.max(Math.abs(dataMax) * 0.02, 1);
  const min = dataMin - padding;
  const max = dataMax + padding;
  const range = Math.max(1, max - min);
  const slotWidth = (right - left) / Math.max(months.length, 1);
  const x = index => left + slotWidth * (index + 0.5);
  const y = value => bottom - ((value - min) / range) * (bottom - top);
  const grid = [0, 1, 2, 3].map(index => {
    const value = max - (range * index / 3);
    const yy = top + (bottom - top) * index / 3;
    return `<line class="stats-chart-grid" x1="${left}" y1="${yy}" x2="${right}" y2="${yy}"/><text class="stats-chart-axis" x="${left - 8}" y="${yy + 4}" text-anchor="end">${formatCompactKsh(value)}</text>`;
  }).join("") + `<line class="stats-chart-y-axis" x1="${left}" y1="${top}" x2="${left}" y2="${bottom}"/>`;
  const monthLabels = months.map((item, index) => index % labelEvery ? "" : `<text class="stats-chart-month" x="${x(index)}" y="${height - 14}" text-anchor="middle">${escapeHTML(item.label)}</text>`).join("");
  let content = "";
  {
    const points = selected.map(item => ({ ...item, index: keyIndex.get(item.month) })).filter(item => item.index !== undefined);
    content = points.slice(1).map((item, index) => {
      const previous = points[index];
      return `<line class="stats-chart-net-line" x1="${x(previous.index)}" y1="${y(previous.value)}" x2="${x(item.index)}" y2="${y(item.value)}"/>`;
    }).join("") + points.map(item => `<circle class="stats-chart-net-point" cx="${x(item.index)}" cy="${y(item.value)}" r="5"><title>${escapeHTML(item.month)} net worth snapshot: ${escapeHTML(formatKsh(item.value))}</title></circle>`).join("");
    if (!points.length) content = `<text class="stats-chart-empty" x="${width / 2}" y="120" text-anchor="middle">Net worth history will appear as monthly snapshots are recorded.</text>`;
  }
  const aria = "Recorded net worth trend";
  return `<svg class="stats-trend-chart${view === "net-worth" ? " is-net-worth" : ""}${phoneChart ? " is-phone" : ""}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${aria}">${grid}${content}${monthLabels}</svg>`;
}

function renderStatsPage() {
  const inventory = getInventoryEntries();
  const power = getPowerUpData();
  const reportSpending = spendingForReport(power.spending);
  const balance = getInventoryTotals();
  const quests = getQuests();
  const active = activeQuests(quests);
  const monthlySeries = getStatsMonthlySeries(statsRangeMonths);
  const categories = budgetCategories.map(category => {
    const planned = budgetTotalForReport(power.budgets, category);
    const spent = reportSpending.filter(item => item.category === category)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return { category, planned, spent };
  }).filter(item => item.planned > 0 || item.spent > 0);
  const totalCategorySpending = categories.reduce((sum, item) => sum + item.spent, 0);
  const maxCategory = Math.max(1, ...categories.map(item => Math.max(item.planned, item.spent)));
  const assetMix = assetCategories.map(category => ({
    name: category.name,
    value: inventory.filter(item => item.type === "asset" && item.category === category.name)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0)
  })).filter(item => item.value > 0);
  const maxAsset = Math.max(1, ...assetMix.map(item => item.value));
  const categoryRows = categories.length
    ? categories.map(item => `
        <div class="stats-category-row">
          <strong class="stats-cat-name">${escapeHTML(item.category)}</strong>
          <div class="stats-pair-bars" role="img" aria-label="${escapeHTML(item.category)}: ${formatKsh(item.spent)} spent of ${formatKsh(item.planned)} planned" title="${formatKsh(item.planned)} planned"><i class="planned-bar" style="width:${Math.round((item.planned / maxCategory) * 100)}%"></i><i class="spent-bar" style="width:${Math.round((item.spent / maxCategory) * 100)}%"></i></div>
          <span class="stats-cat-amount">${formatKsh(item.spent)} <small>spent · ${totalCategorySpending ? Math.round((item.spent / totalCategorySpending) * 100) : 0}% of total</small></span>
        </div>`).join("")
    : `<div class="stats-empty">Add budget lines and spending records in Power-Up to see a category comparison.</div>`;
  const assetRows = assetMix.length ? assetMix.map(item => `
      <div class="stats-asset-row">
        <span>${escapeHTML(item.name)}</span>
        <div class="stats-single-track"><i style="width:${Math.round((item.value / maxAsset) * 100)}%"></i></div>
        <strong>${formatKsh(item.value)}</strong>
      </div>`).join("")
    : `<div class="stats-empty">Add assets in Inventory to see how they are distributed.</div>`;
  const cashFlowLegend = `<div class="stats-main-legend"><span><i class="income"></i>Income received</span><span><i class="spending"></i>Expenses recorded</span></div>`;
  const statsViews = [
    { id: "cash-flow", label: "Cash Flow", title: "Monthly Cash Flow" },
    { id: "savings", label: "Savings", title: "Savings Rate" },
    { id: "net-worth", label: "Net Worth", title: "Net Worth Trend" }
  ];

  return `
    <section class="stats-page">
      <header class="inventory-heading">
        <div>
          <div class="eyebrow"><span class="eyebrow-line"></span> FINANCIAL OVERVIEW</div>
          <h1><span class="stats-title-desktop">Your Financial <em>Stats</em></span><span class="stats-title-mobile">Stats</span></h1>
          <p class="welcome-sub">See where your money goes and how it grows.</p>
        </div>
        <label class="stats-range-select">Chart range
          <select data-stats-range aria-label="Chart time range">
            ${[{ months: 6, label: "6 months" }, { months: 12, label: "1 year" }, { months: 24, label: "2 years" }].map(range => `<option value="${range.months}" ${statsRangeMonths === range.months ? "selected" : ""}>${range.label}</option>`).join("")}
          </select>
        </label>
      </header>
      <section class="stats-trend-section" aria-label="Financial trends">
        <div class="stats-mobile-tabs" role="tablist" aria-label="Financial trend">
          ${statsViews.map(view => `<button type="button" role="tab" class="stats-mobile-tab ${statsMobileView === view.id ? "is-active" : ""}" data-stats-view="${view.id}" aria-selected="${statsMobileView === view.id}" aria-controls="stats-panel-${view.id}">${view.label}</button>`).join("")}
        </div>
        <div class="stats-trend-grid">
          <article id="stats-panel-cash-flow" role="tabpanel" class="panel stats-primary-panel stats-cashflow-panel ${statsMobileView === "cash-flow" ? "is-mobile-active" : ""}">
            <div class="stats-chart-heading"><div class="stats-chart-title"><span class="stats-chart-icon" aria-hidden="true">${statsIcons.bars}</span><h2>Monthly Cash Flow</h2></div>${cashFlowLegend}</div>
            ${renderStatsTrend("cash-flow", monthlySeries, balance.netWorth)}
          </article>
          <article id="stats-panel-savings" role="tabpanel" class="panel stats-primary-panel stats-secondary-chart stats-savings-panel ${statsMobileView === "savings" ? "is-mobile-active" : ""}">
            <div class="stats-chart-heading"><div class="stats-chart-title"><span class="stats-chart-icon" aria-hidden="true">${statsIcons.coin}</span><h2>Savings Rate</h2></div></div>
            ${renderStatsTrend("savings", monthlySeries, balance.netWorth)}
          </article>
          <article id="stats-panel-net-worth" role="tabpanel" class="panel stats-primary-panel stats-secondary-chart stats-net-worth-panel ${statsMobileView === "net-worth" ? "is-mobile-active" : ""}">
            <div class="stats-chart-heading"><div class="stats-chart-title"><span class="stats-chart-icon" aria-hidden="true">${statsIcons.trend}</span><h2>Net Worth Trend</h2></div></div>
            ${renderStatsTrend("net-worth", monthlySeries, balance.netWorth)}
          </article>
        </div>
      </section>
      <details class="stats-more-insights" ${statsMoreInsightsOpen ? "open" : ""}>
        <summary class="stats-more-heading"><span class="stats-more-icon" aria-hidden="true">${statsIcons.bars}</span><div><h2>More insights</h2><p>Supporting details for your budget, assets, and goals.</p></div><span class="stats-more-chevron" aria-hidden="true"></span></summary>
        <section class="stats-panels">
        <details class="panel stats-panel stats-fold" open>
          <summary class="stats-fold-head"><span class="stats-fold-icon" aria-hidden="true">${statsIcons.bars}</span><h2>Budget vs. actual</h2><span class="stats-fold-chip">${categories.length} categories<span class="stats-fold-chevron" aria-hidden="true">${statsIcons.chevron}</span></span></summary>
          <div class="stats-category-list">${categoryRows}</div>
          <div class="stats-legend"><span><i class="planned-bar"></i>Planned</span><span><i class="spent-bar"></i>Spent</span></div>
        </details>
        <details class="panel stats-panel stats-fold" open>
          <summary class="stats-fold-head"><span class="stats-fold-icon" aria-hidden="true">${statsIcons.pie}</span><h2>Asset mix</h2><span class="stats-fold-chip">${inventory.filter(item => item.type === "asset").length} assets<span class="stats-fold-chevron" aria-hidden="true">${statsIcons.chevron}</span></span></summary>
          <div class="stats-asset-list">${assetRows}</div>
          <div class="inventory-panel-total"><span>Total assets</span><strong>${formatKsh(balance.assets)}</strong></div>
        </details>
        <details class="panel stats-panel stats-fold" open>
          <summary class="stats-fold-head"><span class="stats-fold-icon" aria-hidden="true">${statsIcons.target}</span><h2>Quest progress</h2><span class="stats-fold-chip">${active.length} active<span class="stats-fold-chevron" aria-hidden="true">${statsIcons.chevron}</span></span></summary>
          <div class="stats-quest-list">${active.length ? active.map(quest => `<div class="stats-quest-row"><span>${escapeHTML(quest.name)}</span><strong>${questProgress(quest)}%</strong><div class="quest-track"><i style="width:${questProgress(quest)}%"></i></div></div>`).join("") : `<div class="stats-empty">No active quests. Create a goal on the Quests page to track progress here.</div>`}</div>
        </details>
        </section>
      </details>
    </section>
    ${renderAppFooter()}`;
}

document.addEventListener("toggle", event => {
  if (event.target.matches?.("details.stats-more-insights")) statsMoreInsightsOpen = event.target.open;
}, true);

document.addEventListener("click", event => {
  const tab = event.target.closest("button[data-stats-view]");
  if (!tab || !["cash-flow", "savings", "net-worth"].includes(tab.dataset.statsView)) return;
  if (tab.dataset.statsView === statsMobileView) return;
  statsMobileView = tab.dataset.statsView;
  content.innerHTML = renderStatsPage();
});

document.addEventListener("change", event => {
  const dashboardRange = event.target.closest("select[data-dashboard-range]");
  if (dashboardRange) {
    const months = Number(dashboardRange.value);
    if (![3, 6, 12].includes(months) || months === dashboardCashflowRange) return;
    dashboardCashflowRange = months;
    updateDashboardCashflowChart();
    return;
  }
  const range = event.target.closest("select[data-stats-range]");
  if (!range) return;
  const months = Number(range.value);
  if (![6, 12, 24].includes(months) || months === statsRangeMonths) return;
  statsRangeMonths = months;
  content.innerHTML = renderStatsPage();
});

function achievementMedalIcon(kind, tone, earned) {
  const symbols = {
    asset: '<path d="m32 13-12 14h8l-3 13 16-19h-9l3-8Z"/>',
    portfolio: '<path d="M19 39V26h9v13m4 0V17h9v22m-25 4h28"/>',
    investment: '<path d="m18 36 9-9 6 5 12-15m-8 0h8v8"/>',
    income: '<path d="M32 15v30m10-23c-2-5-17-6-18 1-1 8 18 5 17 14-1 8-17 8-20 1"/>',
    budget: '<path d="M22 15h20v30H22zM27 23h10m-10 7h10m-10 7h6"/>',
    spending: '<path d="M21 16h22v29H21zM26 24h12m-12 7h12m-12 7h7"/>',
    goal: '<circle cx="32" cy="30" r="14"/><circle cx="32" cy="30" r="7"/><path d="m28 30 3 3 6-7"/>',
    emergency: '<path d="m32 14 13 5v9c0 8-5 14-13 18-8-4-13-10-13-18v-9l13-5Z"/><path d="m26 30 4 4 8-9"/>',
    debt: '<rect x="19" y="19" width="26" height="22" rx="3"/><path d="M20 26h24m-17 9h7m-2-19 4-5"/>',
    retirement: '<circle cx="32" cy="30" r="14"/><path d="M32 20v11l8 5m-22 8-4 5m6-5-1 6m-4-6-5 4"/>',
    networth: '<path d="M19 40V28h8v12m4 0V20h8v20m4 0V14h6v26M16 44h34"/>',
    surplus: '<circle cx="32" cy="30" r="15"/><path d="M32 21v18m-6-12c1-4 11-4 12 0 1 5-12 3-12 8 0 5 10 5 12 1"/>'
  };
  return `<span class="achievement-medal ${earned ? "is-earned" : "is-locked"}" style="--medal-tone:${tone}" aria-hidden="true"><svg viewBox="0 0 64 72" focusable="false"><path class="achievement-medal-ribbon" d="M19 41h26l-3 28-10-7-10 7z"/><circle class="achievement-medal-disc" cx="32" cy="28" r="22"/><circle class="achievement-medal-ring" cx="32" cy="28" r="17"/><g class="achievement-medal-symbol">${symbols[kind] || symbols.goal}</g></svg></span>`;
}

function renderAchievementsPage() {
  const inventory = getInventoryEntries();
  const assets = inventory.filter(item => item.type === "asset");
  const power = getPowerUpData();
  const totals = getPowerUpTotals();
  const balance = getInventoryTotals();
  const quests = getQuests();
  const completedQuests = quests.filter(quest => questProgress(quest) >= 100);
  const completedInCategory = category => completedQuests.filter(quest => quest.category === category).length;
  const emergencyFundQuest = quests.find(quest => quest.category === "Emergency Buffer" || /emergency fund/i.test(quest.name || ""));
  const currentMonth = monthKey();
  const recurringMonthlyExpenses = budgetTotalForMonth(
    power.budgets.filter(item => item.recurring !== false && !["Savings", "Investments"].includes(item.category)),
    currentMonth
  );
  const emergencyFundTarget = recurringMonthlyExpenses > 0 ? recurringMonthlyExpenses * 6 : Number(emergencyFundQuest?.target || 0);
  const emergencyFundSaved = Number(emergencyFundQuest?.current || 0);
  const spendingMonths = new Set(power.spending.map(item => item.month || String(item.date || "").slice(0, 7)).filter(month => /^\d{4}-\d{2}$/.test(month))).size;
  const investmentAssets = assets.filter(item => item.category === "Investments").length;
  const candidates = [
    { id: "first-asset", name: "First asset", detail: "Record your first asset in Inventory.", progress: assets.length, target: 1, format: "count", icon: "asset", tone: "#1c9b76" },
    { id: "portfolio-builder", name: "Portfolio builder", detail: "Track three assets in your portfolio.", progress: assets.length, target: 3, format: "count", icon: "portfolio", tone: "#368bb8" },
    { id: "investment-starter", name: "Investment starter", detail: "Add an asset in the Investments category.", progress: investmentAssets, target: 1, format: "count", icon: "investment", tone: "#7f63b7" },
    { id: "income-foundation", name: "Income foundation", detail: "Add your first income source in Power-Up.", progress: power.incomes.length, target: 1, format: "count", icon: "income", tone: "#219b73" },
    { id: "income-diversifier", name: "Income diversifier", detail: "Track two income sources.", progress: power.incomes.length, target: 2, format: "count", icon: "income", tone: "#3b83ba" },
    { id: "income-builder", name: "Multiple income streams", detail: "Track three income sources.", progress: power.incomes.length, target: 3, format: "count", icon: "income", tone: "#7f63b7" },
    { id: "monthly-plan", name: "A plan in place", detail: "Add an income source and a budget line.", progress: Number(power.incomes.length > 0) + Number(power.budgets.length > 0), target: 2, format: "count", icon: "budget", tone: "#168b80" },
    { id: "budget-builder", name: "Budget builder", detail: "Plan spending across three budget categories.", progress: new Set(power.budgets.map(item => item.category).filter(Boolean)).size, target: 3, format: "count", icon: "budget", tone: "#3089ad" },
    { id: "spending-tracked", name: "First expense recorded", detail: "Record your first expense.", progress: power.spending.length, target: 1, format: "count", icon: "spending", tone: "#d88c36" },
    { id: "spending-streak-3", name: "Spending awareness", detail: "Track expenses in three different months.", progress: spendingMonths, target: 3, format: "count", icon: "spending", tone: "#cc7049" },
    { id: "spending-streak-12", name: "Year-round tracker", detail: "Track expenses across twelve different months.", progress: spendingMonths, target: 12, format: "count", icon: "spending", tone: "#9e5d67" },
    { id: "goal-reached", name: "First goal achieved", detail: "Complete any financial quest.", progress: completedQuests.length, target: 1, format: "count", icon: "goal", tone: "#d7a42d" },
    { id: "goals-achieved-3", name: "Goal setter", detail: "Complete three financial quests.", progress: completedQuests.length, target: 3, format: "count", icon: "goal", tone: "#c58b28" },
    { id: "goals-achieved-5", name: "Quest champion", detail: "Complete five financial quests.", progress: completedQuests.length, target: 5, format: "count", icon: "goal", tone: "#a97822" },
    { id: "emergency-goal-achieved", name: "Emergency fund builder", detail: recurringMonthlyExpenses > 0 ? "Save six months of recurring monthly expenses in your emergency fund." : "Complete an Emergency Buffer quest.", progress: emergencyFundSaved, target: emergencyFundTarget || 1, format: recurringMonthlyExpenses > 0 ? "money" : "count", icon: "emergency", tone: "#d19b28" },
    { id: "debt-goal-achieved", name: "Debt goal achieved", detail: "Complete a Debt Eradication quest.", progress: completedInCategory("Debt Eradication"), target: 1, format: "count", icon: "debt", tone: "#4387b7" },
    { id: "asset-goal-achieved", name: "Asset goal achieved", detail: "Complete an Asset Accumulation quest.", progress: completedInCategory("Asset Accumulation"), target: 1, format: "count", icon: "investment", tone: "#219b73" },
    { id: "retirement-goal-achieved", name: "Future funder", detail: "Complete a Retirement & Financial Independence quest.", progress: completedInCategory("Retirement & Financial Independence"), target: 1, format: "count", icon: "retirement", tone: "#765ea5" },
    { id: "net-worth-100k", name: "Net worth: 100K", detail: "Reach 100,000 in net worth.", progress: Math.max(0, balance.netWorth), target: 100000, format: "money", icon: "networth", tone: "#3186a9" },
    { id: "net-worth-500k", name: "Net worth: 500K", detail: "Reach 500,000 in net worth.", progress: Math.max(0, balance.netWorth), target: 500000, format: "money", icon: "networth", tone: "#287b9c" },
    { id: "net-worth-1m", name: "Net worth: 1 million", detail: "Reach 1,000,000 in net worth.", progress: Math.max(0, balance.netWorth), target: 1000000, format: "money", icon: "networth", tone: "#235d83" },
    { id: "positive-flow", name: "Positive cash flow", detail: "Finish a reporting period with income above expenses.", progress: totals.reportIncome > 0 && totals.cashAfterSpending > 0 ? 1 : 0, target: 1, format: "count", icon: "surplus", tone: "#179678" }
  ];
  const questMilestoneLabels = { 25: "Quarterway there", 50: "Halfway there", 75: "Three-quarters there" };
  quests.forEach(quest => {
    if (!(Number(quest.target) > 0)) return;
    const progress = questProgress(quest);
    [25, 50, 75].forEach(threshold => candidates.push({
      id: `quest-${quest.id}-${threshold}`,
      name: `${questMilestoneLabels[threshold]} · ${quest.name}`,
      detail: `Reach ${threshold}% progress on ${quest.name}.`,
      progress: Math.min(progress, threshold),
      target: threshold,
      format: "count",
      icon: "goal",
      tone: questCategoryAccent(quest.category)
    }));
  });
  let previouslyEarned = [];
  try {
    const stored = JSON.parse(appStorage.getItem(achievementStorageKey) || "[]");
    if (Array.isArray(stored)) previouslyEarned = stored.filter(id => typeof id === "string");
  } catch { /* Continue with achievements calculated from current records. */ }
  const earnedIds = new Set(previouslyEarned);
  candidates.forEach(item => {
    item.isEarned = earnedIds.has(item.id) || Number(item.progress) >= Number(item.target);
    if (item.isEarned) earnedIds.add(item.id);
  });
  try {
    appStorage.setItem(achievementStorageKey, JSON.stringify([...earnedIds]));
  } catch { /* Achievement display stays available if storage is unavailable. */ }

  const earnedCount = candidates.filter(item => item.isEarned).length;
  const lockedCount = candidates.length - earnedCount;
  const visible = candidates.filter(item => activeAchievementFilter === "earned" ? item.isEarned : !item.isEarned);
  if (activeAchievementFilter === "locked") {
    visible.sort((a, b) => Math.min(1, Math.max(0, Number(b.progress) / b.target)) - Math.min(1, Math.max(0, Number(a.progress) / a.target)));
  }
  const cards = visible.map(item => {
    const progress = item.isEarned ? 100 : Math.min(100, Math.round(Math.max(0, Number(item.progress)) / item.target * 100));
    const shownProgress = Math.min(item.target, Math.max(0, Number(item.progress)));
    const progressLabel = item.format === "money"
      ? `${formatKsh(shownProgress)} / ${formatKsh(item.target)}`
      : `${shownProgress} of ${item.target}`;
    return `<article class="achievement-card ${item.isEarned ? "is-earned" : "is-locked"}">
      <div class="achievement-card-top">${achievementMedalIcon(item.icon, item.tone, item.isEarned)}<span class="achievement-status">${item.isEarned ? "EARNED" : progress ? "IN PROGRESS" : "LOCKED"}</span></div>
      <h2>${escapeHTML(item.name)}</h2>
      <p>${escapeHTML(item.detail)}</p>
      <div class="achievement-progress-label"><span>${item.isEarned ? "Milestone achieved" : progressLabel}</span><strong>${item.isEarned ? "100%" : `${progress}%`}</strong></div>
      <div class="achievement-track"><i style="width:${progress}%"></i></div>
    </article>`;
  }).join("");
  const emptyState = `<div class="achievement-empty"><span class="achievement-empty-medal">✦</span><strong>${activeAchievementFilter === "earned" ? "Your first medal is within reach" : "All achievements earned"}</strong><p>${activeAchievementFilter === "earned" ? "Complete a financial quest or add your first records to unlock a medal." : "You have unlocked every achievement currently available."}</p></div>`;

  return `
    <section class="achievements-page">
      <header class="inventory-heading">
        <div>
          <div class="eyebrow"><span class="eyebrow-line"></span> FINANCIAL MILESTONES</div>
          <h1><span class="achievement-title-desktop">Your <em>Achievements</em></span><span class="achievement-title-mobile">Achievements</span></h1>
          <p class="welcome-sub">Build lasting money habits, one milestone at a time.</p>
        </div>
        <div class="achievement-score"><strong>${earnedCount} / ${candidates.length}</strong><span>medals earned</span></div>
      </header>
      <section class="achievement-mobile-hero" aria-label="Achievement progress">
        <span class="achievement-mobile-trophy" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="M16 8h16v10c0 8-3.5 12-8 12s-8-4-8-12V8Z"/><path d="M16 12H8v4c0 6 4 9 9 9m15-13h8v4c0 6-4 9-9 9M24 30v7m-8 4h16l-2-4H18l-2 4Z"/><path d="M24 12v10m-4-5h8"/></svg></span>
        <div class="achievement-mobile-hero-copy"><strong>You're doing great!</strong><p>Keep building your wealth.</p><div class="achievement-mobile-unlocked"><span>${earnedCount} / ${candidates.length} unlocked</span><i><b style="width:${Math.round(earnedCount / candidates.length * 100)}%"></b></i></div></div>
      </section>
      <nav class="achievement-filters" aria-label="Filter achievements">
        <button type="button" class="achievement-filter ${activeAchievementFilter === "earned" ? "is-active" : ""}" data-achievement-filter="earned" aria-pressed="${activeAchievementFilter === "earned"}">Earned <span>${earnedCount}</span></button>
        <button type="button" class="achievement-filter ${activeAchievementFilter === "locked" ? "is-active" : ""}" data-achievement-filter="locked" aria-pressed="${activeAchievementFilter === "locked"}">Locked <span>${lockedCount}</span></button>
      </nav>
      <section class="achievement-grid" aria-label="${activeAchievementFilter === "earned" ? "Earned" : "Locked"} financial achievements">${cards || emptyState}</section>
    </section>
    ${renderAppFooter()}`;
}

document.addEventListener("click", event => {
  const filter = event.target.closest("[data-achievement-filter]");
  if (!filter || !content.contains(filter)) return;
  const value = filter.dataset.achievementFilter;
  if (!["earned", "locked"].includes(value) || value === activeAchievementFilter) return;
  activeAchievementFilter = value;
  content.innerHTML = renderAchievementsPage();
});

// Select a page, refresh its data, and update the active tab and URL.
function showPage(page) {
  if (page !== "Settings" && holdForUnsavedSettings(() => showPage(page))) return;
  updateAssetBalancesDaily();
  if (page !== "Settings") settingsDetailEntry = false;
  if (crumb.textContent === "Settings" && page !== "Settings") {
    settingsMobileView = "menu";
    setAccent(getStoredSettings().accentProfile);
  }
  navItems.forEach(item => {
    const selected = item.dataset.page === page;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-current", selected ? "page" : "false");
  });
  const primaryPhonePages = ["Dashboard", "Inventory", "Power-Up", "Quests"];
  document.querySelectorAll(".mobile-tab").forEach(item => {
    const selected = item.hasAttribute("data-mobile-more")
      ? !primaryPhonePages.includes(page)
      : item.dataset.page === page;
    item.classList.toggle("is-active", selected);
    if (selected) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  crumb.textContent = page;
  if (page === "Dashboard") {
    setRoute("dashboard");
    content.innerHTML = dashboardMarkup;
    setPrivacyMode(appShell.classList.contains("privacy-mode"));
    updateDashboardWelcome();
    updateDashboardInventorySummary();
    updateDashboardPowerUpSummary();
    updateDashboardQuests();
    return;
  }
  if (page === "Inventory") {
    setRoute("inventory");
    content.innerHTML = renderInventoryPage();
    return;
  }
  if (page === "Power-Up") {
    setRoute("power-up");
    content.innerHTML = renderPowerUpPage();
    return;
  }
  if (page === "Quests") {
    setRoute("quests");
    content.innerHTML = renderQuestsPage();
    return;
  }
  if (page === "Stats") {
    setRoute("stats");
    content.innerHTML = renderStatsPage();
    return;
  }
  if (page === "Achievements") {
    setRoute("achievements");
    content.innerHTML = renderAchievementsPage();
    return;
  }
  if (page === "Contact") {
    setRoute("contact");
    content.innerHTML = renderContactPage();
    setupContactFaq();
    return;
  }
  if (page === "Profile") {
    setRoute("profile");
    content.innerHTML = renderProfilePage();
    return;
  }
  if (page === "Settings") {
    setRoute("settings");
    content.innerHTML = renderSettingsPage();
    setupSettingsTabs();
    window.dispatchEvent(new CustomEvent("netraos:settings-rendered"));
    return;
  }
  const info = pageDescriptions[page];
  if (!info) return;
  setRoute(encodeURIComponent(page.toLowerCase()));
  content.innerHTML = `
    <section class="empty-state">
      <div class="empty-card">
        <div class="empty-glyph">${info.glyph}</div>
        <div class="section-kicker">${info.eyebrow}</div>
        <h2>${info.title}</h2>
        <p>${info.body}</p>
        <button class="empty-action">${info.action} <span>↗</span></button>
      </div>
    </section>
    ${renderAppFooter()}
  `;
}

// Where each link into Settings lands: the tab, the phone screen and its title,
// the part to highlight, and the control to focus.
const settingsActionRoutes = {
  profile: ["profile", "", "Profile"],
  payday: ["currency", "", "Payday", "#payday-settings", '[name="paydayAnchorDay"]'],
  tax: ["currency", "", "Currency & tax", "#tax-settings", '[name="taxPaye"]'],
  accent: ["appearance", "", "Appearance", ".settings-accent-field", "[data-accent-choice].is-selected"],
  backups: ["backups", "", "Backups & downloads", ".settings-downloads"],
  security: ["privacy", "security", "Session & passkeys", "#autolock-settings"],
  autolock: ["privacy", "security", "Session & passkeys", "[data-autolock-field]", "#lock-timeout-minutes"],
  shield: ["privacy", "security", "Session & passkeys", "[data-shield-field]", '[name="privacyShield"]'],
  reminders: ["privacy", "reminders", "Reminders", '.settings-panel[data-settings-section="reminders"]'],
  data: ["privacy", "danger", "Reset or delete data", ".settings-danger-zone"]
};
function revealSetting(action) {
  const [, , , area, control] = settingsActionRoutes[action];
  const target = area && content.querySelector(area);
  if (!target) return;
  // On phones most Settings cards start closed.
  const card = target.closest(".card-is-collapsed");
  if (card) toggleInformationCard(card, true);
  const still = getStoredSettings().reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: still ? "auto" : "smooth", block: target.offsetHeight > window.innerHeight * .7 ? "start" : "center" });
  const focusTarget = control ? content.querySelector(control) : target;
  if (!control && !target.hasAttribute("tabindex")) target.tabIndex = -1;
  focusTarget?.focus({ preventScroll: true });
  target.classList.add("is-highlighted");
  window.setTimeout(() => target.classList.remove("is-highlighted"), 2400);
}

function navigateToAction(page, action = "") {
  if (holdForUnsavedSettings(() => navigateToAction(page, action))) return;
  if (page === "Power-Up") activePowerTab = action === "budget" || action === "spending" || action === "add-budget" ? "budget" : "income";
  if (page === "Quests" && action && action !== "add") activeQuestFilter = "all";
  if (page === "Settings" && settingsActionRoutes[action]) {
    // Open the exact settings page, including on phones where Settings starts as a menu.
    const [tab, section, title] = settingsActionRoutes[action];
    activeSettingsTab = tab;
    settingsMobileSection = section;
    settingsMobileView = "detail";
    settingsMobileTitle = title;
  }
  showPage(page);
  window.requestAnimationFrame(() => {
    if (page === "Power-Up") {
      if (action === "add-income") { openPowerUpDialog("income"); return; }
      if (action === "add-budget") { openPowerUpDialog("budget"); return; }
      if (action === "add-spending") { openPowerUpDialog("spending"); return; }
      const panelName = action === "spending" ? "Monthly spending" : action === "budget" ? "Monthly budget" : action === "income" ? "Income sources" : "";
      if (panelName) {
        const panel = [...content.querySelectorAll(".power-list-panel")].find(candidate => candidate.getClientRects().length && candidate.querySelector(".panel-heading h2")?.textContent.trim() === panelName);
        const heading = panel?.querySelector(".panel-heading h2");
        if (panel) {
          panel.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
          if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
        }
      }
      return;
    }
    if (page === "Inventory" && (action === "add-account" || action === "add-asset")) { openInventoryDialog("add-asset"); return; }
    if (page === "Inventory" && action === "add-liability") { openInventoryDialog("add-liability"); return; }
    if (page === "Quests" && action === "add") { openQuestDialog(); return; }
    if (page === "Quests" && action) {
      const quest = [...content.querySelectorAll("[data-quest-id]")].find(candidate => candidate.dataset.questId === action);
      if (quest) {
        quest.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
        quest.querySelector("[data-edit-quest]")?.focus({ preventScroll: true });
      }
      return;
    }
    if (page === "Settings" && settingsActionRoutes[action]) revealSetting(action);
  });
}

// Outline icons for the Power-Up page (drawn like the dashboard glyphs; coloured by CSS).
const powerIcons = {
  calendar: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></svg>',
  calculator: '<svg viewBox="0 0 24 24"><rect x="5" y="2.8" width="14" height="18.4" rx="3"/><rect x="8" y="6" width="8" height="3.4" rx=".8"/><path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/></svg>',
  income: '<svg viewBox="0 0 24 24"><rect x="3.5" y="14" width="3.6" height="6" rx="1"/><rect x="9.3" y="11" width="3.6" height="9" rx="1"/><rect x="15.1" y="8" width="3.6" height="12" rx="1"/><path d="M4 9.5 9.5 5l3 2.5L20 2.5M16.5 2.5H20V6"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a2 2 0 0 1 2 2v1"/><rect x="3" y="7.5" width="18" height="12.5" rx="3"/><path d="M16 13h5v3.2h-5a1.6 1.6 0 0 1 0-3.2Z"/></svg>',
  bars: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="4" height="9" rx="1.2"/><rect x="10" y="4" width="4" height="16" rx="1.2"/><rect x="16" y="14" width="4" height="6" rx="1.2"/></svg>'
};

// Mini buttons that fan out from the Power-Up add button on phones.
const powerFabActions = [
  { kind: "income", label: "Add income", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.8" y="6" width="18.4" height="12" rx="2.6"/><circle cx="12" cy="12" r="2.6"/><path d="M6.2 9.4h.01M17.8 14.6h.01"/></svg>' },
  { kind: "budget", label: "Add budget", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a2 2 0 0 1 2 2v1"/><rect x="3" y="7.5" width="18" height="12.5" rx="3"/><path d="M16 13h5v3.2h-5a1.6 1.6 0 0 1 0-3.2Z"/></svg>' },
  { kind: "spending", label: "Record spending", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-2.2-1.6-2.2 1.6L12 19.2l-1.6 1.3-2.2-1.6L6 20.5v-17Z"/><path d="M9 8.5h6M9 12h6"/></svg>' },
  { kind: "transfer", label: "Move money", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h14m-3.5-3.5L18 8l-3.500 3.500"/><path d="M20 16H6m3.500-3.500L6 16l3.500 3.500"/></svg>' }
];

function setPowerFab(open) {
  const row = document.querySelector("[data-power-fab-row]");
  const add = document.querySelector(".power-isc-row .isc-add");
  if (!row || !add) return;
  row.hidden = !open;
  add.classList.toggle("is-open", open);
  add.setAttribute("aria-expanded", String(open));
}

document.addEventListener("click", event => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target || document.querySelector("[data-power-fab-row]")?.hidden !== false) return;
  if (!target.closest("[data-power-fab-row], .power-isc-row .isc-add")) setPowerFab(false);
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && document.querySelector("[data-power-fab-row]")?.hidden === false) setPowerFab(false);
});

function renderPowerListPanel(key, heading, kicker, rows, totalLabel, total, phone = false, listControl = "") {
  return `
    <article class="panel power-list-panel power-list-${key}">
      <div class="panel-heading">
        <div><div class="section-kicker">${kicker}</div><h2>${heading}</h2></div>
        ${phone
          ? `<button class="inventory-add-small" type="button" data-power-action="${key}" aria-label="Add ${heading.toLowerCase()}">${plusIcon}<span class="add-label">Add ${key}</span></button>`
          : `<button class="inventory-action" type="button" data-power-action="${key}"><span class="inventory-add-plus" aria-hidden="true">+</span> Add ${key}</button>`}
      </div>
      <div class="power-list-body">
        <div class="power-rows">${rows}</div>
        ${listControl}
        <div class="inventory-panel-total"><span>${totalLabel}</span><strong>${formatKsh(total)}</strong></div>
      </div>
    </article>`;
}

function renderPowerUpPage() {
  const data = getPowerUpData();
  const reportSpending = spendingForReport(data.spending);
  const totals = getPowerUpReportTotals();
  const receivedIncomes = data.incomes.filter(item => item.status === "received");
  const incomeRows = receivedIncomes.length
    ? receivedIncomes.map(item => {
      const category = incomeCategoryByLabel[item.category];
      const received = item.status === "received";
      const frequency = incomeFrequency(item);
      const cadenceLabel = received ? `Received ${formatShortDate(item.date)}` : frequency === "once" ? `Expected ${item.expectedDate || item.startMonth || ""}` : item.category === "Salary" ? `${incomeCadenceLabel(item)} · Payday ${ordinalDay(getStoredSettings().paydayAnchorDay)}` : `${incomeCadenceLabel(item)} · next ${item.expectedDate || "date to set"}`;
      return `
        <div class="power-row">
          <span class="power-row-icon income-icon" aria-hidden="true">${category?.icon || '<svg viewBox="0 0 24 24"><path d="M4 18h16M6 15l4-4 3 3 5-6M15 8h3v3"/></svg>'}</span>
          <span class="power-row-name">
            <strong>${escapeHTML(item.name)}</strong>
            <small>${["", category?.label && category.label !== item.name ? category.label : "", cadenceLabel, item.notes].filter(Boolean).map(escapeHTML).join(" · ")}</small>
          </span>
          <strong class="power-row-amount">${formatKsh(item.amount)}<small>${received ? "received" : frequency === "once" ? "one-time" : `/ ${incomeCadenceUnit(item)}`}</small></strong>
          <button class="inventory-row-edit" type="button" data-edit-power-item="${received ? "received-income" : "income"}" data-item-id="${escapeHTML(item.id)}" aria-label="Edit ${escapeHTML(item.name)}" title="Edit income">Edit</button>
          <button class="inventory-delete" type="button" data-delete-power-item="income" data-item-id="${escapeHTML(item.id)}" aria-label="Delete ${escapeHTML(item.name)}" title="Delete income">×</button>
        </div>`;
    }).join("")
    : `<div class="power-empty"><span class="power-empty-icon" aria-hidden="true">${powerIcons.income}</span><span class="power-empty-title">No income received yet</span><span class="power-empty-detail">Record income when it lands.</span></div>`;
  const visibleBudgets = budgetListExpanded ? data.budgets : data.budgets.slice(0, 5);
  const budgetRows = data.budgets.length
    ? visibleBudgets.map(item => `
        <div class="power-row">
          <span class="power-row-icon budget-icon" aria-hidden="true">${budgetCategoryIcons[item.category] || budgetCategoryIcons.Other}</span>
          <span class="power-row-name">
            <strong>${escapeHTML(item.name)}</strong>
            <small>${escapeHTML(item.category)}${item.notes ? " · " + escapeHTML(item.notes) : ""}</small>
          </span>
          <strong class="power-row-amount">${formatKsh(item.amount)}<small>/ month</small></strong>
          <button class="inventory-row-edit" type="button" data-edit-power-item="budget" data-item-id="${escapeHTML(item.id)}" aria-label="Edit ${escapeHTML(item.name)}" title="Edit budget line">Edit</button>
          <button class="inventory-delete" type="button" data-delete-power-item="budget" data-item-id="${escapeHTML(item.id)}" aria-label="Delete ${escapeHTML(item.name)}" title="Delete budget line">×</button>
        </div>`).join("")
    : `<div class="power-empty"><span class="power-empty-icon" aria-hidden="true">${powerIcons.wallet}</span><span class="power-empty-title">No budget yet</span><span class="power-empty-detail">Add a monthly plan for your spending.</span></div>`;
  const budgetListControl = data.budgets.length > 5
    ? `<div class="power-list-expand"><button type="button" data-budget-list-toggle aria-expanded="${budgetListExpanded}">${budgetListExpanded ? "Show first 5" : `Show all ${data.budgets.length} budget lines`}</button></div>`
    : "";
  const recentSpending = reportSpending.slice().sort((a, b) => String(b.date || b.month || "").localeCompare(String(a.date || a.month || "")));
  const visibleSpending = spendingListExpanded ? recentSpending : recentSpending.slice(0, 5);
  const spendingRows = reportSpending.length
    ? visibleSpending.map(item => `
        <div class="power-row">
          <span class="power-row-icon spending-icon" aria-hidden="true">${budgetCategoryIcons[item.category] || budgetCategoryIcons.Other}</span>
          <span class="power-row-name">
            <strong>${escapeHTML(item.name)}</strong>
            <small>${escapeHTML(item.category)} · ${escapeHTML(formatShortDate(item.date || item.month || monthKey()))}${item.recurring ? " · Repeats monthly" : ""}${item.notes ? " · " + escapeHTML(item.notes) : ""}</small>
          </span>
          <strong class="power-row-amount">${formatKsh(item.amount)}</strong>
          <button class="inventory-row-edit" type="button" data-edit-power-item="spending" data-item-id="${escapeHTML(item.id)}" aria-label="Edit ${escapeHTML(item.name)}" title="Edit spending item">Edit</button>
          <button class="inventory-delete" type="button" data-delete-power-item="spending" data-item-id="${escapeHTML(item.id)}" aria-label="Delete ${escapeHTML(item.name)}" title="Delete spending item">×</button>
        </div>`).join("")
    : `<div class="power-empty"><span class="power-empty-icon" aria-hidden="true">${powerIcons.bars}</span><span class="power-empty-title">No spending recorded yet</span><span class="power-empty-detail">for ${getReportPeriod().toLowerCase()} · add an expense for ${reportMonthLabel()}</span></div>`;
  const spendingListControl = recentSpending.length > 5
    ? `<div class="power-list-expand"><button type="button" data-spending-list-toggle aria-expanded="${spendingListExpanded}">${spendingListExpanded ? "Show recent 5" : `Show all ${recentSpending.length} entries`}</button></div>`
    : "";
  const savingsRate = totals.reportIncome > 0
    ? Math.round((totals.cashAfterSpending / totals.reportIncome) * 1000) / 10
    : 0;

  return `
    <section class="power-page">
      <section class="isc-row power-isc-row" aria-label="Income, budget and add">
        <article class="isc isc-assets">
          <span class="isc-shadow" aria-hidden="true"><span class="isc-shape"></span></span>
          <span class="isc-disc" aria-hidden="true">${powerIcons.income}</span>
          <span class="isc-text"><span class="isc-name">Income</span><strong class="isc-amount">${formatCompactKpiCurrency(totals.reportIncome)}</strong></span>
        </article>
        <button class="isc-add" type="button" data-power-add-menu aria-haspopup="menu" aria-expanded="false" aria-label="Add income, budget, spending, or transfer" title="Add to Power-Up">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v19M2.5 12h19"/></svg>
        </button>
        <article class="isc isc-liabilities">
          <span class="isc-shadow" aria-hidden="true"><span class="isc-shape"></span></span>
          <span class="isc-disc" aria-hidden="true">${powerIcons.wallet}</span>
          <span class="isc-text"><span class="isc-name">Budget</span><strong class="isc-amount">${formatCompactKpiCurrency(totals.reportBudget)}</strong></span>
        </article>
      </section>
      <div class="power-fab-row" data-power-fab-row role="group" aria-label="Add to Power-Up" hidden>${powerFabActions.map(action => `<button type="button" data-power-fab="${action.kind}">${action.icon}<span>${action.label}</span></button>`).join("")}</div>

      <section class="inventory-summary power-summary" aria-label="Monthly plan summary">
        <article class="inventory-summary-card power-sum-spending">
          <span class="inventory-label">SPENDING</span>
          <strong>${formatKsh(totals.spending)}</strong>
          <span class="inventory-note">${reportSpending.length} ${getReportPeriod().toLowerCase()} ${reportSpending.length === 1 ? "record" : "records"}</span>
        </article>
        <article class="inventory-summary-card net-worth-summary power-sum-after">
          <span class="inventory-label">AFTER SPENDING</span>
          <strong>${formatKsh(totals.cashAfterSpending)}</strong>
          <span class="inventory-note">${savingsRate}% savings rate</span>
        </article>
      </section>

      ${renderIncomeForecast(data.incomes)}

      <section class="power-desktop-workspace" aria-label="Power-Up sections">
        <div class="power-tabs" role="tablist" aria-label="Power-Up sections" data-power-tablist>
          <button id="power-tab-income" type="button" role="tab" aria-selected="${activePowerTab === "income"}" aria-controls="power-panel-income" tabindex="${activePowerTab === "income" ? 0 : -1}" data-power-tab="income">Income Streams</button>
          <button id="power-tab-budget" type="button" role="tab" aria-selected="${activePowerTab === "budget"}" aria-controls="power-panel-budget" tabindex="${activePowerTab === "budget" ? 0 : -1}" data-power-tab="budget">Budget Categories</button>
        </div>
        <section class="power-tab-panel" id="power-panel-income" role="tabpanel" aria-labelledby="power-tab-income" data-power-panel="income" ${activePowerTab !== "income" ? "hidden" : ""}>
          <div class="power-desktop-income-layout">
            ${renderPowerListPanel("income", "Income received", "MONEY IN", incomeRows, "Received this month", actualIncomeForMonth(data.incomes, getReportMonth()))}
            ${renderTaxWidget(true, "-desktop-income", true)}
          </div>
        </section>
        <section class="power-tab-panel" id="power-panel-budget" role="tabpanel" aria-labelledby="power-tab-budget" data-power-panel="budget" ${activePowerTab !== "budget" ? "hidden" : ""}>
          <div class="power-desktop-budget-layout">
            ${renderPowerListPanel("budget", "Monthly budget", "MONEY WITH A JOB", budgetRows, "Total planned budget", totals.budget, false, budgetListControl)}
            ${renderPowerListPanel("spending", "Monthly spending", "MONEY SPENT", spendingRows, "Total monthly spending", totals.spending, false, spendingListControl)}
          </div>
        </section>
      </section>

      <section class="power-mobile-workspace" aria-label="Income and monthly budget">
        ${renderTaxWidget()}
        <section class="inventory-columns power-columns" aria-label="Income and monthly budget">
            ${renderPowerListPanel("income", "Income received", "MONEY IN", incomeRows, "Received this month", actualIncomeForMonth(data.incomes, getReportMonth()), true)}
          ${renderPowerListPanel("budget", "Monthly budget", "MONEY WITH A JOB", budgetRows, "Total planned budget", totals.budget, true, budgetListControl)}
          ${renderPowerListPanel("spending", "Monthly spending", "MONEY SPENT", spendingRows, "Total monthly spending", totals.spending, true, spendingListControl)}
        </section>
      </section>
    </section>
    ${renderAppFooter()}`;
}

// Tax brackets, contribution rates, and chart colors used by the payroll calculator.
const taxStorageKey = "netraos-tax-v1";
const KE_TAX = {
  nssfRate: 0.06,
  nssfUpperLimit: 108000,
  shifRate: 0.0275,
  shifMinimum: 300,
  ahlRate: 0.015,
  personalRelief: 2400,
  ringScale: 35,
  sliderMax: 1000000,
  bands: [
    { upTo: 24000, rate: 0.10 },
    { upTo: 32333, rate: 0.25 },
    { upTo: 500000, rate: 0.30 },
    { upTo: 800000, rate: 0.325 },
    { upTo: Infinity, rate: 0.35 }
  ]
};
const taxColors = { net: "var(--green)", paye: "#d8b451", nssf: "#2f6f8f", shif: "#c0584a", ahl: "#7a6bb0" };

// Calculate monthly take-home pay after statutory deductions and progressive PAYE.
function computeKenyaPayroll(grossInput) {
  const settings = getStoredSettings();
  const gross = Math.max(0, Math.round(Number(grossInput) || 0));
  const nssf = settings.taxNssf ? Math.round(Math.min(gross, KE_TAX.nssfUpperLimit) * KE_TAX.nssfRate) : 0;
  const ahl = settings.taxAhl ? Math.round(gross * KE_TAX.ahlRate) : 0;
  const shifRaw = settings.taxShif && gross > 0 ? Math.max(KE_TAX.shifMinimum, gross * KE_TAX.shifRate) : 0;
  const shif = Math.round(Math.min(shifRaw, Math.max(0, gross - nssf - ahl)));
  // NSSF, SHIF and the housing levy are all deducted before PAYE is worked out.
  const taxable = Math.max(0, gross - nssf - shif - ahl);
  let remaining = taxable;
  let lower = 0;
  let taxBeforeRelief = 0;
  for (const band of KE_TAX.bands) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, band.upTo - lower);
    taxBeforeRelief += slice * band.rate;
    remaining -= slice;
    lower = band.upTo;
  }
  const configuredRelief = settings.personalRelief + settings.insuranceRelief + settings.customRelief;
  const relief = settings.taxPaye ? Math.min(configuredRelief, taxBeforeRelief) : 0;
  const paye = settings.taxPaye ? Math.round(taxBeforeRelief - relief) : 0;
  const deductions = paye + nssf + shif + ahl;
  const net = Math.max(0, gross - deductions);
  return {
    gross, nssf, shif, ahl, taxable, paye, deductions, net,
    taxBeforeRelief: Math.round(taxBeforeRelief),
    relief: Math.round(relief),
    shifAtMinimum: settings.taxShif && gross > 0 && shifRaw === KE_TAX.shifMinimum && gross * KE_TAX.shifRate < KE_TAX.shifMinimum
  };
}

function solveGrossFromNet(targetNet) {
  const target = Math.max(0, Math.round(Number(targetNet) || 0));
  if (target === 0) return 0;
  let low = 0;
  let high = Math.max(target * 3, 1000);
  while (computeKenyaPayroll(high).net < target && high < 1e9) high *= 2;
  while (high - low > 0.5) {
    const mid = (low + high) / 2;
    if (computeKenyaPayroll(mid).net >= target) high = mid;
    else low = mid;
  }
  return Math.round(high);
}

let taxSessionState = null;

function getTaxState() {
  // Changes made while playing with the calculator are kept until the page reloads;
  // otherwise it opens on the logged payday salary.
  if (taxSessionState) return taxSessionState;
  const logged = Math.round(getLoggedGrossIncome());
  if (logged > 0) return { mode: "gross", value: logged };
  let stored = null;
  try { stored = JSON.parse(appStorage.getItem(taxStorageKey) || "null"); } catch { stored = null; }
  if (stored && Number.isFinite(Number(stored.value)) && Number(stored.value) >= 0) {
    return { mode: stored.mode === "net" ? "net" : "gross", value: Math.round(Number(stored.value)) };
  }
  return { mode: "gross", value: Math.round(getLoggedGrossIncome()) || 100000 };
}

function saveTaxState(state) {
  taxSessionState = { mode: state.mode === "net" ? "net" : "gross", value: Math.round(Number(state.value) || 0) };
  try { appStorage.setItem(taxStorageKey, JSON.stringify(state)); } catch { /* storage unavailable */ }
}

function taxScenario(state) {
  return computeKenyaPayroll(state.mode === "net" ? solveGrossFromNet(state.value) : state.value);
}

function taxRing(fraction, radius, stroke, color) {
  const circumference = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(1, fraction)) * circumference;
  const size = (radius + stroke) * 2;
  return `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true" focusable="false">
    <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="#e8ece9" stroke-width="${stroke}"></circle>
    <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" style="stroke:${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${filled.toFixed(2)} ${circumference.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"></circle>
  </svg>`;
}

function renderTaxResults(p) {
  const pct = value => (p.gross > 0 ? (value / p.gross) * 100 : 0);
  const fmtPct = value => (Math.round(value * 10) / 10).toFixed(1) + "%";
  const items = [
    { key: "paye", label: "PAYE", amount: p.paye, note: p.relief > 0 ? `After ${formatBaseKsh(p.relief)} personal relief` : "Income tax" },
    { key: "nssf", label: "NSSF", amount: p.nssf, note: p.gross >= KE_TAX.nssfUpperLimit ? `6% · capped at ${formatBaseKsh(KE_TAX.nssfUpperLimit * KE_TAX.nssfRate)}` : `6% of pay up to ${formatBaseKsh(KE_TAX.nssfUpperLimit)}` },
    { key: "shif", label: "SHIF", amount: p.shif, note: p.shifAtMinimum ? `Minimum ${formatBaseKsh(KE_TAX.shifMinimum)}` : "2.75% of gross" },
    { key: "ahl", label: "Housing Levy", amount: p.ahl, note: "1.5% of gross" }
  ];
  const takeHomePct = pct(p.net);
  const bar = p.gross > 0
    ? [{ key: "net", label: "Take-home", amount: p.net }, ...items].map(item =>
        `<span style="flex:${Math.max(item.amount, 0)} 1 0;background:${taxColors[item.key]}" title="${item.label}: ${formatBaseKsh(item.amount)}"></span>`).join("")
    : "";
  return `
    <div class="tax-hero">
      <div class="tax-hero-ring" role="img" aria-label="Take-home is ${fmtPct(takeHomePct)} of gross pay">
        ${taxRing(takeHomePct / 100, 52, 11, taxColors.net)}
        <div class="tax-hero-center"><strong>${p.gross > 0 ? Math.round(takeHomePct) : 0}%</strong><span>TAKE-HOME</span></div>
      </div>
      <div class="tax-hero-figures" role="status">
        <div><span>GROSS PAY</span><strong>${formatBaseKsh(p.gross)}</strong></div>
        <div class="tax-net"><span>NET PAY</span><strong>${formatBaseKsh(p.net)}</strong></div>
        <div><span>TOTAL DEDUCTIONS</span><strong>${formatBaseKsh(p.deductions)}</strong></div>
        <small>${formatBaseKsh(p.net * 12)} take-home over 12 months</small>
      </div>
    </div>
    <div class="tax-bar" aria-hidden="true">${bar}</div>
    <div class="tax-rings">
      ${items.map(item => `
        <div class="tax-ring-card">
          <div class="tax-mini-ring">
            ${taxRing(pct(item.amount) / KE_TAX.ringScale, 22, 6, taxColors[item.key])}
            <b>${fmtPct(pct(item.amount))}</b>
          </div>
          <span class="tax-ring-label">${item.label}</span>
          <strong>${formatBaseKsh(item.amount)}</strong>
        </div>`).join("")}
    </div>
    <div class="tax-table" role="table" aria-label="Deduction breakdown">
      ${items.map(item => `
        <div class="tax-row" role="row">
          <i style="background:${taxColors[item.key]}"></i>
          <span class="tax-row-name" role="cell"><strong>${item.label}</strong><small>${item.note}</small></span>
          <span class="tax-row-pct" role="cell">${fmtPct(pct(item.amount))}</span>
          <strong class="tax-row-amount" role="cell">−${formatBaseKsh(item.amount)}</strong>
        </div>`).join("")}
      <div class="tax-row tax-row-net" role="row">
        <i style="background:${taxColors.net}"></i>
        <span class="tax-row-name" role="cell"><strong>Take-home pay</strong><small>Taxable pay was ${formatBaseKsh(p.taxable)}</small></span>
        <span class="tax-row-pct" role="cell">${fmtPct(takeHomePct)}</span>
        <strong class="tax-row-amount" role="cell">${formatBaseKsh(p.net)}</strong>
      </div>
    </div>
    <p class="tax-employer">Your employer also pays a matching ${formatBaseKsh(p.nssf)} NSSF and ${formatBaseKsh(p.ahl)} Housing Levy on top of your gross pay.</p>`;
}

function taxFieldLabel(mode) {
  return mode === "net" ? "Monthly take-home (net) pay" : "Monthly gross salary";
}

function renderTaxWidget(compact = false, idSuffix = "", expandedByDefault = false) {
  const state = getTaxState();
  const p = taxScenario(state);
  const sliderValue = Math.min(state.value, KE_TAX.sliderMax);
  const inputId = `${compact ? "tax-amount-compact" : "tax-amount"}${idSuffix}`;
  const bodyId = `${compact ? "tax-body-compact" : "tax-body-full"}${idSuffix}`;
  return `
    <article class="panel tax-panel${expandedByDefault ? "" : " tax-collapsed"}${compact ? " tax-compact" : ""}" data-tax-mode="${state.mode}" aria-label="Gross to net calculator">
      <div class="panel-heading">
        <span class="power-panel-icon" aria-hidden="true">${powerIcons.calculator}</span>
        <div>
          <div class="section-kicker">${compact ? "KENYA · TAKE-HOME PAY" : "KENYA · PAYROLL TAXES"}</div>
          <h2>${compact ? "Take-home calculator" : "Gross-to-net calculator"}</h2>
        </div>
        <button type="button" class="tax-expand" data-tax-toggle aria-expanded="${expandedByDefault}" aria-controls="${bodyId}"><span>${expandedByDefault ? "Close calculator" : "Open calculator"}</span><span class="tax-expand-icon" aria-hidden="true"><svg viewBox="0 0 12 12" focusable="false"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg></span></button>
      </div>
      <div class="tax-body" id="${bodyId}">
        <div class="tax-toggle" role="group" aria-label="Calculate from">
          <button type="button" class="${state.mode === "gross" ? "active" : ""}" data-tax-mode-btn="gross" aria-pressed="${state.mode === "gross"}">Gross → Net</button>
          <button type="button" class="${state.mode === "net" ? "active" : ""}" data-tax-mode-btn="net" aria-pressed="${state.mode === "net"}">Net → Gross</button>
        </div>
        <div class="tax-controls">
          <label class="tax-field" for="${inputId}">
            <span class="tax-field-label">${taxFieldLabel(state.mode)}</span>
          </label>
          <div class="tax-input-wrap">
            <span>KSh</span>
            <input id="${inputId}" class="tax-input" type="text" inputmode="numeric" autocomplete="off" value="${state.value.toLocaleString("en-KE")}">
          </div>
          <input class="tax-slider" type="range" min="0" max="${KE_TAX.sliderMax}" step="1000" value="${sliderValue}" aria-label="Adjust monthly amount" style="--fill:${(sliderValue / KE_TAX.sliderMax) * 100}%">
          <div class="tax-slider-scale" aria-hidden="true"><span>0</span><span>250K</span><span>500K</span><span>750K</span><span>1M</span></div>
          ${compact
            ? `<button type="button" class="tax-use-income" data-jump="Power-Up">Full breakdown <span aria-hidden="true">↗</span></button>`
            : `<button type="button" class="tax-use-income" data-tax-use-income>Use my logged gross income</button>
          <p class="tax-footnote">Monthly estimate using 2026 statutory rates. NSSF, SHIF and the Housing Levy are deducted before PAYE. It excludes insurance relief, pension top-ups and mortgage interest, so check your payslip or KRA for exact figures. Rings are scaled so a full ring is ${KE_TAX.ringScale}% of gross.</p>`}
        </div>
        <div class="tax-results">${compact ? renderTaxCompactResults(p) : renderTaxResults(p)}</div>
      </div>
    </article>`;
}

function syncTaxPanel(panel, state, source) {
  const p = taxScenario(state);
  const input = panel.querySelector(".tax-input");
  const slider = panel.querySelector(".tax-slider");
  const formatted = state.value.toLocaleString("en-KE");
  if (source === input) {
    const caret = input.selectionStart ?? input.value.length;
    const digitsBefore = input.value.slice(0, caret).replace(/\D/g, "").length;
    input.value = formatted;
    let pos = 0;
    let seen = 0;
    while (pos < formatted.length && seen < digitsBefore) {
      if (/\d/.test(formatted[pos])) seen += 1;
      pos += 1;
    }
    input.setSelectionRange(pos, pos);
  } else {
    input.value = formatted;
  }
  const sliderValue = Math.min(state.value, KE_TAX.sliderMax);
  if (source !== slider) slider.value = sliderValue;
  slider.style.setProperty("--fill", `${(sliderValue / KE_TAX.sliderMax) * 100}%`);
  panel.querySelector(".tax-field-label").textContent = taxFieldLabel(state.mode);
  panel.querySelector(".tax-results").innerHTML = panel.classList.contains("tax-compact") ? renderTaxCompactResults(p) : renderTaxResults(p);
}

function syncAllTaxPanels(state, sourcePanel = null, sourceElement = null) {
  document.querySelectorAll(".tax-panel").forEach(panel => {
    panel.dataset.taxMode = state.mode;
    panel.querySelectorAll("[data-tax-mode-btn]").forEach(button => {
      const active = button.dataset.taxModeBtn === state.mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    syncTaxPanel(panel, state, panel === sourcePanel ? sourceElement : null);
  });
}

document.addEventListener("click", event => {
  if (event.target.closest("[data-budget-list-toggle]")) {
    budgetListExpanded = !budgetListExpanded;
    refreshFinancialPage();
    return;
  }
  if (event.target.closest("[data-spending-list-toggle]")) {
    spendingListExpanded = !spendingListExpanded;
    refreshFinancialPage();
    return;
  }
  const tab = event.target.closest("[data-power-tab]");
  if (!tab) return;
  const workspace = tab.closest(".power-desktop-workspace");
  if (!workspace) return;
  const selected = tab.dataset.powerTab;
  activePowerTab = selected;
  workspace.querySelectorAll("[data-power-tab]").forEach(button => {
    const active = button === tab;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  });
  workspace.querySelectorAll("[data-power-panel]").forEach(panel => {
    panel.hidden = panel.dataset.powerPanel !== selected;
  });
});

document.addEventListener("keydown", event => {
  const tab = event.target.closest("[data-power-tab]");
  if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const tabs = [...tab.closest("[data-power-tablist]").querySelectorAll("[data-power-tab]")];
  const index = tabs.indexOf(tab);
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  event.preventDefault();
  tabs[next].focus();
  tabs[next].click();
});

// Keep the expanded and compact tax widgets synced while a user edits an input.
document.addEventListener("input", event => {
  const el = event.target;
  if (!(el instanceof HTMLInputElement) || !el.matches(".tax-input, .tax-slider")) return;
  const panel = el.closest(".tax-panel");
  if (!panel) return;
  const digits = el.classList.contains("tax-slider") ? el.value : el.value.replace(/\D/g, "");
  const state = { mode: panel.dataset.taxMode === "net" ? "net" : "gross", value: Math.min(Number(digits) || 0, 99999999) };
  saveTaxState(state);
  syncAllTaxPanels(state, panel, el);
});

// Handle tax-widget collapse, gross/net mode changes, and income shortcuts.
document.addEventListener("click", event => {
  const taxToggle = event.target.closest("[data-tax-toggle]");
  const modeButton = event.target.closest("[data-tax-mode-btn]");
  const useIncome = event.target.closest("[data-tax-use-income]");
  if (!taxToggle && !modeButton && !useIncome) return;
  const panel = event.target.closest(".tax-panel");
  if (!panel) return;
  if (taxToggle) {
    const expanded = panel.classList.toggle("tax-collapsed") === false;
    taxToggle.setAttribute("aria-expanded", String(expanded));
    taxToggle.querySelector("span").textContent = expanded ? "Close calculator" : "Open calculator";
    return;
  }
  const current = { mode: panel.dataset.taxMode === "net" ? "net" : "gross", value: Number(panel.querySelector(".tax-input").value.replace(/\D/g, "")) || 0 };

  if (modeButton) {
    const mode = modeButton.dataset.taxModeBtn === "net" ? "net" : "gross";
    if (mode === current.mode) return;
    const p = taxScenario(current);
    const state = { mode, value: mode === "net" ? p.net : p.gross };
    saveTaxState(state);
    syncAllTaxPanels(state, panel, null);
    return;
  }

  const logged = Math.round(getLoggedGrossIncome());
  if (!logged) {
    showToast("Add your salary in Power-Up first, then use it here.");
    return;
  }
  const state = { mode: "gross", value: logged };
  saveTaxState(state);
  syncAllTaxPanels(state, panel, null);
});

function renderTaxCompactResults(p) {
  const pct = value => (p.gross > 0 ? (value / p.gross) * 100 : 0);
  const takeHomePct = pct(p.net);
  const items = [
    { key: "paye", label: "PAYE", amount: p.paye },
    { key: "nssf", label: "NSSF", amount: p.nssf },
    { key: "shif", label: "SHIF", amount: p.shif },
    { key: "ahl", label: "Housing Levy", amount: p.ahl }
  ];
  const bar = p.gross > 0
    ? [{ key: "net", label: "Take-home", amount: p.net }, ...items].map(item =>
        `<span style="flex:${Math.max(item.amount, 0)} 1 0;background:${taxColors[item.key]}" title="${item.label}: ${formatKsh(item.amount)}"></span>`).join("")
    : "";
  return `
    <div class="tax-hero">
      <div class="tax-hero-ring" role="img" aria-label="Take-home is ${Math.round(takeHomePct)}% of gross pay">
        ${taxRing(takeHomePct / 100, 52, 11, taxColors.net)}
        <div class="tax-hero-center"><strong>${p.gross > 0 ? Math.round(takeHomePct) : 0}%</strong><span>TAKE-HOME</span></div>
      </div>
      <div class="tax-hero-figures" role="status">
        <div class="tax-net"><span>NET PAY</span><strong>${formatKsh(p.net)}</strong></div>
        <div><span>GROSS · DEDUCTIONS</span><strong>${formatKsh(p.gross)} · −${formatKsh(p.deductions)}</strong></div>
      </div>
    </div>
    <div class="tax-bar" aria-hidden="true">${bar}</div>
    <div class="tax-legend">
      ${items.map(item => `<span><i style="background:${taxColors[item.key]}"></i>${item.label}<strong>${formatKsh(item.amount)}</strong></span>`).join("")}
    </div>`;
}

// Contact page: team directory, availability helpers, and a simple message form.
const supportChannels = [
  { dept: "Support", detail: "Help using NetraOS", email: "hello@netraos.co.ke", hours: "Mon – Fri, 08:00 – 18:00", sla: "Within 2 hours", window: { start: 8, end: 18 } },
  { dept: "Security & Privacy", detail: "Privacy and security questions", email: "security@netraos.io", hours: "Always monitored", sla: "Within 30 minutes", window: null },
  { dept: "Partnerships", detail: "Integrations and collaboration", email: "integrations@netraos.io", hours: "Mon – Fri, 09:00 – 17:00", sla: "Within 24 hours", window: { start: 9, end: 17 } },
  { dept: "Press & Media", detail: "Interviews and media enquiries", email: "press@netraos.io", hours: "Mon – Fri, 09:00 – 17:00", sla: "Within 48 hours", window: { start: 9, end: 17 } }
];

const contactDestinations = {
  support: { label: "General support", to: "hello@netraos.co.ke", tag: "Support" },
  bug: { label: "Report a problem", to: "hello@netraos.co.ke", tag: "Problem report" },
  security: { label: "Security or privacy", to: "security@netraos.io", tag: "Security" },
  partnerships: { label: "Partnerships", to: "integrations@netraos.io", tag: "Partnership" },
  press: { label: "Press & media", to: "press@netraos.io", tag: "Press" }
};

function nairobiNow() {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
    const get = type => parts.find(part => part.type === type)?.value;
    const day = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[get("weekday")];
    return { day, hour: (Number(get("hour")) % 24) + Number(get("minute")) / 60 };
  } catch {
    return null;
  }
}

function channelStatus(channel) {
  if (!channel.window) return { label: "Available", open: true };
  const now = nairobiNow();
  if (!now) return { label: "", open: false };
  const open = now.day >= 1 && now.day <= 5 && now.hour >= channel.window.start && now.hour < channel.window.end;
  return { label: open ? "Available now" : "Currently closed", open };
}

function renderContactSocialShare(className = "") {
  return `<section class="cx-social-share ${className}" aria-label="Follow and share NetraOS">
    <div class="cx-social-copy"><strong>Follow &amp; share NetraOS</strong><span>Stay connected or pass NetraOS along.</span></div>
    <div class="cx-social-actions">
      ${renderSocialLinks("footer-social-links cx-social-links")}
      <button class="cx-share-app" type="button" data-share-app aria-label="Share NetraOS" title="Share NetraOS"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.4"/></svg><span>Share</span></button>
    </div>
  </section>`;
}

function renderContactPage() {
  const team = supportChannels.map(channel => {
    const status = channelStatus(channel);
    return `
      <li class="cx-team-row">
        <div class="cx-team-main">
          <strong>${channel.dept}</strong>
          <span>${channel.detail}</span>
          <a href="mailto:${channel.email}">${channel.email}</a>
        </div>
        <div class="cx-team-meta">
          <span>${channel.hours}</span>
          <span>${channel.sla}</span>
          ${status.label ? `<em class="${status.open ? "open" : "closed"}"><i></i>${status.label}</em>` : ""}
        </div>
      </li>`;
  }).join("");

  return `
    <section class="contact-page cx-page">
      <header class="cx-heading">
        <div class="cx-heading-copy">
          <span class="cx-heading-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20.5 11.5a8 8 0 0 1-8 8 8.5 8.5 0 0 1-3.5-.8L4 20l1.5-4a8 8 0 1 1 15-4.5Z"/><circle cx="8.5" cy="12" r=".9"/><circle cx="12.5" cy="12" r=".9"/><circle cx="16.5" cy="12" r=".9"/></svg></span>
          <div class="cx-heading-text">
            <div class="eyebrow"><span class="eyebrow-line"></span> CONTACT</div>
            <h1>Get in touch.</h1>
            <p class="welcome-sub">Questions? Send a message or browse quick answers.</p>
          </div>
        </div>
      </header>

      <nav class="cx-mobile-tabs" role="tablist" aria-label="Contact options">
        <button type="button" role="tab" class="is-active" data-contact-tab="message" aria-selected="true" aria-controls="cx-layout">Send a Message</button>
        <button type="button" role="tab" data-contact-tab="faq" aria-selected="false" aria-controls="cx-layout">FAQs</button>
      </nav>
      ${renderContactSocialShare("cx-social-share-mobile")}
      <section class="cx-layout" id="cx-layout" data-contact-view="message">
        <form class="panel cx-form" data-contact-form novalidate aria-label="Send us a message">
          <h2>Send us a message</h2>
          <p class="cx-form-lead">We'll open a message to the right team in your email app.</p>
          <label class="cx-field"><span>Your name</span><input name="handle" type="text" maxlength="80" autocomplete="name" placeholder="Full name" required></label>
          <label class="cx-field"><span>Email</span><input name="email" type="email" maxlength="254" autocomplete="email" placeholder="you@example.com" required></label>
          <label class="cx-field"><span>Topic <small>(optional)</small></span>
            <select name="dest">${Object.entries(contactDestinations).map(([key, dest]) => `<option value="${key}">${dest.label}</option>`).join("")}</select>
          </label>
          <label class="cx-field"><span>Message</span><textarea name="payload" maxlength="2000" rows="6" placeholder="How can we help?" required></textarea></label>
          <div class="cx-actions">
            <button class="cx-send" type="submit"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/></svg>Send message</button>
          </div>
          <p class="cx-status" role="status" aria-live="polite"></p>
          <p class="cx-note">For your safety, never include your PIN, M-Pesa credentials or security keys in a message.</p>
        </form>

        <aside class="cx-side">
          <article class="panel cx-card">
            <h2>Reach us directly</h2>
            <ul class="cx-lines">
              <li><span class="cx-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h3l2 5-2 1.5a14 14 0 0 0 4.5 4.5L16 12l5 2v3c0 1.1-.9 2-2 2C10.7 19 5 13.3 5 6c0-1.7.8-3 2-3Z"/></svg>Phone</span><a href="tel:+254700000988">+254 (0) 700 000 988</a></li>
              <li><span class="cx-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4.4 8-12a8 8 0 1 0-16 0c0 7.6 8 12 8 12Z"/><circle cx="12" cy="10" r="2.5"/></svg>WhatsApp</span><a href="https://wa.me/254799000988" target="_blank" rel="noopener">+254 (0) 799 000 988</a></li>
              <li><span class="cx-label"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>Email</span><a href="mailto:hello@netraos.co.ke">hello@netraos.co.ke</a></li>
              <li><span class="cx-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-3h4v3"/></svg>Office</span><address>NetraOS Technologies Lab<br>The Mirage Towers, 8th Floor, Tower 2<br>Chiromo Road, Westlands<br>Nairobi, Kenya<br>P.O. Box 40100 - 00100</address></li>
            </ul>
            ${renderContactSocialShare("cx-social-share-desktop")}
          </article>
          <section class="panel cx-card cx-faq" aria-labelledby="cx-faq-title">
            <h2 id="cx-faq-title">Frequently asked questions</h2>
            <div class="faq-list cx-faq-list">
              <article class="faq-item" data-contact-faq-item><button class="faq-q" type="button" aria-expanded="false" aria-controls="contact-faq-asset"><span class="faq-q-text">How do I add an asset?</span><span class="faq-q-icon" aria-hidden="true">+</span></button><div class="faq-a" id="contact-faq-asset" role="region"><div class="faq-a-inner"><p>Open Inventory, choose Add Item, select Asset, then enter its name, value and account or source.</p></div></div></article>
              <article class="faq-item" data-contact-faq-item><button class="faq-q" type="button" aria-expanded="false" aria-controls="contact-faq-tax"><span class="faq-q-text">How is take-home pay calculated?</span><span class="faq-q-icon" aria-hidden="true">+</span></button><div class="faq-a" id="contact-faq-tax" role="region"><div class="faq-a-inner"><p>The Power-Up calculator estimates PAYE, NSSF, SHIF and the Affordable Housing Levy from your gross pay.</p></div></div></article>
              <article class="faq-item" data-contact-faq-item><button class="faq-q" type="button" aria-expanded="false" aria-controls="contact-faq-access"><span class="faq-q-text">Can NetraOS access my bank or M-Pesa?</span><span class="faq-q-icon" aria-hidden="true">+</span></button><div class="faq-a" id="contact-faq-access" role="region"><div class="faq-a-inner"><p>No. You enter balances yourself; NetraOS does not connect to your bank or M-Pesa account.</p></div></div></article>
              <article class="faq-item" data-contact-faq-item><button class="faq-q" type="button" aria-expanded="false" aria-controls="contact-faq-delete-account"><span class="faq-q-text">How do I permanently delete my account?</span><span class="faq-q-icon" aria-hidden="true">+</span></button><div class="faq-a" id="contact-faq-delete-account" role="region"><div class="faq-a-inner"><p>In Settings, choose <b>Delete account permanently</b>, re-enter your password, and type <b>DELETE</b> to confirm. Download a backup first; this can’t be undone.</p></div></div></article>
            </div>
          </section>
        </aside>
      </section>

    </section>
    ${renderAppFooter()}`;
}

// Validate contact form details and hand the message to the user's email program.
document.addEventListener("submit", event => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches("[data-contact-form]")) return;
  event.preventDefault();
  const status = form.querySelector(".cx-status");
  const setStatus = (text, error = false) => {
    status.textContent = text;
    status.classList.toggle("error", error);
  };
  const data = new FormData(form);
  const handle = String(data.get("handle") || "").trim();
  const replyEmail = String(data.get("email") || "").trim();
  const payload = String(data.get("payload") || "").trim();
  const dest = contactDestinations[String(data.get("dest"))] || contactDestinations.support;
  if (!handle) { setStatus("Please enter your name.", true); form.elements.handle.focus(); return; }
  if (!replyEmail) { setStatus("Please enter your email address.", true); form.elements.email.focus(); return; }
  if (!form.elements.email.validity.valid) { setStatus("Please enter a valid email address.", true); form.elements.email.focus(); return; }
  if (payload.length < 10) { setStatus("Please write a little more so we can help.", true); form.elements.payload.focus(); return; }
  const subject = `[${dest.tag}] NetraOS message from ${handle}`;
  const body = `${payload}\n\n— ${handle}\nReply to: ${replyEmail}`;
  window.location.href = `mailto:${dest.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  setStatus(`Opening your email app, addressed to ${dest.to}.`);
});

document.addEventListener("click", event => {
  const shareButton = event.target.closest("button[data-share-app]");
  if (shareButton) {
    shareNetraApp();
    return;
  }
  const tab = event.target.closest("button[data-contact-tab]");
  if (!tab) return;
  const layout = document.querySelector("#cx-layout");
  if (!layout) return;
  const view = tab.dataset.contactTab;
  if (!["message", "faq"].includes(view)) return;
  layout.dataset.contactView = view;
  document.querySelectorAll("button[data-contact-tab]").forEach(button => {
    const selected = button === tab;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-selected", String(selected));
  });
});

async function shareNetraApp() {
  const url = new URL(window.location.href);
  url.hash = "";
  const shareData = { title: "NetraOS", text: "Plan, track, and grow your finances with NetraOS.", url: url.href };
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(shareData.url);
    showToast("NetraOS link copied. Share it with someone.");
  } catch {
    window.prompt("Copy this link to share NetraOS:", shareData.url);
  }
}

// Shared popover menus and toast messages provide lightweight app feedback.
let activeMenuTrigger = null;

function closePopover() {
  document.querySelector(".action-popover")?.remove();
  activeMenuTrigger?.setAttribute("aria-expanded", "false");
  activeMenuTrigger = null;
}

document.addEventListener("pointerdown", event => {
  const menu = document.querySelector(".action-popover");
  if (!menu || menu.contains(event.target) || activeMenuTrigger?.contains(event.target)) return;
  closePopover();
}, true);

window.addEventListener("resize", closePopover);
window.addEventListener("scroll", closePopover, { passive: true });

function showToast(message) {
  document.querySelector(".dashboard-toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "dashboard-toast";
  toast.setAttribute("role", "status");
  toast.textContent = message;
  document.body.append(toast);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.remove(), 2800);
}

function getInAppNotifications() {
  try {
    const items = JSON.parse(appStorage.getItem(notificationStorageKey) || "[]");
    return Array.isArray(items) ? items.filter(item => item && typeof item === "object" && typeof item.id === "string").slice(0, 50) : [];
  } catch { return []; }
}

function saveInAppNotifications(items) {
  try { appStorage.setItem(notificationStorageKey, JSON.stringify(items.slice(0, 50))); } catch { /* In-app notices are best-effort when browser storage is full. */ }
  updateNotificationBadge();
}

function updateNotificationBadge() {
  const button = document.querySelector(".notification-toggle");
  if (!button) return;
  const unread = getInAppNotifications().filter(item => !item.read).length;
  let badge = button.querySelector("b");
  if (!unread) {
    badge?.remove();
    button.setAttribute("aria-label", "Notifications");
    button.title = "Notifications";
    return;
  }
  if (!badge) {
    badge = document.createElement("b");
    badge.setAttribute("aria-hidden", "true");
    button.append(badge);
  }
  badge.textContent = unread > 9 ? "9+" : String(unread);
  button.setAttribute("aria-label", `Notifications, ${unread} unread`);
  button.title = `${unread} unread notification${unread === 1 ? "" : "s"}`;
}

const notificationKeysStorageKey = "netraos-notification-keys-v1";
let suppressNotificationChecks = false;

function readNotificationKeys() {
  try { return JSON.parse(appStorage.getItem(notificationKeysStorageKey) || "{}") || {}; } catch { return {}; }
}

function rememberNotificationKey(key) {
  if (!key) return;
  const keys = readNotificationKeys();
  const cutoff = Date.now() - 90 * 86400000;
  Object.keys(keys).forEach(name => { if (keys[name] < cutoff) delete keys[name]; });
  keys[key] = Date.now();
  try { appStorage.setItem(notificationKeysStorageKey, JSON.stringify(keys)); } catch { /* The visible list still prevents repeats. */ }
}

function createInAppNotification({ title, body, page = "Power-Up", actionLabel = "", actionTarget = "", dedupeKey = "", preference = "" }) {
  // Re-checking the dashboard (for example when the insight card changes) must never raise alerts.
  if (suppressNotificationChecks) return;
  if (preference && getStoredSettings()[preference] === false) return;
  // A notice that was already sent stays sent, even after it is read or cleared.
  const sentAt = dedupeKey ? readNotificationKeys()[dedupeKey] : 0;
  if (sentAt && Date.now() - sentAt < 30 * 86400000) return;
  const items = getInAppNotifications();
  const cutoff = Date.now() - 30 * 86400000;
  if (dedupeKey && items.some(item => item.dedupeKey === dedupeKey && Date.parse(item.createdAt) > cutoff)) return;
  items.unshift({
    id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title, body, page, actionLabel, actionTarget, dedupeKey, createdAt: new Date().toISOString(), read: false
  });
  saveInAppNotifications(items);
  rememberNotificationKey(dedupeKey);
  if (document.querySelector(".notification-center")) renderNotificationCenter();
}

// What next month looks like: expected income from the income calendar, set against the
// budget (or recent spending) and the monthly pace your goals need.
function getNextMonthIncomePlan() {
  const today = new Date();
  const next = new Date(today.getFullYear(), today.getMonth() + 1, 1, 12);
  const nextKey = monthKey(next);
  const power = getPowerUpData();
  const sources = power.incomes.filter(item => incomeExpectedInMonth(item, nextKey));
  const income = sources.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  if (income <= 0) return null;
  const budgetNext = budgetTotalForMonth(power.budgets, nextKey);
  const needs = budgetNext > 0 ? budgetNext : actualSpendingForMonth(power.spending, monthKey(today));
  const engine = getMilestonesEngine(getQuests());
  const goals = Math.ceil(engine.monthly || 0);
  const room = income - needs;
  const goalShare = Math.max(0, Math.min(goals, room));
  return {
    nextKey,
    monthName: next.toLocaleDateString(undefined, { month: "long" }),
    income,
    sources,
    needs,
    usedBudget: budgetNext > 0,
    room,
    goalShare,
    buffer: Math.max(0, room - goalShare),
    topName: engine.top?.name || ""
  };
}

function nextMonthIncomeText(plan) {
  const names = plan.sources.slice(0, 3).map(item => item.name).join(", ") + (plan.sources.length > 3 ? ` and ${plan.sources.length - 3} more` : "");
  const base = plan.usedBudget ? "your budget" : "your usual spending";
  let advice;
  if (plan.needs <= 0) {
    advice = "Add a budget in Power-Up and we’ll show you how to split it.";
  } else if (plan.room < 0) {
    advice = `That’s ${formatKsh(-plan.room)} short of ${base} (${formatKsh(plan.needs)}). Trim a budget line or plan some extra income.`;
  } else {
    advice = `A simple plan: ${formatKsh(plan.needs)} for ${base}${plan.goalShare > 0 ? `, ${formatKsh(plan.goalShare)} toward your goals${plan.topName ? ` (start with ${plan.topName})` : ""}` : ""}${plan.buffer > 0 ? `, and keep ${formatKsh(plan.buffer)} as a buffer` : ""}.`;
  }
  return { title: `${formatKsh(plan.income)} expected in ${plan.monthName}`, body: `From ${names}. ${advice}`, advice };
}

// In the last week of the month, tell the user what is coming next month and how to plan it.
function notifyNextMonthIncome() {
  const today = new Date();
  const daysLeft = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate();
  if (daysLeft > 7) return;
  const plan = getNextMonthIncomePlan();
  if (!plan) return;
  const text = nextMonthIncomeText(plan);
  createInAppNotification({
    title: text.title,
    body: text.body,
    page: "Power-Up",
    actionLabel: "Open income calendar",
    actionTarget: "Power-Up:income",
    dedupeKey: `next-month-income:${plan.nextKey}:${Math.round(plan.income)}`,
    preference: "monthlyReminders"
  });
}

function notifyIncomingIncomeSources() {
  const month = monthKey();
  const incoming = getPowerUpData().incomes.filter(item => incomeExpectedInMonth(item, month));
  if (incoming.length < 2) return;
  const names = incoming.slice(0, 3).map(item => item.name).join(", ") + (incoming.length > 3 ? ` and ${incoming.length - 3} more` : "");
  createInAppNotification({
    title: `${incoming.length} payments on the way`,
    body: `${names} are all expected this month. Record each one when it lands.`,
    page: "Power-Up",
    actionLabel: "Open income calendar",
    actionTarget: "Power-Up:income",
    dedupeKey: `incoming-sources:${month}:${incoming.map(item => item.id).sort().join("|")}`,
    preference: "monthlyReminders"
  });
}

function buildBudgetRuleSuggestion(netMonthlyIncome) {
  const income = Math.max(0, Number(netMonthlyIncome) || 0);
  if (!income) return "";
  const power = getPowerUpData();
  const month = monthKey();
  const budgetFor = category => budgetTotalForMonth(power.budgets.filter(item => item.recurring !== false), month, category);
  const recurringMonthlyExpenses = budgetTotalForMonth(
    power.budgets.filter(item => item.recurring !== false && !["Savings", "Investments"].includes(item.category)),
    month
  );
  const essentials = budgetFor("Housing") + budgetFor("Food & groceries") + budgetFor("Insurance");
  const essentialLimit = income * 0.55;
  const monthlyRentCap = income / 6;
  const rentPlan = power.budgets
    .filter(item => budgetAppliesInMonth(item, month) && item.category === "Housing" && /\brent\b/i.test(item.name || ""))
    .reduce((total, item) => total + Number(item.amount || 0), 0);
  const activeDebt = getInventoryEntries().some(item => item.type === "liability" && Number(item.amount) > 0);
  const quests = getQuests();
  const emergencyFund = quests.find(quest => quest.category === "Emergency Buffer" || /emergency fund/i.test(quest.name || ""));
  const emergencyFundTarget = recurringMonthlyExpenses > 0 ? recurringMonthlyExpenses * 6 : Number(emergencyFund?.target || 0);
  const emergencyFundSaved = Number(emergencyFund?.current || 0);
  const emergencyFundRemaining = Math.max(0, emergencyFundTarget - emergencyFundSaved);
  const emergencyFundComplete = emergencyFundTarget > 0 && emergencyFundRemaining === 0;
  const activeGoals = activeQuests(quests);
  const goalMonths = quest => quest.deadline && quest.deadline > localDateValue() ? monthsUntil(quest.deadline) : null;
  const shortGoals = activeGoals.filter(quest => quest !== emergencyFund && goalMonths(quest) !== null && goalMonths(quest) <= 36);
  const longGoals = activeGoals.filter(quest => quest !== emergencyFund && goalMonths(quest) !== null && goalMonths(quest) >= 60);
  const priorityWeight = quest => Math.max(1, 4 - questPriorityTier(quest.category));
  const byPriority = (a, b) => questPriorityTier(a.category) - questPriorityTier(b.category) || (goalMonths(a) ?? 9999) - (goalMonths(b) ?? 9999);
  const shareByPriority = (amount, goals) => {
    const weightTotal = goals.reduce((total, quest) => total + priorityWeight(quest), 0);
    return goals.map(quest => ({ quest, amount: weightTotal ? amount * priorityWeight(quest) / weightTotal : 0 }));
  };

  const shortTermAmount = income * 0.15;
  const shortShares = [];
  let shortReserve = 0;
  if (!emergencyFundComplete) {
    const emergencyShare = shortTermAmount * 0.8;
    const otherGoalShare = shortTermAmount - emergencyShare;
    shortShares.push({ quest: emergencyFund, label: emergencyFund?.name || "Emergency fund reserve", amount: emergencyShare });
    if (shortGoals.length) shortShares.push(...shareByPriority(otherGoalShare, shortGoals));
    else shortReserve = otherGoalShare;
  } else if (shortGoals.length) {
    const ranked = [...shortGoals].sort(byPriority);
    const top = ranked[0];
    shortShares.push({ quest: top, amount: shortTermAmount * 0.6 });
    const remaining = shortTermAmount * 0.4;
    if (ranked.length > 1) shortShares.push(...shareByPriority(remaining, ranked.slice(1)));
    else shortReserve = remaining;
  } else {
    shortReserve = shortTermAmount;
  }

  const longTermAmount = income * 0.15;
  const longShares = longGoals.length ? shareByPriority(longTermAmount, longGoals) : [];
  const longReserve = longGoals.length ? 0 : longTermAmount;
  const amountLines = shares => shares.map(({ quest, label, amount }) => `${label || quest?.name || "Goal"}: ${formatKsh(Math.round(amount))}`).join(", ");
  const plannedEssentialPercent = income ? essentials / income * 100 : 0;
  const lines = [
    `Suggested monthly split from ${formatKsh(income)} net income: essentials up to 55% (${formatKsh(essentialLimit)}); ${activeDebt ? "debt payments" : "investments"} 10% (${formatKsh(income * 0.1)}); short-term goals 15% (${formatKsh(shortTermAmount)}); long-term goals 15% (${formatKsh(longTermAmount)}); flexible spending 5% (${formatKsh(income * 0.05)}).`,
    recurringMonthlyExpenses > 0
      ? `Emergency fund target: 6 months of recurring monthly expenses (${formatKsh(recurringMonthlyExpenses)} × 6) = ${formatKsh(emergencyFundTarget)}. Saved: ${formatKsh(emergencyFundSaved)}; still needed: ${formatKsh(emergencyFundRemaining)}. Savings and investment budget lines are excluded. Create or update your Emergency Buffer quest target to match.`
      : "Add recurring monthly expense budgets to calculate a six-month emergency fund target.",
    `Short term: ${!emergencyFundComplete ? `80% (${formatKsh(shortTermAmount * 0.8)}) to ${emergencyFund?.name || "an emergency fund reserve"}${shortGoals.length ? `, remaining 20% by goal priority (${amountLines(shortShares.slice(1))})` : `; hold the remaining 20% (${formatKsh(shortReserve)}) in short-term savings`}` : shortGoals.length ? `60% to the highest-priority goal (${amountLines(shortShares.slice(0, 1))})${shortShares.length > 1 ? `; remaining 40% shared by priority (${amountLines(shortShares.slice(1))})` : `; hold the unassigned 40% (${formatKsh(shortReserve)}) in short-term savings`}` : `no eligible goals yet; hold the full ${formatKsh(shortReserve)} in short-term savings`}.`,
    longShares.length ? `Split the long-term allocation by goal priority: ${amountLines(longShares)}. Keep it for 5+ year goals.` : `No 5+ year goal is eligible yet; hold ${formatKsh(longReserve)} in a long-term reserve and set goal deadlines.`,
    `Annual rent cap: ${formatKsh(income * 2)} (about ${formatKsh(monthlyRentCap)} per month).`
  ];

  if (essentials > 0) {
    const over = essentials - essentialLimit;
    lines.push(over > 0
      ? `Your planned housing, food, and insurance exceed the 55% ceiling by ${formatKsh(over)} (${plannedEssentialPercent.toFixed(1)}% of income). Review rent and housing, grocery costs, and insurance options; protect necessary food and coverage. If the costs cannot change now, temporarily reduce flexible spending and goal contributions while you work toward the safe zone.`
      : `Your planned housing, food, and insurance use ${plannedEssentialPercent.toFixed(1)}% of income, within the 55% ceiling.`);
  } else {
    lines.push("Add separate Housing, Food & groceries, and Insurance budgets to check whether essentials fit the 55% ceiling.");
  }
  if (rentPlan > monthlyRentCap) {
    lines.push(`Your planned rent exceeds its cap by ${formatKsh(rentPlan - monthlyRentCap)} per month; consider a lower-cost housing option or renegotiating rent.`);
  } else if (!rentPlan) {
    lines.push("Add a Housing budget line named Rent to check it against the rent cap.");
  }
  if (shortReserve || longReserve) lines.push("Add goal deadlines to classify targets: within 3 years for short-term, or 5+ years for long-term.");
  return lines.join(" ");
}

function notifyBudgetRuleSuggestion() {
  if (getStoredSettings().monthlyReminders === false) return;
  const power = getPowerUpData();
  const month = monthKey();
  const netIncome = incomeForecastForMonth(power.incomes, month);
  if (netIncome <= 0) return;
  const recurringExpenses = budgetTotalForMonth(power.budgets.filter(item => item.recurring !== false && !["Savings", "Investments"].includes(item.category)), month);
  const essentialBudgets = ["Housing", "Food & groceries", "Insurance"].map(category => budgetTotalForMonth(power.budgets.filter(item => item.recurring !== false), month, category));
  const rentBudget = power.budgets.filter(item => item.recurring !== false && budgetAppliesInMonth(item, month) && item.category === "Housing" && /\brent\b/i.test(item.name || "")).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const hasDebt = getInventoryEntries().some(item => item.type === "liability" && Number(item.amount) > 0);
  const goals = getQuests().map(quest => ({
    id: quest.id,
    category: quest.category || "",
    deadline: quest.deadline || "",
    target: Number(quest.target || 0),
    complete: questProgress(quest) >= 100
  })).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const emergencyGoal = getQuests().find(quest => quest.category === "Emergency Buffer" || /emergency fund/i.test(quest.name || ""));
  const emergencyTarget = recurringExpenses > 0 ? recurringExpenses * 6 : Number(emergencyGoal?.target || 0);
  const emergencySaved = Number(emergencyGoal?.current || 0);
  const emergencyComplete = emergencyTarget > 0 && emergencySaved >= emergencyTarget;
  const fingerprintSource = JSON.stringify({ month, netIncome, recurringExpenses, essentialBudgets, rentBudget, hasDebt, goals, emergencyComplete });
  let fingerprint = 2166136261;
  for (let index = 0; index < fingerprintSource.length; index += 1) fingerprint = Math.imul(fingerprint ^ fingerprintSource.charCodeAt(index), 16777619);
  const essentialLimit = netIncome * 0.55;
  const essentials = essentialBudgets.reduce((sum, amount) => sum + amount, 0);
  const message = essentials > essentialLimit
    ? "Your essential bills are above the suggested range. Open your plan for a few ideas to make room."
    : emergencyTarget > 0 && !emergencyComplete
      ? "Your emergency fund is still building toward six months of expenses. Open your plan for the next step."
      : rentBudget > netIncome / 6
        ? "Your rent is above the suggested limit for your income. Open your plan to review it."
        : "Your monthly plan is ready. Open it for a few clear next steps.";
  const emergencyQuestForAction = getQuests().find(quest => quest.category === "Emergency Buffer" || /emergency fund/i.test(quest.name || ""));
  const exactAction = message.includes("emergency fund")
    ? { page: "Quests", label: emergencyQuestForAction ? "Open emergency goal" : "Create emergency goal", target: `Quests:${emergencyQuestForAction?.id || "add"}` }
    : { page: "Power-Up", label: "Review budget", target: "Power-Up:budget" };
  const dedupeKey = `budget-rule-55-10-15-15-5:${month}:${(fingerprint >>> 0).toString(36)}`;
  const existingNotifications = getInAppNotifications();
  let migrated = false;
  existingNotifications.forEach(item => {
    if (!String(item.dedupeKey || "").startsWith("budget-rule-55-10-15-15-5:") || item.dedupeKey === dedupeKey) return;
    if (item.body !== "Your monthly plan has changed. Open it to see the latest next steps.") {
      item.title = "Monthly plan update";
      item.body = "Your monthly plan has changed. Open it to see the latest next steps.";
      item.actionLabel = exactAction.label;
      item.actionTarget = exactAction.target;
      item.page = exactAction.page;
      migrated = true;
    }
  });
  if (migrated) saveInAppNotifications(existingNotifications);
  const existingCurrent = existingNotifications.find(item => item.dedupeKey === dedupeKey);
  if (existingCurrent) {
    existingCurrent.title = "A quick look at your monthly plan";
    existingCurrent.body = message;
    existingCurrent.actionLabel = exactAction.label;
    existingCurrent.actionTarget = exactAction.target;
    existingCurrent.page = exactAction.page;
    saveInAppNotifications(existingNotifications);
    if (document.querySelector(".notification-center")) renderNotificationCenter();
    return;
  }
  createInAppNotification({
    title: "A quick look at your monthly plan",
    body: message,
    page: exactAction.page,
    actionLabel: exactAction.label,
    actionTarget: exactAction.target,
    dedupeKey,
    preference: "monthlyReminders"
  });
}

function renderNotificationCenter() {
  const center = document.querySelector(".notification-center");
  if (!center) return;
  const items = getInAppNotifications();
  const unread = items.filter(item => !item.read).length;
  const selected = activeNotificationId ? items.find(item => item.id === activeNotificationId) : null;
  if (activeNotificationId && !selected) activeNotificationId = "";
  const dateLabel = item => escapeHTML(new Date(item.createdAt).toLocaleString([], { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }));
  const action = item => item.actionLabel && item.actionTarget ? `<button class="notification-detail-action" type="button" data-notification-action="${escapeHTML(item.id)}">${escapeHTML(item.actionLabel)} <span aria-hidden="true">↗</span></button>` : "";
  const heading = selected
    ? `<header class="notification-center-heading notification-detail-heading"><button type="button" data-notification-back aria-label="Back to notifications">← <span>All notifications</span></button><div><strong>Notification</strong><span>${unread ? `${unread} unread` : "You’re all caught up"}</span></div></header>`
    : `<header class="notification-center-heading"><div><strong>Notifications</strong><span>${unread ? `${unread} unread` : "You’re all caught up"}</span></div><div class="notification-center-actions"><button type="button" data-notification-read-all ${unread ? "" : "disabled"}>Mark all read</button><button type="button" data-notification-clear-all ${items.length ? "" : "disabled"}>Clear all</button></div></header>`;
  const content = selected
    ? `<article class="notification-detail"><div class="notification-detail-meta"><span class="notification-detail-mark" aria-hidden="true">✓</span><time>${dateLabel(selected)}</time></div><h2>${escapeHTML(selected.title || "Update")}</h2><p>${escapeHTML(selected.body || "")}</p>${action(selected)}</article>`
    : items.length
      ? `<div class="notification-center-list">${items.slice(0, 12).map(item => `<article class="notification-item ${item.read ? "is-read" : "is-unread"}"><button class="notification-item-open" type="button" data-notification-open="${escapeHTML(item.id)}"><span class="notification-item-mark" aria-hidden="true">${item.read ? "✓" : "•"}</span><span class="notification-item-copy"><strong>${escapeHTML(item.title || "Update")}</strong><span>${escapeHTML(item.body || "")}</span><time>${escapeHTML(new Date(item.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</time></span></button><button class="notification-item-dismiss" type="button" data-notification-dismiss="${escapeHTML(item.id)}" aria-label="Dismiss notification">×</button></article>`).join("")}</div>`
      : `<div class="notification-center-empty"><span aria-hidden="true">♧</span><strong>No notifications yet</strong><p>Quest milestones, plan updates, and spending alerts will appear here.</p></div>`;
  center.innerHTML = `${heading}${content}`;
}

let activeNotificationId = "";

function closeNotificationCenter() {
  activeNotificationId = "";
  document.querySelector(".notification-center")?.remove();
  document.querySelector(".notification-toggle")?.setAttribute("aria-expanded", "false");
}

function toggleNotificationCenter(button) {
  if (document.querySelector(".notification-center")) {
    closeNotificationCenter();
    return;
  }
  closePopover();
  const center = document.createElement("section");
  center.className = "notification-center";
  center.setAttribute("role", "dialog");
  center.setAttribute("aria-label", "Notifications");
  center.addEventListener("click", event => {
    const dismiss = event.target.closest("[data-notification-dismiss]");
    if (dismiss) {
      event.stopPropagation();
      const id = dismiss.dataset.notificationDismiss;
      saveInAppNotifications(getInAppNotifications().filter(item => item.id !== id));
      if (activeNotificationId === id) activeNotificationId = "";
      renderNotificationCenter();
      return;
    }
    const clearAll = event.target.closest("[data-notification-clear-all]");
    if (clearAll && !clearAll.disabled) {
      event.stopPropagation();
      activeNotificationId = "";
      saveInAppNotifications([]);
      renderNotificationCenter();
    }
  });
  document.body.append(center);
  button.setAttribute("aria-expanded", "true");
  button.setAttribute("aria-haspopup", "dialog");
  const rect = button.getBoundingClientRect();
  const isPhone = window.matchMedia("(max-width: 600px)").matches;
  if (isPhone) {
    const headerBottom = document.querySelector(".app-shell .topbar")?.getBoundingClientRect().bottom || rect.bottom;
    const top = Math.max(8, headerBottom + 6);
    center.style.left = "10px";
    center.style.right = "10px";
    center.style.width = "auto";
    center.style.top = `${top}px`;
    center.style.maxHeight = `${Math.max(180, window.innerHeight - top - 12)}px`;
  } else {
    const right = Math.max(12, window.innerWidth - rect.right);
    const top = Math.min(window.innerHeight - 120, rect.bottom + 8);
    center.style.top = `${Math.max(8, top)}px`;
    center.style.right = `${right}px`;
  }
  renderNotificationCenter();
}

document.addEventListener("pointerdown", event => {
  const center = document.querySelector(".notification-center");
  if (center && !center.contains(event.target) && !event.target.closest(".notification-toggle")) closeNotificationCenter();
}, true);
window.addEventListener("resize", closeNotificationCenter);
window.addEventListener("scroll", closeNotificationCenter, { passive: true });

function openMenu(button, choices) {
  if (activeMenuTrigger === button && document.querySelector(".action-popover")) {
    closePopover();
    return;
  }
  closePopover();
  const menu = document.createElement("div");
  menu.className = "action-popover";
  menu.setAttribute("role", "menu");
  choices.forEach(choice => {
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitem");
    item.dataset.menuChoice = choice.action;
    item.textContent = choice.label;
    menu.append(item);
  });
  document.body.append(menu);
  const rect = button.getBoundingClientRect();
  const left = Math.min(rect.left, window.innerWidth - menu.offsetWidth - 12);
  const top = Math.min(rect.bottom + 8, window.innerHeight - menu.offsetHeight - 12);
  menu.style.left = Math.max(12, left) + "px";
  menu.style.top = Math.max(12, top) + "px";
  activeMenuTrigger = button;
  button.setAttribute("aria-expanded", "true");
}

// Collect dashboard values in a report-ready structure for PDF and spreadsheet exports.
function collectDashboardRows() {
  const rows = [["Dashboard item", "Value"]];
  document.querySelectorAll(".metric-card").forEach(card => {
    const label = card
      .querySelector(".metric-heading")
      ?.innerText.trim().replace(/\s+/g, " ");
    const value = card
      .querySelector(".metric-value")
      ?.innerText.trim().replace(/\s+/g, " ");

    if (label && value) {
      rows.push([label, value]);
    }
  });
  document.querySelectorAll(".quest-row").forEach(item => {
    const label = item
      .querySelector(".quest-title")
      ?.innerText.trim().replace(/\s+/g, " ");
    const value = item
      .querySelector(".quest-meta")
      ?.innerText.trim().replace(/\s+/g, " ");

    if (label && value) {
      rows.push(["Quest: " + label, value]);
    }
  });
  return rows;
}

function saveFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Auto-lock counts as set up only when a PIN exists and a timeout is chosen.
function isAutoLockSetUp(settings = getStoredSettings()) {
  return Boolean(((settings.localPinHash && settings.localPinSalt) || settings.accountPinEnabled) && settings.lockTimeoutMinutes > 0);
}

// Offer auto-lock setup 10 seconds after sign-up/sign-in. A restored session only
// sees it once per browser tab session, and never after the user opts out.
function scheduleAutoLockNudge({ force = false } = {}) {
  window.clearTimeout(autoLockNudgeTimer);
  try {
    if (force) sessionStorage.removeItem(autoLockNudgeSessionKey);
    else if (sessionStorage.getItem(autoLockNudgeSessionKey)) return;
  } catch { /* Without sessionStorage the prompt can still show once per load. */ }
  const settings = getStoredSettings();
  if (settings.autoLockPromptDismissed || isAutoLockSetUp(settings)) return;
  autoLockNudgeTimer = window.setTimeout(showAutoLockNudge, autoLockNudgeDelayMs);
}

function showAutoLockNudge() {
  const settings = getStoredSettings();
  if (appShell.hidden || settings.autoLockPromptDismissed || isAutoLockSetUp(settings)) return;
  // Never stack on top of another dialog the user is working in; try again shortly.
  if (startupNudgeShown) return;
  if (startupIsBusy()) {
    autoLockNudgeTimer = window.setTimeout(showAutoLockNudge, 5000);
    return;
  }
  startupNudgeShown = true;
  try { sessionStorage.setItem(autoLockNudgeSessionKey, "1"); } catch { /* Optional. */ }

  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog autolock-dialog";
  dialog.setAttribute("aria-labelledby", "autolock-nudge-title");
  const appAccentStyles = getComputedStyle(appShell);
  ["--green", "--gold", "--gold-bright", "--line"].forEach(token => {
    dialog.style.setProperty(token, appAccentStyles.getPropertyValue(token).trim());
  });
  dialog.innerHTML = `
    <form class="inventory-form">
      <header class="inventory-dialog-heading">
        <div>
          <span class="section-kicker">SECURITY</span>
          <h2 id="autolock-nudge-title">Lock your workspace when you step away</h2>
        </div>
        <button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button>
      </header>
      <p class="autolock-copy">Auto-lock hides your finances after a period of inactivity. Choose a four-digit PIN and how long to wait in Settings.</p>
      <label class="autolock-optout">
        <input type="checkbox" name="dismissForever">
        <span>Do not show this again</span>
      </label>
      <footer class="inventory-dialog-actions">
        <button class="inventory-cancel" type="button">Maybe later</button>
        <button class="inventory-submit" type="submit">Set up auto-lock</button>
      </footer>
    </form>`;
  document.body.append(dialog);

  const form = dialog.querySelector("form");
  const optOut = dialog.querySelector('[name="dismissForever"]');
  let goToSettings = false;
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", () => requestDialogClose(dialog));
  dialog.querySelector(".inventory-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  form.addEventListener("submit", event => {
    event.preventDefault();
    goToSettings = true;
    dialog.close();
  });
  // Every way of closing (buttons, backdrop, Escape) honours the checkbox.
  dialog.addEventListener("close", () => {
    if (optOut.checked) {
      const current = getStoredSettings();
      current.autoLockPromptDismissed = true;
      try { appStorage.setItem(settingsStorageKey, JSON.stringify(current)); } catch { showToast("Couldn’t save that preference. Please try again."); }
    }
    dialog.remove();
    if (goToSettings) navigateToAction("Settings", "autolock");
  }, { once: true });
  dialog.showModal();
  dialog.querySelector(".inventory-submit").focus();
}

// Prompt no more than once every 30 days when the user has enabled local reminders.
function maybePromptForBackup() {
  window.clearTimeout(backupPromptTimer);
  const settings = getStoredSettings();
  if (!settings.monthlyBackupPrompt) return;
  const lastPrompt = Date.parse(settings.lastBackupPromptAt || "");
  const interval = 30 * 24 * 60 * 60 * 1000;
  // setTimeout stores its delay as a signed 32-bit integer (~24.8 days). A
  // 30-day delay overflows and fires immediately, which re-armed the timer
  // and made the confirm() dialog loop forever. Cap each wait and re-check
  // whether the reminder is actually due when the timer fires.
  const maxTimerDelay = 2147483647;
  const remaining = Number.isFinite(lastPrompt) ? interval - (Date.now() - lastPrompt) : 0;
  const delay = Math.min(maxTimerDelay, Math.max(1200, remaining));
  backupPromptTimer = window.setTimeout(() => {
    const current = getStoredSettings();
    if (!current.monthlyBackupPrompt) return;
    const last = Date.parse(current.lastBackupPromptAt || "");
    const due = !Number.isFinite(last) || Date.now() - last >= interval;
    if (!due) { maybePromptForBackup(); return; }
    current.lastBackupPromptAt = new Date().toISOString();
    // If the timestamp can't be saved the reminder would repeat on every
    // page load, so skip it rather than trap the user in a prompt loop.
    try { appStorage.setItem(settingsStorageKey, JSON.stringify(current)); } catch { return; }
    if (window.confirm("It’s time to save a NetraOS backup. Download your data now?")) downloadAllLocalData("json");
    maybePromptForBackup();
  }, delay);
}

// Export only NetraOS-prefixed browser keys so unrelated site data is excluded.
function downloadAllLocalData(format) {
  const settings = getStoredSettings();
  settings.lastBackupPromptAt = new Date().toISOString();
  try { appStorage.setItem(settingsStorageKey, JSON.stringify(settings)); } catch { /* Export can continue if preference storage is unavailable. */ }
  if (format.toLowerCase() === "json") {
    recordSecurityAudit("Downloaded local data as JSON");
  }
  const data = {};
  for (const key of appStorage.accountKeys()) {
    const value = appStorage.getItem(key);
    if (value === null) continue;
    try { data[key] = JSON.parse(value); } catch { data[key] = value; }
  }
  if (data[settingsStorageKey]) for (const field of ["localPinSalt", "localPinHash", "localPinLength"]) delete data[settingsStorageKey][field];
  if (format.toLowerCase() !== "json") recordSecurityAudit(`Downloaded local data as ${format.toUpperCase()}`);
  const snapshot = { exportedAt: new Date().toISOString(), storage: data };
  if (format === "json") {
    saveFile("netraos-local-data.json", JSON.stringify(snapshot, null, 2), "application/json;charset=utf-8");
  } else {
    const rows = [["Storage key", "Value"], ...Object.entries(data).map(([key, value]) => [key, JSON.stringify(value)])];
    const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    saveFile("netraos-local-data.csv", csv, "text/csv;charset=utf-8");
  }
  showToast(`Local data downloaded as ${format.toUpperCase()}.`);
}

// Restore only NetraOS-prefixed keys from this app's JSON export format.
async function restoreLocalData(file) {
  if (!file || file.size > 50 * 1024 * 1024 || !/\.json$/i.test(file.name)) {
    showToast("Choose a NetraOS JSON backup smaller than 50 MB.");
    return;
  }
  try {
    const backup = JSON.parse(await file.text());
    const source = backup?.storage && typeof backup.storage === "object" ? backup.storage : backup;
    const entries = Object.entries(source).filter(([key]) => appStorage.isAccountKey(key));
    const restoredSettings = entries.find(([key]) => key === settingsStorageKey)?.[1];
    if (restoredSettings && typeof restoredSettings === "object") {
      const { localPinSalt, localPinHash, localPinLength } = getStoredSettings();
      Object.assign(restoredSettings, { localPinSalt, localPinHash, localPinLength });
    }
    if (!entries.length) throw new Error("No NetraOS records were found in that file.");
    for (const [key, value] of entries) {
      if (typeof value === "undefined" || typeof value === "function") throw new Error("The backup contains an unsupported value.");
      JSON.stringify(value);
      if (key === profileStorageKey && (!value || typeof value.name !== "string" || typeof value.email !== "string")) throw new Error("The profile in this backup is invalid.");
      if ([inventoryStorageKey, questStorageKey, achievementStorageKey].includes(key) && !Array.isArray(value)) throw new Error("A list in this backup is invalid.");
      if (key === powerUpStorageKey && (!value || !Array.isArray(value.incomes) || !Array.isArray(value.budgets) || !Array.isArray(value.spending))) throw new Error("The monthly plan in this backup is invalid.");
      if (key === settingsStorageKey && (!value || typeof value !== "object" || Array.isArray(value))) throw new Error("Settings in this backup are invalid.");
    }
    if (!window.confirm(`Restore ${entries.length} NetraOS records? Matching data in your account will be replaced.`)) return;
    const previous = new Map(entries.map(([key]) => [key, appStorage.getItem(key)]));
    try {
      entries.forEach(([key, value]) => appStorage.setItem(key, JSON.stringify(value)));
    } catch (error) {
      previous.forEach((value, key) => value === null ? appStorage.removeItem(key) : appStorage.setItem(key, value));
      throw error;
    }
    recordSecurityAudit("Restored a JSON backup");
    await window.NetraSupabase?.syncNow?.();
    applyStoredSettings();
    setPrivacyMode(appStorage.getItem(privacyModeStorageKey) === "true");
    applyProfileAvatar();
    setProfileName(getStoredProfile()?.username || getStoredProfile()?.name || "Jordan Davis");
    updateCurrencySwitcher();
    scheduleAutoLock();
    showPage(crumb.textContent);
    showToast("NetraOS JSON backup restored.");
  } catch (error) {
    showToast(error.message || "Unable to read that backup file.");
  }
}

// Erase this app's own browser keys and cookie names, without touching other site data.
// Code delivery needs an email service. Auth and PIN recovery use a server-verified
// challenge endpoint; factory reset retains its send-only endpoint contract.
// EMAIL_CODE_ENDPOINT accepts POST {to,subject,code,purpose,expiresInMinutes}.
const EMAIL_CODE_ENDPOINT = "";
// Configure window.NETRAOS_EMAIL_AUTH_ENDPOINT before this file loads. The endpoint
// accepts POST {action:"send",to,purpose,expiresInMinutes} -> {challengeId}, then
// POST {action:"verify",challengeId,code,purpose} -> {verified:true|false}.
const EMAIL_AUTH_ENDPOINT = window.NETRAOS_EMAIL_AUTH_ENDPOINT || "";
const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const RESET_CODE_MAX_ATTEMPTS = 5;
const RESET_RESEND_SECONDS = 60;

function isLocalPreviewHost() {
  return location.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
}

function maskEmail(email) {
  const [user = "", domain = ""] = String(email).split("@");
  return `${user.slice(0, 1)}${"•".repeat(Math.max(2, Math.min(6, user.length - 1)))}@${domain}`;
}

async function requestEmailChallenge(to, purpose) {
  if (window.NetraSupabase?.enabled) throw new Error("PIN recovery email codes are not set up yet. Supabase can verify your account email, but this custom challenge needs a server email function.");
  if (EMAIL_AUTH_ENDPOINT) {
    const response = await fetch(EMAIL_AUTH_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send", to, purpose, expiresInMinutes: RESET_CODE_TTL_MS / 60000 })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.challengeId) throw new Error(result.message || "The email service could not send a code. Try again shortly.");
    return { challengeId: result.challengeId, demo: false };
  }
  if (isLocalPreviewHost() || !EMAIL_AUTH_ENDPOINT) {
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const salt = btoa(Array.from(saltBytes, byte => String.fromCharCode(byte)).join(""));
    return { code, salt, hash: await deriveLocalPinHash(code, salt), expires: Date.now() + RESET_CODE_TTL_MS, attempts: 0, demo: true };
  }
  throw new Error("Email verification is not configured for this app yet.");
}

async function confirmEmailChallenge(pending, code, purpose) {
  if (pending.demo) {
    if (Date.now() > pending.expires) throw new Error("That code has expired. Send a new one.");
    pending.attempts += 1;
    if (pending.attempts > RESET_CODE_MAX_ATTEMPTS) throw new Error("Too many incorrect attempts. Send a new code.");
    return (await deriveLocalPinHash(code, pending.salt)) === pending.hash;
  }
  const response = await fetch(EMAIL_AUTH_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "verify", challengeId: pending.challengeId, code, purpose })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Unable to verify that code. Try again.");
  return result.verified === true;
}

function showPreferredNamePrompt(profile) {
  appTourPending = true;
  cookieBannerPendingAfterTour = !hasCurrentCookieConsent();
  document.querySelector("[data-cookie-banner]")?.remove();
  // Keep the app visible behind onboarding so the tour can show each real section.
  if (appShell.hidden) enterApp(profile);
  const currentSettings = getStoredSettings();
  const state = {
    preferredName: profile.username || String(profile.name || "").trim().split(/\s+/)[0] || "",
    sex: profile.sex || "",
    dateOfBirth: profile.dateOfBirth || "",
    themeMode: currentSettings.themeMode,
    accentProfile: currentSettings.accentProfile,
    financialYearStartMonth: currentSettings.financialYearStartMonth,
    paydayAnchorDay: currentSettings.paydayAnchorDay,
    goalCategory: questCategories[0],
    goalName: "",
    goalTarget: "",
    goalCurrent: "0",
    goalDeadline: "",
    monthlyContribution: "",
    fundingApproach: "monthly"
  };
  const questionSteps = ["profile", "preferences", "goal", "target", "plan"];
  const totalSteps = questionSteps.length;
  let step = 0;
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog onboarding-dialog";
  dialog.setAttribute("aria-labelledby", "onboarding-title");
  dialog.innerHTML = `
    <form class="inventory-form" novalidate>
      <header class="inventory-dialog-heading"><div><h2 id="onboarding-title" data-onboarding-title></h2></div><button class="onboarding-skip-all" type="button" data-onboarding-skip-all>Skip setup</button></header>
      <div class="onboarding-progress-wrap"><span data-onboarding-step-count></span><div class="onboarding-progress-track"><i data-onboarding-progress></i></div></div>
      <p class="onboarding-copy" data-onboarding-copy></p>
      <div class="inventory-form-fields onboarding-fields" data-onboarding-fields></div>
      <p class="reset-status onboarding-error" role="alert" aria-live="polite" data-onboarding-error></p>
      <footer class="inventory-dialog-actions onboarding-actions"><button class="inventory-cancel" type="button" data-onboarding-back>Back</button><button class="secondary-button" type="button" data-onboarding-skip hidden>Skip</button><button class="inventory-submit" type="button" data-onboarding-next>Next</button></footer>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const title = dialog.querySelector("[data-onboarding-title]");
  const copy = dialog.querySelector("[data-onboarding-copy]");
  const fields = dialog.querySelector("[data-onboarding-fields]");
  const error = dialog.querySelector("[data-onboarding-error]");
  const stepCount = dialog.querySelector("[data-onboarding-step-count]");
  const progress = dialog.querySelector("[data-onboarding-progress]");
  const backButton = dialog.querySelector("[data-onboarding-back]");
  const skipButton = dialog.querySelector("[data-onboarding-skip]");
  const nextButton = dialog.querySelector("[data-onboarding-next]");

  fields.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    const themeButton = target?.closest("[data-theme-mode]");
    const accentButton = target?.closest("[data-ob-accent]");
    if (themeButton) {
      const mode = themeButton.dataset.themeMode;
      form.elements.themeMode.value = mode;
      fields.querySelectorAll("[data-theme-mode]").forEach(button => {
        const selected = button === themeButton;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-checked", String(selected));
      });
      saveSettingsPatch({ themeMode: mode, darkMode: mode === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : mode === "dark" });
    } else if (accentButton) {
      form.elements.accentProfile.value = accentButton.dataset.obAccent;
      fields.querySelectorAll("[data-ob-accent]").forEach(button => {
        const selected = button === accentButton;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-checked", String(selected));
      });
      saveSettingsPatch({ accentProfile: accentButton.dataset.obAccent });
    }
  });

  const captureStep = ({ skip = false } = {}) => {
    const kind = questionSteps[step];
    if (!kind) return true;
    if (kind === "profile") {
      const name = String(form.elements.preferredName.value || "").trim().replace(/\s+/g, " ");
      const dob = String(form.elements.dateOfBirth.value || "");
      if (!skip && !name) { error.textContent = "Add the name you’d like NetraOS to use, or skip this question."; return false; }
      if (!skip && dob && dob > localDateValue()) { error.textContent = "Date of birth cannot be in the future."; return false; }
      if (name) state.preferredName = name;
      if (["female", "male", "intersex", "other"].includes(form.elements.sex.value)) state.sex = form.elements.sex.value;
      if (!dob || dob <= localDateValue()) state.dateOfBirth = dob;
    } else if (kind === "preferences") {
      state.themeMode = ["light", "dark", "system"].includes(form.elements.themeMode.value) ? form.elements.themeMode.value : state.themeMode;
      state.accentProfile = ACCENT_IDS.includes(form.elements.accentProfile.value) ? form.elements.accentProfile.value : state.accentProfile;
      const fiscalMonth = Number(form.elements.financialYearStartMonth.value);
      const payday = Number(String(form.elements.paydayAnchorDay.value || "").trim());
      if (!skip && (!Number.isInteger(fiscalMonth) || fiscalMonth < 1 || fiscalMonth > 12)) { error.textContent = "Choose a valid financial year start month."; return false; }
      if (!skip && (!Number.isInteger(payday) || payday < 1 || payday > 31)) { error.textContent = "Choose a payday from 1 to 31, or skip this question."; return false; }
      if (Number.isInteger(fiscalMonth) && fiscalMonth >= 1 && fiscalMonth <= 12) state.financialYearStartMonth = fiscalMonth;
      if (Number.isInteger(payday) && payday >= 1 && payday <= 31) state.paydayAnchorDay = payday;
    } else if (kind === "goal") {
      state.goalCategory = questCategories.includes(form.elements.goalCategory.value) ? form.elements.goalCategory.value : state.goalCategory;
      state.goalName = String(form.elements.goalName.value || "").trim().replace(/\s+/g, " ");
    } else if (kind === "target") {
      const targetRaw = String(form.elements.goalTarget.value || "").trim();
      const currentRaw = String(form.elements.goalCurrent.value || "0").trim();
      const target = targetRaw ? Number(targetRaw) : 0;
      const current = currentRaw ? Number(currentRaw) : 0;
      const deadline = String(form.elements.goalDeadline.value || "");
      if (!skip && state.goalName && (!Number.isFinite(target) || target <= 0)) { error.textContent = "Add a target above zero for this goal, or go back and skip the goal."; return false; }
      if (!skip && (!Number.isFinite(current) || current < 0 || (target > 0 && current > target))) { error.textContent = "Current progress must be zero or more and cannot exceed the target."; return false; }
      if (!skip && deadline && deadline <= localDateValue()) { error.textContent = "Choose a future target date, or skip the date."; return false; }
      if (targetRaw && Number.isFinite(target) && target > 0) state.goalTarget = String(target);
      if (Number.isFinite(current) && current >= 0 && (!target || current <= target)) state.goalCurrent = String(current);
      state.goalDeadline = deadline > localDateValue() ? deadline : "";
    } else if (kind === "plan") {
      const contributionRaw = String(form.elements.monthlyContribution.value || "").trim();
      const contribution = contributionRaw ? Number(contributionRaw) : 0;
      if (!skip && contributionRaw && (!Number.isFinite(contribution) || contribution < 0)) { error.textContent = "Enter a valid monthly amount or skip this question."; return false; }
      state.monthlyContribution = contributionRaw && Number.isFinite(contribution) && contribution > 0 ? String(contribution) : "";
      state.fundingApproach = ["monthly", "flexible", "unsure"].includes(form.elements.fundingApproach.value) ? form.elements.fundingApproach.value : "unsure";
    }
    error.textContent = "";
    return true;
  };

  const renderStep = () => {
    const kind = questionSteps[step];
    stepCount.textContent = `STEP ${step + 1} OF ${totalSteps}`;
    progress.style.width = `${((step + 1) / totalSteps) * 100}%`;
    backButton.hidden = step === 0;
    error.textContent = "";
    nextButton.textContent = step === totalSteps - 1 ? "Start" : "Next";
    if (kind === "profile") {
      title.textContent = "What should we call you?";
      copy.textContent = "A first name or nickname is perfect.";
      fields.innerHTML = `
        <label class="inventory-form-field ob-name-field"><span>Your name</span><input name="preferredName" type="text" autocomplete="nickname" maxlength="40" value="${escapeHTML(state.preferredName)}" placeholder="e.g. Amani"></label>
        <label class="inventory-form-field"><span>Sex <small>Optional</small></span><select name="sex"><option value="">Prefer not to say</option>${[["female", "Female"], ["male", "Male"], ["intersex", "Intersex"], ["other", "Other"]].map(([value, label]) => `<option value="${value}" ${state.sex === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
        <label class="inventory-form-field profile-dob-field"><span>Date of birth <small>Optional</small></span><input name="dateOfBirth" type="date" max="${localDateValue()}" value="${escapeHTML(state.dateOfBirth)}"></label>`;
    } else if (kind === "preferences") {
      title.textContent = "Make it yours";
      copy.textContent = "Pick a look. You can change any of this later.";
      const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      fields.innerHTML = `
        <div class="ob-block"><span class="ob-label">Look</span>
          <input type="hidden" name="themeMode" value="${state.themeMode}">
          <div class="settings-theme-choice" role="radiogroup" aria-label="Theme">${[["system", "System"], ["light", "Light"], ["dark", "Dark"]].map(([value, label]) => `<button type="button" role="radio" data-theme-mode="${value}" class="theme-tile theme-tile-${value}${state.themeMode === value ? " is-selected" : ""}" aria-checked="${state.themeMode === value}"><span class="theme-tile-art" aria-hidden="true"><i class="tt-notch"></i><i class="tt-bar"></i><i class="tt-line"></i><i class="tt-card"></i></span><span class="theme-tile-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6.5 12.5 3.6 3.6 7.4-8"/></svg></span><span class="theme-tile-name">${label}</span></button>`).join("")}</div>
        </div>
        <div class="ob-block"><span class="ob-label">Colour</span>
          <input type="hidden" name="accentProfile" value="${state.accentProfile}">
          <div class="ob-swatches" role="radiogroup" aria-label="Accent colour">${ACCENT_PRESETS.map(preset => `<button type="button" class="ob-swatch${state.accentProfile === preset.id ? " is-selected" : ""}" role="radio" aria-checked="${state.accentProfile === preset.id}" data-ob-accent="${preset.id}" style="--sw:${preset.primary}"><i aria-hidden="true"></i><span>${preset.name}</span></button>`).join("")}</div>
        </div>
        <label class="inventory-form-field ob-field"><span>My year starts in</span><select name="financialYearStartMonth">${months.map((month, index) => `<option value="${index + 1}" ${state.financialYearStartMonth === index + 1 ? "selected" : ""}>${month}</option>`).join("")}</select></label>
        <div class="ob-block settings-payday"><span class="ob-label">Payday</span>
          <div class="payday-stepper" role="group" aria-label="Payday, day of the month">
            <button type="button" data-payday-step="-1" aria-label="One day earlier">−</button>
            <label class="payday-value"><input name="paydayAnchorDay" type="number" min="1" max="31" step="1" inputmode="numeric" value="${state.paydayAnchorDay}" aria-label="Payday, day of the month (1 to 31)"><span>of every month</span></label>
            <button type="button" data-payday-step="1" aria-label="One day later">+</button>
          </div>
          <div class="payday-chips" role="group" aria-label="Quick picks">${[1, 5, 10, 15, 20, 25, 28, 30].map(day => `<button type="button" data-payday-pick="${day}" class="payday-chip${Number(state.paydayAnchorDay) === day ? " is-selected" : ""}">${ordinalDay(day)}</button>`).join("")}</div>
          <p class="settings-payday-next" data-payday-preview></p>
        </div>`;
      syncPaydayControls(fields.querySelector('[name="paydayAnchorDay"]'));
    } else if (kind === "goal") {
      title.textContent = "What are you saving for?";
      copy.textContent = "Pick an area and name your first goal. Not ready? Skip it.";
      fields.innerHTML = `
        <label class="inventory-form-field"><span>Goal area</span><select name="goalCategory">${questCategories.map(category => `<option value="${escapeHTML(category)}" ${state.goalCategory === category ? "selected" : ""}>${escapeHTML(category)}</option>`).join("")}</select></label>
        <label class="inventory-form-field"><span>Goal name <small>Optional</small></span><input name="goalName" type="text" maxlength="60" value="${escapeHTML(state.goalName)}" placeholder="e.g. Emergency fund"></label>`;
    } else if (kind === "target") {
      title.textContent = "How much, and by when?";
      copy.textContent = "We’ll work out the monthly amount for you.";
      fields.innerHTML = `
        <label class="inventory-form-field"><span>Target amount (KSh)</span><input name="goalTarget" type="number" min="1" step="0.01" inputmode="decimal" value="${escapeHTML(state.goalTarget)}" placeholder="e.g. 100000"></label>
        <label class="inventory-form-field"><span>Already saved (KSh) <small>Optional</small></span><input name="goalCurrent" type="number" min="0" step="0.01" inputmode="decimal" value="${escapeHTML(state.goalCurrent)}"></label>
        <label class="inventory-form-field"><span>Target date <small>Optional</small></span><input name="goalDeadline" type="date" min="${localDateValue()}" value="${escapeHTML(state.goalDeadline)}"></label>`;
    } else {
      title.textContent = "How will you get there?";
      copy.textContent = "Choose what feels realistic.";
      fields.innerHTML = `
        <label class="inventory-form-field"><span>My approach</span><select name="fundingApproach"><option value="monthly" ${state.fundingApproach === "monthly" ? "selected" : ""}>Set aside a regular amount each month</option><option value="flexible" ${state.fundingApproach === "flexible" ? "selected" : ""}>Contribute when I can</option><option value="unsure" ${state.fundingApproach === "unsure" ? "selected" : ""}>I’m still figuring it out</option></select></label>
        <label class="inventory-form-field"><span>Monthly amount (KSh) <small>Optional</small></span><input name="monthlyContribution" type="number" min="0" step="0.01" inputmode="decimal" value="${escapeHTML(state.monthlyContribution)}" placeholder="Not sure yet? Leave blank"></label>`;
    }
  };

  const finish = async () => {
    const preferredName = state.preferredName.trim().replace(/\s+/g, " ");
    if (!preferredName) { step = 0; renderStep(); error.textContent = "Add a preferred name or use the name on your account."; return; }
    const hasGoal = Boolean(state.goalName);
    const target = Number(state.goalTarget);
    const current = Number(state.goalCurrent || 0);
    if (hasGoal && (!Number.isFinite(target) || target <= 0)) { step = 3; renderStep(); error.textContent = "Add a target amount for this goal, or go back and clear the goal name."; return; }
    if (hasGoal && (!Number.isFinite(current) || current < 0 || current > target)) { step = 3; renderStep(); error.textContent = "Current progress must be between zero and the target."; return; }
    if (hasGoal && activeQuests().length >= 4) { step = 2; renderStep(); error.textContent = "You already have four active quests. Finish or remove one before adding this goal."; return; }
    const completedProfile = { ...profile, username: preferredName, sex: state.sex, dateOfBirth: state.dateOfBirth };
    const settings = getStoredSettings();
    settings.themeMode = state.themeMode;
    settings.darkMode = state.themeMode === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : state.themeMode === "dark";
    settings.accentProfile = state.accentProfile;
    settings.financialYearStartMonth = state.financialYearStartMonth;
    settings.paydayAnchorDay = state.paydayAnchorDay;
    nextButton.disabled = true;
    skipButton.disabled = true;
    try {
      saveStoredProfile(completedProfile);
      appStorage.setItem(settingsStorageKey, JSON.stringify(settings));
      if (hasGoal) {
        const now = new Date().toISOString();
        saveQuests([...getQuests(), {
          id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          name: state.goalName,
          current,
          target,
          category: state.goalCategory,
          tier: questPriorityTier(state.goalCategory),
          deadline: state.goalDeadline,
          createdAt: now,
          startAmount: current,
          monthlyContribution: Number(state.monthlyContribution) || 0,
          fundingApproach: state.fundingApproach
        }]);
      }
      let cloudProfileSaved = true;
      if (window.NetraSupabase?.enabled && typeof window.NetraSupabase.saveProfile === "function") {
        try { await window.NetraSupabase.saveProfile(completedProfile); }
        catch (syncError) {
          cloudProfileSaved = false;
          console.warn("Onboarding profile is not saved online yet; it will be retried:", syncError?.message || syncError);
        }
      }
      enterApp(completedProfile, { skipTour: true });
      dialog.close();
      window.setTimeout(() => startAppTour({ force: true }), 700);
      showToast(cloudProfileSaved
        ? hasGoal ? "Your setup is complete and your first quest is ready." : "Your setup is complete. You can create a quest whenever you’re ready."
        : "Your setup isn’t saved online yet. Keep NetraOS open while we try again.");
    } catch {
      error.textContent = "We couldn’t save your setup. Please try again.";
      nextButton.disabled = false;
      skipButton.disabled = false;
    }
  };

  dialog.querySelector("[data-onboarding-skip-all]").addEventListener("click", () => {
    // Keep whatever has been filled in so far and go straight to the app.
    captureStep({ skip: true });
    finish();
  });
  backButton.addEventListener("click", () => { if (step > 0) { step -= 1; renderStep(); } });
  skipButton.addEventListener("click", () => {
    captureStep({ skip: true });
    if (step === totalSteps - 1) { finish(); return; }
    step += 1;
    renderStep();
  });
  nextButton.addEventListener("click", () => {
    if (step < questionSteps.length && !captureStep()) return;
    if (step === totalSteps - 1) { finish(); return; }
    step += 1;
    renderStep();
  });
  form.addEventListener("submit", event => { event.preventDefault(); nextButton.click(); });
  dialog.addEventListener("cancel", event => event.preventDefault());
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  renderStep();
  dialog.showModal();
}
function showEmailCodeChallenge({ email, purpose, title, description, onVerified }) {
  let pending = null;
  let resendTimer = 0;
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  dialog.setAttribute("aria-labelledby", "email-code-title");
  dialog.innerHTML = `
    <form class="inventory-form" novalidate>
      <header class="inventory-dialog-heading"><div><span class="section-kicker">EMAIL SECURITY CHECK</span><h2 id="email-code-title">${escapeHTML(title)}</h2></div><button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button></header>
      <div class="inventory-form-fields">
        <p class="reset-copy">${escapeHTML(description)} ${EMAIL_AUTH_ENDPOINT ? `A code will be sent to <b>${escapeHTML(maskEmail(email))}</b>.` : "A temporary code will be shown here. No email is sent until an email provider is connected."}</p>
        <div class="reset-demo" data-email-code-demo hidden></div>
        <label class="inventory-form-field" data-email-code-field hidden><span>Verification code</span><input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="6-digit code" required></label>
        <p class="reset-status" role="status" aria-live="polite" data-email-code-status></p>
      </div>
      <footer class="inventory-dialog-actions"><button class="inventory-cancel" type="button">Cancel</button><button class="inventory-submit" type="button" data-email-code-send>Send code</button><button class="inventory-submit" type="submit" data-email-code-verify hidden>Verify code</button></footer>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const sendButton = dialog.querySelector("[data-email-code-send]");
  const verifyButton = dialog.querySelector("[data-email-code-verify]");
  const codeField = dialog.querySelector("[data-email-code-field]");
  const status = dialog.querySelector("[data-email-code-status]");
  const demoBox = dialog.querySelector("[data-email-code-demo]");
  if (!EMAIL_AUTH_ENDPOINT) sendButton.textContent = "Generate preview code";
  const setStatus = (message, error = false) => { status.textContent = message; status.classList.toggle("error", error); };
  const close = () => { window.clearInterval(resendTimer); pending = null; dialog.close(); };
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", close);
  dialog.querySelector(".inventory-cancel").addEventListener("click", close);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();

  sendButton.addEventListener("click", async () => {
    sendButton.disabled = true;
    setStatus("Sending code…");
    try {
      pending = await requestEmailChallenge(email, purpose);
      codeField.hidden = false;
      verifyButton.hidden = false;
      demoBox.hidden = !pending.demo;
      if (pending.demo) demoBox.innerHTML = `<b>Preview only:</b> no email service is connected. Your local test code is <strong>${pending.code}</strong>.`;
      setStatus(pending.demo ? "This is a local preview, so no email was sent. The temporary code is shown above." : "Your code is on its way. It may take a few minutes to arrive, and could land in spam.");
      form.elements.code.value = "";
      form.elements.code.focus();
      let seconds = RESET_RESEND_SECONDS;
      const tick = () => {
        sendButton.textContent = seconds > 0 ? `Resend code (${seconds}s)` : (EMAIL_AUTH_ENDPOINT ? "Resend code" : "Generate preview code");
        if (seconds <= 0) { window.clearInterval(resendTimer); sendButton.disabled = false; }
        seconds -= 1;
      };
      tick();
      resendTimer = window.setInterval(tick, 1000);
    } catch (error) {
      setStatus(friendlyAuthMessage(error, "We couldn’t send a code just now. Another try in a little while may help."), true);
      sendButton.disabled = false;
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!pending) return;
    const code = String(form.elements.code.value || "").trim();
    if (!/^[0-9]{6}$/.test(code)) { setStatus("That code should be 6 digits. The code in your email may be worth checking.", true); return; }
    verifyButton.disabled = true;
    setStatus("Verifying code…");
    try {
      if (!await confirmEmailChallenge(pending, code, purpose)) { setStatus("That code didn’t match. The email code may be worth checking.", true); verifyButton.disabled = false; return; }
      close();
      await onVerified();
    } catch (error) {
      setStatus(friendlyAuthMessage(error, "We couldn’t verify that code just now. Another try may help."), true);
      verifyButton.disabled = false;
    }
  });
}

function showPinRecovery() {
  const email = String(getStoredProfile()?.email || "").trim();
  if (!email.includes("@")) { showToast("Your account email is missing. Sign in again before resetting this PIN."); return; }
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  dialog.setAttribute("aria-labelledby", "pin-recovery-title");
  dialog.innerHTML = `
    <form class="inventory-form" novalidate>
      <header class="inventory-dialog-heading"><div><span class="section-kicker">PIN RECOVERY</span><h2 id="pin-recovery-title">Reset inactivity PIN</h2></div><button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button></header>
      <div class="inventory-form-fields"><p class="reset-copy">Re-enter your account password to choose a new four-digit inactivity PIN.</p>
        <label class="inventory-form-field"><span>Account password</span><input name="accountPassword" type="password" autocomplete="current-password" required></label>
        <label class="inventory-form-field"><span>New four-digit PIN</span><input name="newPin" type="password" inputmode="numeric" autocomplete="new-password" pattern="[0-9]{4}" maxlength="4" required></label>
        <label class="inventory-form-field"><span>Confirm new PIN</span><input name="confirmPin" type="password" inputmode="numeric" autocomplete="new-password" pattern="[0-9]{4}" maxlength="4" required></label>
        <p class="reset-status" role="status" aria-live="polite" data-pin-recovery-status></p>
      </div>
      <footer class="inventory-dialog-actions"><button class="inventory-cancel" type="button">Cancel</button><button class="inventory-submit" type="submit">Save new PIN</button></footer>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const status = dialog.querySelector("[data-pin-recovery-status]");
  const close = () => dialog.close();
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", close);
  dialog.querySelector(".inventory-cancel").addEventListener("click", close);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
  form.elements.accountPassword.focus();
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    status.classList.remove("error");
    const pin = String(form.elements.newPin.value || "");
    if (!/^[0-9]{4}$/.test(pin) || pin !== form.elements.confirmPin.value) {
      status.textContent = "Enter and confirm the same four-digit PIN.";
      status.classList.add("error");
      submit.disabled = false;
      return;
    }
    try {
      const password = String(form.elements.accountPassword.value || "");
      const profile = getStoredProfile();
      const cloud = window.NetraSupabase;
      if (cloud?.enabled) {
        const signedInUser = await cloud.getUser();
        if (!signedInUser?.id) throw new Error("Sign in again before resetting your inactivity PIN.");
        const { data, error } = await cloud.signIn(email, password);
        if (error || data?.user?.id !== signedInUser.id) throw new Error("The account password could not be verified. Check it and try again.");
      } else if (!await verifyLocalPassword(password, profile)) {
        throw new Error("The account password could not be verified. Check it and try again.");
      }
      const settings = getStoredSettings();
      const localVerifier = await createLocalPinVerifier(pin);
      let accountPinEnabled = false;
      if (cloud?.enabled) {
        accountPinEnabled = await cloud.setPin(pin);
        if (!accountPinEnabled && settings.accountPinEnabled) throw new Error("The account PIN service is unavailable, so the existing account PIN could not be replaced. Try again later.");
      }
      Object.assign(settings, localVerifier, { localPinLength: 4, accountPinEnabled });
      appStorage.setItem(settingsStorageKey, JSON.stringify(settings));
      recordSecurityAudit("Reset inactivity PIN after account password verification");
      close();
      applyStoredSettings();
      navigateToAction("Settings", "autolock");
      scheduleAutoLock();
      showToast("Your inactivity PIN has been reset.");
    } catch (error) {
      status.textContent = error?.message || "Unable to save the new PIN.";
      status.classList.add("error");
      submit.disabled = false;
    }
  });
}

async function sendResetCodeEmail(to, code) {
  if (window.NetraSupabase?.enabled) throw new Error("Factory-reset verification email is not set up yet. No preview code was generated or sent.");
  if (EMAIL_CODE_ENDPOINT) {
    const response = await fetch(EMAIL_CODE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to, subject: "Your NetraOS verification code", code, purpose: "factory-reset", expiresInMinutes: RESET_CODE_TTL_MS / 60000 })
    });
    if (!response.ok) throw new Error("The email service could not send the code. Try again shortly.");
    return { demo: false };
  }
  if (isLocalPreviewHost()) return { demo: true };
  throw new Error("Email delivery is not set up for this app yet, so the reset cannot be verified.");
}

function performFactoryReset(successMessage = "NetraOS data cleared from this browser.") {
  window.clearTimeout(autoLockTimer);
  appStorage.clearAccount();
  for (const storage of [window.localStorage, window.sessionStorage]) {
    const keys = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith("netraos-") && !(storage === window.localStorage && key === cookieConsentStorageKey)) keys.push(key);
    }
    keys.forEach(key => storage.removeItem(key));
  }
  document.cookie.split(";").forEach(cookie => {
    const name = cookie.split("=")[0]?.trim();
    if (name?.startsWith("netraos_")) document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
  });
  document.querySelector("#security-lock-screen")?.remove();
  appShell.hidden = true;
  showPublicPage("landing");
  showToast(successMessage);
}

function clearAllLocalData() {
  if (window.NetraSupabase?.enabled) {
    showCloudFactoryReset();
    return;
  }
  const profile = getStoredProfile();
  const email = String(profile?.email || "").trim();
  if (!email.includes("@")) {
    showToast("Add an email address to your profile first so a verification code can be sent.");
    return;
  }
  let pending = null;
  let resendTimer = 0;
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  dialog.innerHTML = `
    <form class="inventory-form reset-form" novalidate>
      <header class="inventory-dialog-heading"><div><span class="section-kicker">SECURITY CHECK</span><h2>Confirm factory reset</h2></div><button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button></header>
      <div class="inventory-form-fields">
        <p class="reset-copy">This permanently removes all NetraOS profiles, records, plans, goals and settings from this browser. It cannot be undone, so download a backup first.</p>
        <p class="reset-copy" data-reset-step-copy>We will email a 6-digit verification code to <b>${escapeHTML(maskEmail(email))}</b>.</p>
        <div class="reset-demo" data-reset-demo hidden></div>
        <label class="inventory-form-field" data-reset-code-field hidden><span>Verification code</span><input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="6-digit code"></label>
        <p class="reset-status" role="status" aria-live="polite" data-reset-status></p>
      </div>
      <footer class="inventory-dialog-actions">
        <button class="inventory-cancel" type="button">Cancel</button>
        <button class="inventory-submit" type="button" data-reset-send>Send code</button>
        <button class="inventory-submit danger" type="submit" data-reset-confirm hidden>Verify &amp; erase everything</button>
      </footer>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const status = dialog.querySelector("[data-reset-status]");
  const sendButton = dialog.querySelector("[data-reset-send]");
  const confirmButton = dialog.querySelector("[data-reset-confirm]");
  const codeField = dialog.querySelector("[data-reset-code-field]");
  const demoBox = dialog.querySelector("[data-reset-demo]");
  const setStatus = (text, error = false) => { status.textContent = text; status.classList.toggle("error", error); };
  const close = () => { window.clearInterval(resendTimer); pending = null; dialog.close(); };

  function startCooldown() {
    let left = RESET_RESEND_SECONDS;
    sendButton.disabled = true;
    window.clearInterval(resendTimer);
    const tick = () => {
      sendButton.textContent = left > 0 ? `Resend code (${left}s)` : "Resend code";
      if (left <= 0) { window.clearInterval(resendTimer); sendButton.disabled = false; }
      left -= 1;
    };
    tick();
    resendTimer = window.setInterval(tick, 1000);
  }

  sendButton.addEventListener("click", async () => {
    sendButton.disabled = true;
    setStatus("Sending code…");
    try {
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
      const saltBytes = crypto.getRandomValues(new Uint8Array(16));
      const salt = btoa(Array.from(saltBytes, byte => String.fromCharCode(byte)).join(""));
      const hash = await deriveLocalPinHash(code, salt);
      const result = await sendResetCodeEmail(email, code);
      pending = { salt, hash, expires: Date.now() + RESET_CODE_TTL_MS, attempts: 0 };
      codeField.hidden = false;
      confirmButton.hidden = false;
      dialog.querySelector("[data-reset-step-copy]").innerHTML = `Enter the 6-digit code${result.demo ? "" : ` we sent to <b>${escapeHTML(maskEmail(email))}</b>`}. It expires in 10 minutes.`;
      demoBox.hidden = !result.demo;
      if (result.demo) demoBox.innerHTML = `<b>Preview mode:</b> no email service is connected here, so your code is <strong>${code}</strong>. On a live site this code is emailed instead.`;
      setStatus(result.demo ? "" : "Your code is on its way. It may take a few minutes to arrive, and could land in spam.");
      form.elements.code.value = "";
      form.elements.code.focus();
      startCooldown();
    } catch (error) {
      setStatus(friendlyAuthMessage(error, "We couldn’t send a code just now. Please try again in a little while."), true);
      sendButton.disabled = false;
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!pending) return;
    const entered = String(form.elements.code.value || "").trim();
    if (Date.now() > pending.expires) { pending = null; setStatus("That code has expired. Send a new one.", true); return; }
    if (!/^[0-9]{6}$/.test(entered)) { setStatus("Enter the 6-digit code from the email.", true); return; }
    pending.attempts += 1;
    const ok = (await deriveLocalPinHash(entered, pending.salt)) === pending.hash;
    if (!ok) {
      const left = RESET_CODE_MAX_ATTEMPTS - pending.attempts;
      if (left <= 0) { pending = null; setStatus("Too many incorrect attempts. Send a new code.", true); form.elements.code.value = ""; return; }
      setStatus(`That code is not correct. ${left} ${left === 1 ? "attempt" : "attempts"} left.`, true);
      return;
    }
    close();
    performFactoryReset();
  });

  dialog.querySelector(".inventory-dialog-close").addEventListener("click", close);
  dialog.querySelector(".inventory-cancel").addEventListener("click", close);
  dialog.addEventListener("close", () => { window.clearInterval(resendTimer); dialog.remove(); }, { once: true });
  dialog.showModal();
}

function showCloudFactoryReset() {
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  dialog.innerHTML = `<form class="inventory-form" novalidate><header class="inventory-dialog-heading"><div><span class="section-kicker">ACCOUNT SECURITY</span><h2>Clear NetraOS account data</h2></div><button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button></header><div class="inventory-form-fields"><p class="reset-copy">This clears your NetraOS information from this account and this device. Your sign-in account will remain active. Download a backup first; this cannot be undone.</p><label class="inventory-form-field"><span>Confirm your account password</span><input name="password" type="password" autocomplete="current-password" required></label><p class="reset-status" role="alert" aria-live="polite"></p></div><footer class="inventory-dialog-actions"><button class="inventory-cancel" type="button">Cancel</button><button class="inventory-submit danger" type="submit">Clear my information</button></footer></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const status = dialog.querySelector(".reset-status");
  const close = () => dialog.close();
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", close);
  dialog.querySelector(".inventory-cancel").addEventListener("click", close);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const password = String(form.elements.password.value || "");
    const user = await window.NetraSupabase.getUser();
    if (!user?.email || !password) { status.textContent = "Enter your password to continue."; return; }
    if (!window.confirm("Delete your NetraOS information? This cannot be undone.")) return;
    form.querySelector('[type="submit"]').disabled = true;
    status.textContent = "Verifying and deleting account data…";
    const verified = await window.NetraSupabase.signIn(user.email, password);
    if (verified.error) { form.querySelector('[type="submit"]').disabled = false; status.textContent = "The password could not be verified."; return; }
    try {
      await window.NetraSupabase.deleteCloudData();
      dialog.close();
      performFactoryReset();
    } catch (error) {
      form.querySelector('[type="submit"]').disabled = false;
      status.textContent = error.message || "Unable to delete account data.";
    }
  });
  dialog.showModal();
  form.elements.password.focus();
}

function showPermanentAccountDeletion() {
  if (!window.NetraSupabase?.enabled) {
    clearAllLocalData();
    return;
  }
  const dialog = document.createElement("dialog");
  dialog.className = "inventory-dialog";
  dialog.innerHTML = `<form class="inventory-form" novalidate><header class="inventory-dialog-heading"><div><span class="section-kicker">PERMANENT ACCOUNT DELETION</span><h2>Delete your account</h2></div><button class="inventory-dialog-close" type="button" aria-label="Close dialog">×</button></header><div class="inventory-form-fields"><p class="reset-copy">This permanently deletes your NetraOS account and information. This cannot be undone. Download a backup first if you need one.</p><label class="inventory-form-field"><span>Confirm your account password</span><input name="password" type="password" autocomplete="current-password" required></label><label class="inventory-form-field"><span>Type DELETE to confirm</span><input name="confirmation" type="text" autocomplete="off" required></label><p class="reset-status" role="alert" aria-live="polite"></p></div><footer class="inventory-dialog-actions"><button class="inventory-cancel" type="button">Cancel</button><button class="inventory-submit danger" type="submit">Delete account permanently</button></footer></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const status = dialog.querySelector(".reset-status");
  const submit = form.querySelector('[type="submit"]');
  const close = () => dialog.close();
  dialog.querySelector(".inventory-dialog-close").addEventListener("click", close);
  dialog.querySelector(".inventory-cancel").addEventListener("click", close);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const password = String(form.elements.password.value || "");
    const confirmation = String(form.elements.confirmation.value || "").trim();
    if (confirmation !== "DELETE") { status.textContent = 'Type DELETE exactly to confirm account deletion.'; form.elements.confirmation.focus(); return; }
    submit.disabled = true;
    status.textContent = "Verifying your password…";
    try {
      let user = null;
      try { user = await window.NetraSupabase.getUser(); } catch { /* Use the saved account email if the old session has expired. */ }
      const accountEmail = user?.email || getStoredProfile()?.email;
      if (!accountEmail || !password) throw new Error("Enter your account email and password to continue.");
      const verified = await window.NetraSupabase.signIn(accountEmail, password);
      if (verified.error) throw new Error("The password could not be verified.");
      const accessToken = verified.data?.session?.access_token;
      if (!accessToken) throw new Error("Your sign-in could not be refreshed. Please try again.");
      status.textContent = "Permanently deleting your account and information…";
      await window.NetraSupabase.deleteAccount(accessToken);
      dialog.close();
      performFactoryReset("Your NetraOS account and information were permanently deleted.");
    } catch (error) {
      submit.disabled = false;
      status.textContent = error.message || "Unable to delete your account. Try again later.";
    }
  });
  dialog.showModal();
  form.elements.password.focus();
}

// Download financial data as a plain CSV file.
function downloadSummary() {
  recordSecurityAudit("Downloaded dashboard CSV");
  const rows = collectDashboardRows();
  const csvEscape = value =>
    '"' + String(value).replace(/"/g, '""') + '"';
  const csv = rows.map(row => row.map(csvEscape).join(",")).join("\r\n");
  saveFile("netraos-dashboard.csv", csv, "text/csv;charset=utf-8");
  showToast("Dashboard CSV downloaded.");
}

// Download an Excel-compatible workbook using SpreadsheetML markup.
function downloadExcel() {
  recordSecurityAudit("Downloaded dashboard spreadsheet");
  const rows = collectDashboardRows();
  const xmlEscape = value =>
    String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  const xmlRows = rows
    .map(row => {
      const cells = row
        .map(value => `<Cell><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`)
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("");
  const workbook = `<?xml version="1.0"?>
    <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
      xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
      <Worksheet ss:Name="Dashboard">
        <Table>${xmlRows}</Table>
      </Worksheet>
    </Workbook>`;
  saveFile("netraos-dashboard.xls", workbook, "application/vnd.ms-excel;charset=utf-8");
  showToast("Dashboard Excel workbook downloaded.");
}

// Build a self-contained, vector-based A4 PDF report: cover summary, liabilities schedule,
// detail tables, and a translucent brand watermark. No external libraries are required.
function downloadPDF() {
  recordSecurityAudit("Downloaded financial PDF");
  const W = 595.28, H = 841.89, M = 40, CW = W - M * 2, FOOT = 56;
  const C = {
    ink: "#16241D", body: "#3B4A42", muted: "#6B7A71", green: "#13875F", deep: "#0E3B2C",
    gold: "#C9A24A", pale: "#F2F7F4", tint: "#E3F0E8", line: "#DCE6DF", white: "#FFFFFF",
    red: "#B94A3F", blue: "#3D7A94", purple: "#7F6BA6", amber: "#C98B2B", zebra: "#F7FAF8", sage: "#8DB8A2"
  };

  // Helvetica glyph widths (ASCII 32-126) so text can be aligned and truncated precisely.
  const regular = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const heavy = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  const tw = (str, size, bold = false) => {
    const table = bold ? heavy : regular;
    let total = 0;
    for (const ch of str) total += table[ch.charCodeAt(0) - 32] ?? 556;
    return (total * size) / 1000;
  };
  const rgb = hex => {
    const raw = hex.replace("#", "");
    return [0, 2, 4].map(i => (parseInt(raw.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
  };
  const n = value => String(Math.round(value * 100) / 100);
  const ascii = value => String(value ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
  const esc = value => value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const fit = (value, size, bold, maxW) => {
    if (tw(value, size, bold) <= maxW) return value;
    let cut = value;
    while (cut.length > 1 && tw(cut + "...", size, bold) > maxW) cut = cut.slice(0, -1);
    return cut.trimEnd() + "...";
  };
  const wrap = (value, size, bold, maxW) => {
    const lines = [];
    let current = "";
    ascii(value).split(" ").forEach(word => {
      const attempt = current ? current + " " + word : word;
      if (!current || tw(attempt, size, bold) <= maxW) current = attempt;
      else { lines.push(current); current = word; }
    });
    if (current) lines.push(current);
    return lines;
  };
  const py = top => H - top;

  // Report data -----------------------------------------------------------------------
  const currencyState = getCurrencyState();
  const reportCurrency = currencyState.active === "KES" ? "KSh" : currencyState.active;
  const reportRate = currencyState.rates[currencyState.active] || 1;
  const cents = getStoredSettings().alwaysShowCents;
  const money = amount => `${reportCurrency} ${(Number(amount || 0) / reportRate).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 })}`;
  const entries = getInventoryEntries();
  const totals = getInventoryTotals();
  const power = getPowerUpData();
  const reportSpending = spendingForReport(power.spending);
  const sum = list => list.reduce((total, item) => total + Number(item.amount || 0), 0);
  const plan = { income: incomeForecastForMonth(power.incomes, getReportMonth()), budget: budgetTotalForMonth(power.budgets), spending: sum(reportSpending) };
  const quests = getQuests();
  const assets = entries.filter(item => item.type === "asset");
  const liabilities = entries.filter(item => item.type === "liability");
  const profile = getStoredProfile();
  const preparedFor = ascii(profile?.name || document.body.dataset.userName || "NetraOS user");
  const holderEmail = ascii(profile?.email || "");
  const now = new Date();
  const reportDate = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const reportRef = `NOS-${localDateValue(now).replace(/-/g, "")}`;
  const period = getReportPeriod();
  const pct = (value, digits = 1) => `${(Math.round(value * 10 ** digits) / 10 ** digits).toFixed(digits)}%`;
  const savingsRate = plan.income > 0 ? ((plan.income - plan.spending) / plan.income) * 100 : 0;
  const debtToAsset = totals.assets > 0 ? (totals.liabilities / totals.assets) * 100 : null;
  const monthlyInstallments = liabilities.reduce((total, item) => total + Number(item.loan?.minInstallment || 0), 0);
  const debtService = plan.income > 0 ? (monthlyInstallments / plan.income) * 100 : null;
  const loanDates = liabilities.map(item => item.loan?.payoffDate).filter(Boolean).sort();
  const longestTenure = liabilities.reduce((max, item) => Math.max(max, Number(item.loan?.tenureMonths || 0)), 0);
  const debtHealth = debtToAsset === null ? "No assets recorded" : debtToAsset < 30 ? "Healthy" : debtToAsset <= 50 ? "Moderate" : "Elevated";
  const debtHealthColor = debtToAsset === null ? C.muted : debtToAsset < 30 ? C.green : debtToAsset <= 50 ? C.amber : C.red;

  // Page engine -----------------------------------------------------------------------
  const pages = [];
  let s = [];
  let y = 0;
  function newPage() { s = []; pages.push(s); y = 78; }
  function ensure(height) { if (y + height > H - FOOT) newPage(); }

  function txt(x, top, size, value, o = {}) {
    const bold = Boolean(o.bold);
    let text = ascii(value);
    if (o.maxW) text = fit(text, size, bold, o.maxW);
    const spacing = o.spacing || 0;
    const width = tw(text, size, bold) + spacing * text.length;
    const px = o.align === "r" ? x - width : o.align === "c" ? x - width / 2 : x;
    s.push(`${rgb(o.color || C.ink)} rg BT /${bold ? "F2" : "F1"} ${n(size)} Tf ${spacing ? n(spacing) + " Tc " : ""}${n(px)} ${n(py(top))} Td (${esc(text)}) Tj${spacing ? " 0 Tc" : ""} ET\n`);
  }
  function box(x, top, w, h, o = {}) {
    const bx = x, by = py(top) - h, r = Math.min(o.r || 0, w / 2, h / 2), k = r * 0.5523;
    const path = r > 0
      ? `${n(bx + r)} ${n(by)} m ${n(bx + w - r)} ${n(by)} l ${n(bx + w - r + k)} ${n(by)} ${n(bx + w)} ${n(by + r - k)} ${n(bx + w)} ${n(by + r)} c ${n(bx + w)} ${n(by + h - r)} l ${n(bx + w)} ${n(by + h - r + k)} ${n(bx + w - r + k)} ${n(by + h)} ${n(bx + w - r)} ${n(by + h)} c ${n(bx + r)} ${n(by + h)} l ${n(bx + r - k)} ${n(by + h)} ${n(bx)} ${n(by + h - r + k)} ${n(bx)} ${n(by + h - r)} c ${n(bx)} ${n(by + r)} l ${n(bx)} ${n(by + r - k)} ${n(bx + r - k)} ${n(by)} ${n(bx + r)} ${n(by)} c h`
      : `${n(bx)} ${n(by)} ${n(w)} ${n(h)} re`;
    const op = o.fill && o.stroke ? "B" : o.fill ? "f" : "S";
    s.push(`${o.fill ? rgb(o.fill) + " rg " : ""}${o.stroke ? rgb(o.stroke) + " RG " + n(o.lw || 0.75) + " w " : ""}${path} ${op}\n`);
  }
  function rule(x1, t1, x2, t2, color = C.line, width = 0.75) {
    s.push(`${rgb(color)} RG ${n(width)} w ${n(x1)} ${n(py(t1))} m ${n(x2)} ${n(py(t2))} l S\n`);
  }
  function circle(cx, cyPdf, r) {
    const k = r * 0.5523;
    return `${n(cx + r)} ${n(cyPdf)} m ${n(cx + r)} ${n(cyPdf + k)} ${n(cx + k)} ${n(cyPdf + r)} ${n(cx)} ${n(cyPdf + r)} c ${n(cx - k)} ${n(cyPdf + r)} ${n(cx - r)} ${n(cyPdf + k)} ${n(cx - r)} ${n(cyPdf)} c ${n(cx - r)} ${n(cyPdf - k)} ${n(cx - k)} ${n(cyPdf - r)} ${n(cx)} ${n(cyPdf - r)} c ${n(cx + k)} ${n(cyPdf - r)} ${n(cx + r)} ${n(cyPdf - k)} ${n(cx + r)} ${n(cyPdf)} c h`;
  }
  function slice(cx, cy, radius, start, end, fill) {
    const segments = Math.max(1, Math.ceil(Math.abs(end - start) / (Math.PI / 2)));
    const delta = (end - start) / segments;
    let angle = start;
    let out = `${rgb(fill)} rg ${n(cx)} ${n(cy)} m ${n(cx + radius * Math.cos(angle))} ${n(cy + radius * Math.sin(angle))} l `;
    for (let i = 0; i < segments; i += 1) {
      const next = angle + delta;
      const k = (4 / 3) * Math.tan((next - angle) / 4);
      const x0 = cx + radius * Math.cos(angle), y0 = cy + radius * Math.sin(angle);
      const x1 = cx + radius * Math.cos(next), y1 = cy + radius * Math.sin(next);
      out += `${n(x0 - radius * k * Math.sin(angle))} ${n(y0 + radius * k * Math.cos(angle))} ${n(x1 + radius * k * Math.sin(next))} ${n(y1 - radius * k * Math.cos(next))} ${n(x1)} ${n(y1)} c `;
      angle = next;
    }
    s.push(out + "h f\n");
  }
  function donut(cx, top, radius, groups, centerLabel, centerValue) {
    const cy = py(top);
    const total = groups.reduce((acc, g) => acc + g.value, 0);
    if (total > 0) {
      let angle = Math.PI / 2;
      groups.filter(g => g.value > 0).forEach(g => {
        const next = angle - (g.value / total) * Math.PI * 2;
        slice(cx, cy, radius, angle, next, g.color);
        angle = next;
      });
    } else {
      s.push(`${rgb(C.tint)} rg ${circle(cx, cy, radius)} f\n`);
    }
    s.push(`${rgb(C.white)} rg ${circle(cx, cy, radius * 0.62)} f\n`);
    txt(cx, top - 1, 6, centerLabel, { align: "c", color: C.muted, bold: true, spacing: 0.5 });
    let size = 9.5;
    while (size > 6 && tw(centerValue, size, true) > radius * 1.1) size -= 0.5;
    txt(cx, top + 10, size, centerValue, { align: "c", bold: true });
  }
  // Brand mark: a stylised eye inside a ring, drawn in a 256-unit design space.
  function eye(x, top, size, o = {}) {
    const scale = size / 256, bottom = py(top) - size;
    s.push(`q ${n(scale * 1000) / 1000} 0 0 -${n(scale * 1000) / 1000} ${n(x)} ${n(bottom + size)} cm\n`);
    if (o.tile) s.push(`${rgb("#0A0A0A")} rg 0 0 256 256 re f\n`);
    if (o.ring) s.push(`${rgb(o.ring)} RG ${n(o.ringWidth || 3)} w ${circle(128, 128, 112)} S\n`);
    s.push(`${rgb(o.lid)} RG ${o.lidWidth || 7} w 56.32 128 m 104.11 83.63 151.89 83.63 199.68 128 c 151.89 172.37 104.11 172.37 56.32 128 c S\n`);
    s.push(`${rgb(o.accent)} RG ${o.irisWidth || 5.5} w ${circle(128, 128, 33.28)} S\n`);
    s.push(`${rgb(o.accent)} RG ${o.irisWidth || 5.5} w 112.64 138.24 m 128 117.76 l 143.36 138.24 l S\n`);
    s.push(`${rgb(o.lid)} rg ${circle(128, 128, 8.19)} f\n`);
    s.push(`${rgb(o.accent)} rg ${circle(56.32, 128, 3.5)} f ${circle(199.68, 128, 3.5)} f\n`);
    s.push("Q\n");
  }

  // Reusable blocks -------------------------------------------------------------------
  function section(kicker, title) {
    ensure(50);
    box(M, y, 18, 2.2, { fill: C.gold });
    txt(M, y + 14, 6.6, kicker, { bold: true, color: C.green, spacing: 1 });
    txt(M, y + 30, 13.5, title, { bold: true });
    rule(M, y + 37, W - M, y + 37, C.line, 0.8);
    y += 50;
  }
  function kpi(x, top, w, h, label, value, sub, o = {}) {
    box(x, top, w, h, { fill: o.fill || C.white, stroke: o.stroke || C.line, lw: 0.8, r: 6 });
    if (o.accent) box(x, top + 11, 3, h - 22, { fill: o.accent });
    txt(x + 14, top + 17, 6.4, label, { bold: true, color: o.labelColor || C.muted, spacing: 0.6 });
    let size = 15.5;
    while (size > 9 && tw(ascii(value), size, true) > w - 26) size -= 0.5;
    txt(x + 14, top + 39, size, value, { bold: true, color: o.valueColor || C.ink });
    if (sub) txt(x + 14, top + h - 9, 6.6, sub, { color: o.subColor || C.muted, maxW: w - 24 });
  }
  function kpiRow(items, h = 62) {
    ensure(h + 14);
    const gap = 10, w = (CW - gap * (items.length - 1)) / items.length;
    items.forEach((item, index) => kpi(M + index * (w + gap), y, w, h, item.label, item.value, item.sub, item));
    y += h + 14;
  }
  function legend(x, top, rows, width) {
    rows.forEach((row, index) => {
      const rowTop = top + index * 21;
      box(x, rowTop - 6, 7, 7, { fill: row.color, r: 2 });
      txt(x + 13, rowTop, 7.4, row.label, { bold: true, color: C.body, maxW: width - 36 });
      txt(x + width, rowTop, 7.4, row.share, { bold: true, align: "r", color: C.ink });
      txt(x + 13, rowTop + 9.5, 6.6, row.value, { color: C.muted });
    });
  }
  function table(columns, rows, o = {}) {
    const rowH = o.rowH || 21, headH = 22;
    const widths = columns.map(col => col.w * CW);
    const head = () => {
      box(M, y, CW, headH, { fill: C.deep, r: 4 });
      let x = M;
      columns.forEach((col, i) => {
        const right = col.align === "r";
        txt(right ? x + widths[i] - 9 : x + 9, y + 14.4, 6.5, col.label, { bold: true, color: C.white, align: right ? "r" : "l", spacing: 0.5, maxW: widths[i] - 18 });
        x += widths[i];
      });
      y += headH;
    };
    ensure(headH + rowH * 2);
    head();
    rows.forEach((row, index) => {
      if (y + rowH > H - FOOT) { newPage(); head(); }
      if (index % 2 === 0) box(M, y, CW, rowH, { fill: C.zebra });
      let x = M;
      columns.forEach((col, i) => {
        const cell = typeof row[i] === "object" && row[i] !== null ? row[i] : { text: row[i] };
        const right = col.align === "r";
        txt(right ? x + widths[i] - 9 : x + 9, y + 13.6, 7.6, cell.text, { bold: cell.bold ?? col.bold, color: cell.color || (col.bold ? C.ink : C.body), align: right ? "r" : "l", maxW: widths[i] - 18 });
        x += widths[i];
      });
      rule(M, y + rowH, W - M, y + rowH, "#EBF1ED", 0.5);
      y += rowH;
    });
    if (o.total) {
      if (y + rowH + 2 > H - FOOT) newPage();
      box(M, y, CW, rowH + 2, { fill: C.tint, r: 4 });
      txt(M + 9, y + 14, 7.8, o.total[0], { bold: true, color: C.deep });
      txt(W - M - 9, y + 14, 7.8, o.total[1], { bold: true, color: C.deep, align: "r" });
      y += rowH + 2;
    }
    y += 16;
  }
  function note(message, color = C.muted) {
    ensure(30);
    box(M, y, CW, 26, { fill: C.zebra, stroke: C.line, lw: 0.6, r: 5 });
    txt(M + 12, y + 16, 7.8, message, { color, maxW: CW - 24 });
    y += 40;
  }

  // Page 1: summary -------------------------------------------------------------------
  newPage();
  txt(M, y + 10, 7, "CONFIDENTIAL  |  PERSONAL FINANCIAL REPORT", { bold: true, color: C.green, spacing: 1.2 });
  txt(M, y + 36, 25, "Financial Position Report", { bold: true });
  txt(M, y + 53, 8.6, `Period: ${period}   |   Currency: ${reportCurrency}   |   Generated ${reportDate}`, { color: C.muted });
  const holderX = W - M - 186;
  box(holderX, y - 4, 186, 66, { fill: C.pale, stroke: C.line, lw: 0.8, r: 8 });
  box(holderX, y + 8, 3, 42, { fill: C.gold });
  txt(holderX + 15, y + 12, 6.2, "ACCOUNT HOLDER", { bold: true, color: C.green, spacing: 0.9 });
  txt(holderX + 15, y + 28, 11.5, preparedFor, { bold: true, maxW: 160 });
  if (holderEmail) txt(holderX + 15, y + 40, 7, holderEmail, { color: C.muted, maxW: 160 });
  txt(holderX + 15, y + 53, 6.4, `REF ${reportRef}`, { color: C.muted, bold: true, spacing: 0.5 });
  y += 72;

  section("BALANCE SHEET", "Your position at a glance");
  kpiRow([
    { label: "NET WORTH", value: money(totals.netWorth), sub: "Assets less liabilities", fill: C.deep, stroke: C.deep, labelColor: "#A9D3BF", valueColor: C.white, subColor: "#A9D3BF" },
    { label: "TOTAL ASSETS", value: money(totals.assets), sub: `${assets.length} ${assets.length === 1 ? "item" : "items"} recorded`, accent: C.green },
    { label: "TOTAL LIABILITIES", value: money(totals.liabilities), sub: `${liabilities.length} ${liabilities.length === 1 ? "obligation" : "obligations"} recorded`, accent: C.red },
    { label: "DEBT-TO-ASSET", value: debtToAsset === null ? "n/a" : pct(debtToAsset), sub: debtHealth, accent: debtHealthColor, subColor: debtHealthColor }
  ]);

  section("MONTHLY PLAN", period + " cash flow");
  kpiRow([
    { label: "MONTHLY INCOME", value: money(plan.income), sub: `${power.incomes.length} ${power.incomes.length === 1 ? "source" : "sources"}`, accent: C.green },
    { label: "PLANNED BUDGET", value: money(plan.budget), sub: `${power.budgets.length} budget ${power.budgets.length === 1 ? "line" : "lines"}`, accent: C.blue },
    { label: "SPENT", value: money(plan.spending), sub: plan.budget > 0 ? `${pct((plan.spending / plan.budget) * 100, 0)} of budget used` : "No budget set", accent: C.red },
    { label: "SAVINGS RATE", value: plan.income > 0 ? pct(savingsRate) : "n/a", sub: "Income less recorded spending", accent: C.gold }
  ]);

  // Mix panels
  ensure(190);
  section("COMPOSITION", "Where your money sits and goes");
  const panelTop = y, panelH = 150, panelW = (CW - 12) / 2;
  box(M, panelTop, panelW, panelH, { fill: C.white, stroke: C.line, lw: 0.8, r: 8 });
  box(M + panelW + 12, panelTop, panelW, panelH, { fill: C.white, stroke: C.line, lw: 0.8, r: 8 });
  txt(M + 14, panelTop + 18, 7, "ASSET MIX", { bold: true, color: C.green, spacing: 0.8 });
  txt(M + panelW + 26, panelTop + 18, 7, "SPENDING BY CATEGORY", { bold: true, color: C.green, spacing: 0.8 });
  const assetGroups = [
    { label: "Bank accounts", cats: ["Bank accounts"], color: C.green },
    { label: "Mobile money", cats: ["Mobile money"], color: C.gold },
    { label: "Cash & savings", cats: ["Cash & savings"], color: C.blue },
    { label: "Investments", cats: ["Money market funds", "SACCO deposits", "SACCO shares", "Treasury Bonds", "Treasury Bills", "Infrastructure Bonds", "Bonds", "Equities", "Cryptocurrency", "Investments"], color: C.purple },
    { label: "Property & other", cats: ["Property & vehicles", "Other assets"], color: C.red }
  ].map(group => ({ ...group, value: sum(assets.filter(item => group.cats.includes(item.category))) }));
  const assetTotal = assetGroups.reduce((acc, g) => acc + g.value, 0);
  donut(M + 62, panelTop + 82, 40, assetGroups, "ASSETS", money(totals.assets));
  legend(M + 118, panelTop + 46, assetGroups.map(g => ({ color: g.color, label: g.label, share: assetTotal ? pct((g.value / assetTotal) * 100, 0) : "0%", value: money(g.value) })), panelW - 134);
  const spendPalette = [C.red, C.gold, C.blue, C.purple, C.green, C.sage, C.amber, C.muted];
  let spendGroups = budgetCategories.map((label, i) => ({ label, value: sum(reportSpending.filter(item => item.category === label)), color: spendPalette[i % spendPalette.length] })).filter(g => g.value > 0).sort((a, b) => b.value - a.value);
  if (spendGroups.length > 5) spendGroups = [...spendGroups.slice(0, 4), { label: "Other categories", value: spendGroups.slice(4).reduce((acc, g) => acc + g.value, 0), color: C.muted }];
  const spendTotal = spendGroups.reduce((acc, g) => acc + g.value, 0);
  const rightX = M + panelW + 12;
  donut(rightX + 62, panelTop + 82, 40, spendGroups, "SPENT", money(plan.spending));
  if (spendGroups.length) legend(rightX + 118, panelTop + 46, spendGroups.map(g => ({ color: g.color, label: g.label, share: pct((g.value / spendTotal) * 100, 0), value: money(g.value) })), panelW - 134);
  else txt(rightX + 118, panelTop + 82, 7.4, "No spending recorded for this period.", { color: C.muted, maxW: panelW - 134 });
  y += panelH + 16;

  // Cash flow bars
  ensure(130);
  section("CASH FLOW", "Income, budget and spending");
  const flow = [
    { label: "Income", value: plan.income, color: C.green },
    { label: "Planned budget", value: plan.budget, color: C.blue },
    { label: "Spent", value: plan.spending, color: C.red },
    { label: plan.budget - plan.spending >= 0 ? "Budget remaining" : "Over budget", value: plan.budget - plan.spending, color: plan.budget - plan.spending >= 0 ? C.gold : C.red }
  ];
  const flowMax = Math.max(1, ...flow.map(item => Math.abs(item.value)));
  const barX = M + 96, barW = CW - 96 - 110;
  box(M, y, CW, 98, { fill: C.white, stroke: C.line, lw: 0.8, r: 8 });
  flow.forEach((item, index) => {
    const top = y + 14 + index * 20;
    txt(M + 14, top + 8, 7.8, item.label, { bold: true, color: C.body });
    box(barX, top, barW, 9, { fill: "#EDF2EF", r: 4.5 });
    const length = Math.max(item.value === 0 ? 0 : 4, (Math.abs(item.value) / flowMax) * barW);
    if (length > 0) box(barX, top, length, 9, { fill: item.color, r: 4.5 });
    txt(W - M - 14, top + 8, 7.8, money(item.value), { bold: true, align: "r" });
  });
  y += 98 + 16;

  // Key observations
  const insights = [];
  if (!entries.length && !power.incomes.length && !power.budgets.length) insights.push("Add accounts, income and a monthly budget to unlock personalised observations.");
  if (entries.length) insights.push(totals.netWorth >= 0 ? `Net worth stands at ${money(totals.netWorth)}, with assets exceeding liabilities.` : `Liabilities exceed assets by ${money(Math.abs(totals.netWorth))}; reducing debt is the fastest way to improve net worth.`);
  if (plan.income > 0) insights.push(`Recorded spending uses ${pct((plan.spending / plan.income) * 100)} of income, leaving ${pct(Math.max(0, savingsRate))} unspent.`);
  if (debtService !== null && monthlyInstallments > 0) insights.push(`Minimum loan installments take ${pct(debtService)} of monthly income${debtService > 40 ? ", above the commonly cited 40% comfort guideline" : ", within the commonly cited 40% comfort guideline"}.`);
  const leadQuest = quests.find(q => Number(q.target) > 0);
  if (leadQuest) insights.push(`${leadQuest.name} is ${questProgress(leadQuest)}% funded (${money(leadQuest.current)} of ${money(leadQuest.target)}).`);
  ensure(26 + insights.length * 17 + 14);
  section("OBSERVATIONS", "What stands out");
  box(M, y - 6, CW, insights.length * 17 + 14, { fill: C.pale, stroke: C.line, lw: 0.6, r: 8 });
  insights.forEach((line, index) => {
    box(M + 14, y + 6 + index * 17 - 5, 4, 4, { fill: C.green, r: 1 });
    txt(M + 26, y + 6 + index * 17, 8, line, { color: C.body, maxW: CW - 40 });
  });
  y += insights.length * 17 + 20;

  // Liabilities schedule --------------------------------------------------------------
  section("DEBT & OBLIGATIONS", "Liabilities schedule");
  kpiRow([
    { label: "OUTSTANDING PRINCIPAL", value: money(totals.liabilities), sub: `${liabilities.length} ${liabilities.length === 1 ? "liability" : "liabilities"}`, accent: C.red },
    { label: "MIN. MONTHLY INSTALLMENTS", value: money(monthlyInstallments), sub: "Across all loans", accent: C.amber },
    { label: "DEBT SERVICE RATIO", value: debtService === null ? "n/a" : pct(debtService), sub: debtService === null ? "Add income to calculate" : "Installments / income", accent: debtService !== null && debtService > 40 ? C.red : C.green },
    { label: "LONGEST TENURE", value: longestTenure ? `${longestTenure} mo` : "n/a", sub: loanDates.length ? `Final payoff ${new Date(`${loanDates[loanDates.length - 1]}T12:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}` : "No payoff date set", accent: C.blue }
  ]);
  if (!liabilities.length) {
    note("No liabilities recorded. Add loans, cards or other debts in Inventory to see them here.");
  } else {
    const cols = ["LENDER / TYPE", "OUTSTANDING PRINCIPAL", "INTEREST (APR / TYPE)", "MIN. MONTHLY INSTALLMENT", "REMAINING TENURE"];
    liabilities.slice().sort((a, b) => Number(b.amount) - Number(a.amount)).forEach(item => {
      const loan = item.loan || null;
      const cardH = item.notes ? 90 : 78;
      ensure(cardH + 10);
      box(M, y, CW, cardH, { fill: C.white, stroke: C.line, lw: 0.8, r: 8 });
      box(M, y + 12, 3.2, cardH - 24, { fill: C.red });
      txt(M + 16, y + 20, 10.5, item.name, { bold: true, maxW: CW - 190 });
      txt(W - M - 14, y + 20, 7, item.category, { align: "r", color: C.muted, bold: true, spacing: 0.4 });
      rule(M + 14, y + 29, W - M - 14, y + 29, "#EBF1ED", 0.6);
      const colW = (CW - 28) / 5;
      const values = [
        loan?.lenderType || item.category,
        money(item.amount),
        loan ? formatLoanRate(loan) : "Not set",
        loan && loan.minInstallment !== null && loan.minInstallment !== undefined ? `${money(loan.minInstallment)}/mo` : "Not set",
        loan && loan.tenureMonths !== null && loan.tenureMonths !== undefined ? `${loan.tenureMonths} ${loan.tenureMonths === 1 ? "month" : "months"} left` : "Not set"
      ];
      const payoff = loan?.payoffDate ? `Payoff ${new Date(`${loan.payoffDate}T12:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}` : "";
      cols.forEach((label, i) => {
        const x = M + 14 + i * colW;
        txt(x, y + 42, 5.6, label, { bold: true, color: C.muted, spacing: 0.3, maxW: colW - 6 });
        const unset = values[i] === "Not set";
        txt(x, y + 56, 8.6, values[i], { bold: true, color: unset ? C.muted : i === 1 ? C.red : C.ink, maxW: colW - 8 });
        if (i === 4 && payoff) txt(x, y + 67, 6.4, payoff, { color: C.muted, maxW: colW - 8 });
      });
      if (item.notes) txt(M + 16, y + 83, 7, `Note: ${item.notes}`, { color: C.muted, maxW: CW - 32 });
      y += cardH + 10;
    });
    y += 4;
    note("Minimum installments and tenure are the figures you entered; actual balances depend on your lender's statements.");
  }

  // Detail tables ---------------------------------------------------------------------
  section("ASSETS", "Asset register");
  if (assets.length) {
    table(
      [{ label: "ACCOUNT / ITEM", w: 0.36, bold: true }, { label: "CATEGORY", w: 0.26 }, { label: "DETAIL", w: 0.2 }, { label: "BALANCE", w: 0.18, align: "r", bold: true }],
      assets.map(item => [item.name, item.category, item.mobileType || item.mobileReference || "-", money(item.amount)]),
      { total: ["Total assets", money(totals.assets)] }
    );
  } else note("No assets recorded yet.");

  section("INCOME & BUDGET", "Monthly plan lines");
  const planRows = [
    ...power.incomes.map(item => [item.name, { text: "INCOME", color: C.green, bold: true }, item.recurring === false ? "One-time source" : "Monthly source", money(item.amount)]),
    ...power.budgets.map(item => [item.name, { text: "BUDGET", color: C.blue, bold: true }, item.category, money(item.amount)])
  ];
  if (planRows.length) table([{ label: "ITEM", w: 0.36, bold: true }, { label: "TYPE", w: 0.16 }, { label: "CATEGORY", w: 0.3 }, { label: "MONTHLY AMOUNT", w: 0.18, align: "r", bold: true }], planRows);
  else note("No income or budget lines recorded yet.");

  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1, 12);
  const anticipatedMonth = monthKey(nextMonthDate);
  const anticipatedBudgets = power.budgets.filter(item => budgetAppliesInMonth(item, anticipatedMonth));
  const anticipatedBudgetTotal = budgetTotalForMonth(power.budgets, anticipatedMonth);
  const anticipatedMonthLabel = nextMonthDate.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  section("UPCOMING PLAN", `Anticipated budget · ${anticipatedMonthLabel}`);
  if (anticipatedBudgets.length) {
    table(
      [{ label: "BUDGET", w: 0.36, bold: true }, { label: "CATEGORY", w: 0.25 }, { label: "SCHEDULE", w: 0.21 }, { label: "AMOUNT", w: 0.18, align: "r", bold: true }],
      anticipatedBudgets.map(item => [item.name, item.category || "Other", item.recurring === false ? "One-time" : "Repeats monthly", money(item.amount)]),
      { total: [`Expected budget · ${anticipatedMonthLabel}`, money(anticipatedBudgetTotal)] }
    );
  } else note(`No budget lines are scheduled for ${anticipatedMonthLabel}.`);

  section("SPENDING", `Recorded expenses (${period.toLowerCase()})`);
  if (reportSpending.length) {
    table(
      [{ label: "EXPENSE", w: 0.36, bold: true }, { label: "CATEGORY", w: 0.28 }, { label: "MONTH", w: 0.18 }, { label: "AMOUNT", w: 0.18, align: "r", bold: true }],
      reportSpending.map(item => [item.name, item.category, item.month || getReportMonth(), money(item.amount)]),
      { total: ["Total spending", money(plan.spending)] }
    );
  } else note("No spending recorded for this period.");

  section("GOALS", "Quest progress");
  if (quests.length) {
    quests.forEach(quest => {
      ensure(38);
      const progress = questProgress(quest);
      box(M, y, CW, 32, { fill: C.white, stroke: C.line, lw: 0.7, r: 6 });
      txt(M + 14, y + 14, 8.6, quest.name, { bold: true, maxW: CW * 0.5 });
      txt(W - M - 56, y + 14, 7.6, `${money(quest.current)} of ${money(quest.target)}`, { align: "r", color: C.muted });
      txt(W - M - 14, y + 14, 8.6, `${progress}%`, { align: "r", bold: true, color: progress === 100 ? C.green : C.ink });
      box(M + 14, y + 20, CW - 28, 5, { fill: "#EDF2EF", r: 2.5 });
      if (progress > 0) box(M + 14, y + 20, Math.max(5, ((CW - 28) * progress) / 100), 5, { fill: C.green, r: 2.5 });
      y += 40;
    });
  } else note("No quests created yet.");

  // Performance review: scored health indicators, a plain-language summary, and next-month guidance.
  section("PERFORMANCE REVIEW", "Summary of performance and financial health");
  const monthlyView = period !== "Year to date";
  const liquid = sum(assets.filter(item => ["Bank accounts", "Mobile money", "Cash & savings"].includes(item.category)));
  const spendBasis = plan.spending > 0 ? plan.spending : plan.budget;
  const clamp01 = value => Math.max(0, Math.min(1, value));
  const rating = score => score >= 75 ? { text: "Strong", color: C.green } : score >= 45 ? { text: "Fair", color: C.amber } : { text: "Weak", color: C.red };
  const annualRate = loan => {
    if (!loan || loan.interestRate === null || loan.interestRate === undefined) return null;
    const rate = Number(loan.interestRate), kind = String(loan.rateType || "");
    return kind.startsWith("per month") ? rate * 12 : kind.startsWith("per day") ? rate * 365 : rate;
  };
  const comps = [];
  const liveSavingsRate = plan.income > 0 && spendBasis > 0 ? ((plan.income - spendBasis) / plan.income) * 100 : null;
  if (monthlyView && liveSavingsRate !== null) comps.push({ weight: 25, score: clamp01(liveSavingsRate / 20) * 100, label: "Savings rate", result: pct(liveSavingsRate), meaning: liveSavingsRate >= 20 ? "Meets the 20% saving guideline" : "Below the 20% saving guideline" });
  if (monthlyView && plan.budget > 0 && plan.spending > 0) {
    const ratio = plan.spending / plan.budget;
    comps.push({ weight: 15, score: ratio <= 1 ? 100 : clamp01(1 - (ratio - 1) / 0.5) * 100, label: "Budget adherence", result: pct(ratio * 100, 0) + " used", meaning: ratio <= 1 ? "Spending within planned budget" : `Over budget by ${money(plan.spending - plan.budget)}` });
  }
  if (assets.length || liabilities.length) {
    const lev = totals.liabilities === 0 ? 0 : debtToAsset === null ? 100 : debtToAsset;
    comps.push({ weight: 15, score: lev < 30 ? 100 : lev >= 80 ? 0 : (1 - (lev - 30) / 50) * 100, label: "Debt-to-asset ratio", result: totals.liabilities === 0 ? "No debt" : debtToAsset === null ? "No assets" : pct(debtToAsset), meaning: lev < 30 ? "Debt is under 30% of assets" : lev <= 50 ? "Moderate leverage (30-50%)" : "Debt is heavy relative to assets" });
  }
  if (plan.income > 0 && (!liabilities.length || monthlyInstallments > 0)) {
    const load = debtService ?? 0;
    comps.push({ weight: 15, score: load <= 20 ? 100 : load >= 50 ? 0 : (1 - (load - 20) / 30) * 100, label: "Debt service ratio", result: liabilities.length ? pct(load) : "No debt", meaning: load <= 20 ? "Installments are well covered" : load <= 40 ? "Installments are manageable" : "Installments take a large share" });
  }
  const goalQuests = quests.filter(q => Number(q.target) > 0);
  if (goalQuests.length) {
    const avg = goalQuests.reduce((acc, q) => acc + questProgress(q), 0) / goalQuests.length;
    comps.push({ weight: 10, score: avg, label: "Goal progress", result: pct(avg, 0), meaning: "Average progress across quests" });
  }
  const outflow = plan.spending > 0 ? plan.spending : plan.budget;
  const coverMonths = outflow > 0 && monthlyView ? liquid / outflow : null;
  if (coverMonths !== null) comps.push({ weight: 20, score: clamp01(coverMonths / 6) * 100, label: "Emergency cover", result: `${coverMonths.toFixed(1)} months`, meaning: "Liquid savings vs monthly outflow" });
  const weightTotal = comps.reduce((acc, c) => acc + c.weight, 0);
  const healthScore = comps.length >= 2 ? Math.round(comps.reduce((acc, c) => acc + c.score * c.weight, 0) / weightTotal) : null;
  const health = healthScore === null ? { text: "Not enough data", color: C.muted } : healthScore >= 75 ? { text: "STRONG", color: C.green } : healthScore >= 55 ? { text: "STABLE", color: C.blue } : healthScore >= 35 ? { text: "NEEDS ATTENTION", color: C.amber } : { text: "AT RISK", color: C.red };

  const story = [];
  if (plan.income > 0 || plan.spending > 0) story.push(`In ${period.toLowerCase()}, income was ${money(plan.income)} against spending of ${money(plan.spending)}${monthlyView && plan.income > 0 && plan.spending > 0 ? `, a savings rate of ${pct(savingsRate)}` : ""}.`);
  if (entries.length) story.push(`Net worth is ${money(totals.netWorth)} with ${money(totals.assets)} in assets and ${money(totals.liabilities)} in liabilities.`);
  if (liabilities.length && monthlyInstallments > 0) story.push(`Loan installments of ${money(monthlyInstallments)} a month take ${debtService === null ? "an unknown share of" : pct(debtService) + " of"} income.`);
  if (coverMonths !== null) story.push(`Liquid savings cover roughly ${coverMonths.toFixed(1)} months of outflow.`);
  if (!monthlyView) story.push("Switch the report to This month or Last month for spending-based ratings.");
  if (!story.length) story.push("There is not yet enough recorded data to assess performance. Add accounts, income, budgets and spending to unlock this review.");
  const storyLines = wrap(story.join(" "), 8, false, CW - 196);
  const cardH = Math.max(100, storyLines.length * 11.5 + 40);
  ensure(cardH + 16);
  box(M, y, CW, cardH, { fill: C.white, stroke: C.line, lw: 0.8, r: 8 });
  box(M, y, 168, cardH, { fill: C.pale, r: 8 });
  txt(M + 16, y + 20, 6.4, "FINANCIAL HEALTH SCORE", { bold: true, color: C.muted, spacing: 0.7 });
  txt(M + 16, y + 52, 30, healthScore === null ? "--" : String(healthScore), { bold: true, color: health.color });
  if (healthScore !== null) txt(M + 16 + tw(String(healthScore), 30, true) + 5, y + 52, 10, "/ 100", { color: C.muted });
  box(M + 16, y + 62, 136, 5, { fill: "#DCE6DF", r: 2.5 });
  if (healthScore) box(M + 16, y + 62, Math.max(5, (136 * healthScore) / 100), 5, { fill: health.color, r: 2.5 });
  txt(M + 16, y + 82, 7.6, health.text, { bold: true, color: health.color, spacing: 0.8 });
  txt(M + 184, y + 20, 6.4, "PERFORMANCE SUMMARY", { bold: true, color: C.green, spacing: 0.8 });
  storyLines.forEach((line, index) => txt(M + 184, y + 36 + index * 11.5, 8, line, { color: C.body }));
  y += cardH + 16;

  if (comps.length) {
    table(
      [{ label: "INDICATOR", w: 0.24, bold: true }, { label: "RESULT", w: 0.16 }, { label: "RATING", w: 0.14 }, { label: "WHAT IT MEANS", w: 0.46 }],
      comps.map(c => { const r = rating(c.score); return [c.label, c.result, { text: r.text, color: r.color, bold: true }, c.meaning]; })
    );
  }

  // Next-month plan
  section("LOOKING AHEAD", "Suggestions for next month");
  const targetSave = plan.income > 0 ? plan.income * 0.2 : null;
  const questLeft = goalQuests.length ? goalQuests.reduce((acc, q) => acc + Math.max(0, Number(q.target) - Number(q.current)), 0) : null;
  kpiRow([
    { label: "SAVINGS TARGET", value: targetSave === null ? "n/a" : money(targetSave), sub: "20% of income guideline", accent: C.green },
    { label: "SPENDING CEILING", value: targetSave === null ? "n/a" : money(Math.max(0, plan.income - targetSave)), sub: "Keeps the savings target", accent: C.blue },
    { label: "INSTALLMENTS DUE", value: money(monthlyInstallments), sub: liabilities.length ? "Minimum payments" : "No loans recorded", accent: C.amber },
    { label: "GOAL TOP-UP", value: questLeft === null ? "n/a" : money(questLeft / 6), sub: questLeft === null ? "No quest set" : "Finishes quests in ~6 months", accent: C.gold }
  ]);

  const tips = [];
  const currentMonthKey = monthKey();
  const recurringNetIncome = incomeForecastForMonth(power.incomes, currentMonthKey);
  if (recurringNetIncome > 0) {
    const essentialLines = ["Housing", "Food & groceries", "Insurance"].map(category => ({
      category,
      amount: budgetTotalForMonth(power.budgets.filter(item => item.recurring !== false), currentMonthKey, category)
    }));
    const essentialTotal = essentialLines.reduce((sum, item) => sum + item.amount, 0);
    const essentialCeiling = recurringNetIncome * 0.55;
    const recurringExpenses = budgetTotalForMonth(power.budgets.filter(item => item.recurring !== false && !["Savings", "Investments"].includes(item.category)), currentMonthKey);
    const emergencyQuest = quests.find(quest => quest.category === "Emergency Buffer" || /emergency fund/i.test(quest.name || ""));
    const emergencyTarget = recurringExpenses * 6;
    const emergencyRemaining = Math.max(0, emergencyTarget - Number(emergencyQuest?.current || 0));
    const shortGoalCount = goalQuests.filter(quest => quest !== emergencyQuest && quest.deadline && quest.deadline > localDateValue() && monthsUntil(quest.deadline) <= 36).length;
    const rentBudget = power.budgets.filter(item => item.recurring !== false && budgetAppliesInMonth(item, currentMonthKey) && item.category === "Housing" && /\brent\b/i.test(item.name || "")).reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const hasActiveDebt = liabilities.some(item => Number(item.amount) > 0);
    const shortTermRule = emergencyTarget > 0 && emergencyRemaining > 0
      ? `Of the ${money(recurringNetIncome * 0.15)} for nearer goals, send most toward your emergency savings until it can cover six months.`
      : emergencyTarget > 0 && shortGoalCount
        ? `Use ${money(recurringNetIncome * 0.15)} for nearer goals; after the emergency fund is ready, put 60% toward the top-priority goal and share 40% among the others by priority`
        : emergencyTarget > 0
          ? `Use ${money(recurringNetIncome * 0.15)} for nearer goals, divided by priority`
          : `Use ${money(recurringNetIncome * 0.15)} for nearer goals and add recurring expense budgets to set your emergency savings target`;
    tips.push({
      p: "LOW",
      title: "Give your take-home pay a simple plan",
      detail: `Try to keep housing, food and insurance within ${money(essentialCeiling)} (about 55% of net pay). Put ${money(recurringNetIncome * 0.1)} toward ${hasActiveDebt ? "debt" : "investments"}; ${shortTermRule}; divide ${money(recurringNetIncome * 0.15)} among long-term goals by priority; and keep ${money(recurringNetIncome * 0.05)} for everyday extras.`
    });
    if (essentialTotal > essentialCeiling) {
      const largest = [...essentialLines].sort((a, b) => b.amount - a.amount).find(item => item.amount > 0);
      tips.push({ p: "HIGH", title: "Make room in your essential costs", detail: `Housing, food and insurance are ${money(essentialTotal - essentialCeiling)} above the suggested limit. Review ${largest?.category.toLowerCase() || "these costs"} first; protect necessary food and insurance cover.` });
    }
    if (rentBudget > recurringNetIncome / 6) {
      tips.push({ p: "HIGH", title: "Review your rent level", detail: `Your rent is about ${money(rentBudget - recurringNetIncome / 6)} above the monthly guide. The yearly rent guide is no more than two months of net pay.` });
    }
    if (emergencyTarget > 0 && emergencyRemaining > 0) {
      tips.push({ p: "MEDIUM", title: emergencyQuest ? "Build your emergency savings" : "Set an emergency savings goal", detail: emergencyQuest
        ? `A useful target is six months of recurring expenses (${money(emergencyTarget)}). About ${money(emergencyRemaining)} remains; direct most of the nearer-goal savings here until you reach it.`
        : `Six months of your recurring expenses is about ${money(emergencyTarget)}. Create an Emergency Buffer quest to track it, then direct most of your nearer-goal savings there.` });
    }
    const hasShortGoal = goalQuests.some(quest => quest !== emergencyQuest && quest.deadline && quest.deadline > localDateValue() && monthsUntil(quest.deadline) <= 36);
    const hasLongGoal = goalQuests.some(quest => quest !== emergencyQuest && quest.deadline && monthsUntil(quest.deadline) >= 60);
    if (!hasShortGoal || !hasLongGoal) {
      tips.push({ p: "LOW", title: "Add dates to your goals", detail: `Set a target date within three years for nearer goals, or five years or more for long-term goals. When the emergency fund is ready, the nearer-goal amount can follow goal priority.` });
    }
  }
  if (plan.income === 0) tips.push({ p: "HIGH", title: "Record your income", detail: "No income is recorded, so savings and debt ratios cannot be measured. Add your salary and other sources in Power-Up." });
  if (monthlyView && liveSavingsRate !== null) {
    if (liveSavingsRate < 10) tips.push({ p: "HIGH", title: "Lift your savings rate", detail: `Your savings rate is ${pct(liveSavingsRate)}. Moving toward 20% means setting aside about ${money(plan.income * 0.2)} next month, mainly by trimming flexible categories.` });
    else if (liveSavingsRate < 20) tips.push({ p: "MEDIUM", title: "Close the gap to a 20% savings rate", detail: `You are saving ${pct(liveSavingsRate)} of income. Setting aside ${money(plan.income * 0.2)} next month would reach the 20% guideline.` });
    else tips.push({ p: "GOOD", title: "Keep your savings habit going", detail: `A ${pct(liveSavingsRate)} savings rate is healthy. Consider placing the surplus in an interest-earning account so it works for you.` });
  }
  if (monthlyView) {
    const over = budgetCategories.map(cat => ({ cat, planned: budgetTotalForMonth(power.budgets, getReportMonth(), cat), spent: sum(reportSpending.filter(e => e.category === cat)) })).filter(r => r.planned > 0 && r.spent > r.planned).sort((a, b) => (b.spent - b.planned) - (a.spent - a.planned));
    if (over.length) tips.push({ p: over[0].spent - over[0].planned > plan.income * 0.05 ? "HIGH" : "MEDIUM", title: `Rein in ${over[0].cat}`, detail: `${over[0].cat} ran ${money(over[0].spent - over[0].planned)} over its ${money(over[0].planned)} budget. Set a firm cap, or adjust the budget line so it reflects reality.` });
    const unbudgeted = budgetCategories.map(cat => ({ cat, planned: budgetTotalForMonth(power.budgets, getReportMonth(), cat), spent: sum(reportSpending.filter(e => e.category === cat)) })).filter(r => r.planned === 0 && r.spent > 0).sort((a, b) => b.spent - a.spent);
    if (unbudgeted.length) tips.push({ p: "LOW", title: `Budget for ${unbudgeted[0].cat}`, detail: `${money(unbudgeted[0].spent)} was spent on ${unbudgeted[0].cat} with no budget line. Add one so it is planned rather than a surprise.` });
    if (!reportSpending.length && plan.budget > 0) tips.push({ p: "LOW", title: "Log your spending", detail: "No expenses are recorded for this period, so budget tracking is flying blind. Record spending as it happens in Power-Up." });
  }
  if (debtService !== null && debtService > 40) tips.push({ p: "HIGH", title: "Ease the installment load", detail: `Installments take ${pct(debtService)} of income, above the 40% comfort guideline. Speak to lenders about restructuring only if the total cost stays acceptable.` });
  const costly = liabilities.filter(item => annualRate(item.loan) !== null && annualRate(item.loan) > 0).sort((a, b) => annualRate(b.loan) - annualRate(a.loan))[0];
  if (costly) tips.push({ p: annualRate(costly.loan) >= 30 ? "HIGH" : "MEDIUM", title: "Target the costliest debt first", detail: `${costly.name} carries the highest cost (${formatLoanRate(costly.loan)}). After minimum payments, directing any surplus here saves the most interest.` });
  const incomplete = liabilities.find(item => !item.loan || item.loan.minInstallment === null || item.loan.minInstallment === undefined);
  if (incomplete) tips.push({ p: "LOW", title: "Complete your loan details", detail: `Add the interest rate, installment and tenure for ${incomplete.name} so debt ratios and payoff dates are accurate.` });
  if (coverMonths !== null && coverMonths < 6) tips.push({ p: coverMonths < 3 ? "HIGH" : "MEDIUM", title: "Strengthen your emergency buffer", detail: `Liquid savings cover about ${coverMonths.toFixed(1)} months of outflow. Work toward 3 to 6 months, roughly ${money(outflow * 3)} to ${money(outflow * 6)}.` });
  const nextQuest = goalQuests.find(q => questProgress(q) < 100);
  if (nextQuest) tips.push({ p: "MEDIUM", title: `Keep funding ${nextQuest.name}`, detail: `This quest is ${questProgress(nextQuest)}% complete. About ${money((Number(nextQuest.target) - Number(nextQuest.current)) / 6)} a month would finish it in six months.` });
  if (!tips.length) tips.push({ p: "GOOD", title: "Add data to unlock suggestions", detail: "Record accounts, income, a budget and spending, and this section will give tailored guidance for next month." });
  const order = { HIGH: 0, MEDIUM: 1, LOW: 2, GOOD: 3 };
  const tipColor = { HIGH: C.red, MEDIUM: C.amber, LOW: C.blue, GOOD: C.green };
  tips.sort((a, b) => order[a.p] - order[b.p]).slice(0, 8).forEach((tip, index) => {
    const lines = wrap(tip.detail, 7.8, false, CW - 74);
    const h = 34 + lines.length * 11;
    ensure(h + 8);
    box(M, y, CW, h, { fill: C.white, stroke: C.line, lw: 0.8, r: 7 });
    box(M, y + 10, 3, h - 20, { fill: tipColor[tip.p] });
    s.push(`${rgb(C.tint)} rg ${circle(M + 28, py(y + 21), 9)} f\n`);
    txt(M + 28, y + 24, 9, String(index + 1), { bold: true, align: "c", color: C.deep });
    txt(M + 46, y + 21, 9.4, tip.title, { bold: true, maxW: CW - 150 });
    txt(W - M - 14, y + 21, 6.2, tip.p === "GOOD" ? "ON TRACK" : tip.p + " PRIORITY", { bold: true, align: "r", color: tipColor[tip.p], spacing: 0.6 });
    lines.forEach((line, li) => txt(M + 46, y + 35 + li * 11, 7.8, line, { color: C.body }));
    y += h + 8;
  });
  note("Suggestions are rule-based guidelines drawn from your recorded figures, not personalised financial advice.");

  ensure(60);
  y += 4;
  box(M, y, CW, 46, { fill: C.pale, stroke: C.line, lw: 0.6, r: 8 });
  txt(M + 14, y + 16, 6.6, "IMPORTANT NOTICE", { bold: true, color: C.green, spacing: 0.8 });
  txt(M + 14, y + 29, 6.9, "This report is generated from information you entered in NetraOS and stored on your device. It is for personal planning only and", { color: C.muted });
  txt(M + 14, y + 38, 6.9, "is not financial, tax or legal advice. Verify figures with your lenders and official sources before acting on them.", { color: C.muted });
  y += 56;

  // Chrome: header band, footer, watermark (drawn last so page numbers are known) -------
  const total = pages.length;
  pages.forEach((stream, index) => {
    s = stream;
    box(0, 0, W, 52, { fill: C.deep });
    box(0, 50, W, 2, { fill: C.gold });
    eye(M, 11, 30, { tile: true, lid: "#F2F1E1", accent: "#E3B74B", ring: "#1F2937", ringWidth: 1, lidWidth: 7 });
    txt(M + 40, 26, 13.5, "NETRAOS", { bold: true, color: C.white, spacing: 1.2 });
    txt(M + 40, 38, 6.2, "YOUR FINANCIAL OPERATING SYSTEM", { color: "#A9D3BF", spacing: 0.7 });
    txt(W - M, 24, 7.4, "FINANCIAL POSITION REPORT", { bold: true, color: C.gold, align: "r", spacing: 0.9 });
    txt(W - M, 37, 6.8, `${period}  |  ${reportDate}`, { color: "#A9D3BF", align: "r" });
    rule(M, H - 40, W - M, H - 40, C.line, 0.7);
    txt(M, H - 28, 6.6, `NetraOS  |  Account holder: ${preparedFor}  |  ${reportRef}`, { color: C.muted, maxW: CW - 90 });
    txt(W - M, H - 28, 6.6, `Page ${index + 1} of ${total}`, { color: C.muted, bold: true, align: "r" });
    // Translucent watermark centred on the page, sitting over content at low opacity.
    s.push("q /G1 gs\n");
    eye((W - 300) / 2, 255, 300, { lid: C.green, accent: C.gold, ring: C.green, ringWidth: 2.2, lidWidth: 5, irisWidth: 4 });
    txt(W / 2, 600, 34, "NETRAOS", { bold: true, color: C.green, align: "c", spacing: 10 });
    txt(W / 2, 622, 8, "PRIVATE FINANCIAL REPORT", { bold: true, color: C.green, align: "c", spacing: 4 });
    s.push("Q\n");
  });

  // PDF assembly ----------------------------------------------------------------------
  const infoId = 6 + total * 2;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ")}] /Count ${total} >>`,
    "<< /Font << /F1 4 0 R /F2 5 0 R >> /ExtGState << /G1 << /Type /ExtGState /ca 0.07 /CA 0.07 >> >> >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
  ];
  pages.forEach((stream, index) => {
    const body = stream.join("");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources 3 0 R /Contents ${7 + index * 2} 0 R >>`);
    objects.push(`<< /Length ${body.length} >>\nstream\n${body}endstream`);
  });
  const pdfDate = `D:${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}00`;
  objects.push(`<< /Title (NetraOS Financial Position Report) /Author (${esc(preparedFor)}) /Creator (NetraOS) /Producer (NetraOS) /CreationDate (${pdfDate}) >>`);
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach(offset => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  saveFile("netraos-financial-report.pdf", pdf, "application/pdf");
  showToast("Financial report downloaded.");
}

// Route menu selections to date, currency, profile, settings, and export actions.
function handleMenuChoice(action) {
  closePopover();
  if (action.startsWith("power-add:")) {
    const kind = action.slice("power-add:".length);
    if (["income", "budget", "spending"].includes(kind)) openPowerUpDialog(kind);
    else if (kind === "transfer") openTransferDialog();
    return;
  }
  if (action.startsWith("delete-quest:")) {
    deleteQuest(action.slice("delete-quest:".length));
    return;
  }
  if (action === "profile") {
    navigateToAction("Settings", "profile");
    return;
  }
  if (action === "settings") {
    showPage("Settings");
    return;
  }
  if (action === "sign-out") {
    clearSessionInactivityTracking();
    try { appStorage.removeItem(sessionStorageKey); } catch {}
    window.clearTimeout(autoLockNudgeTimer);
    void finishSignOut();
    return;
  }
  if (action.startsWith("date:")) {
    const date = action.slice("date:".length);
    const label = document.querySelector(".date-select-label");
    if (label) label.textContent = date;
    showToast("Selected " + date + ".");
    return;
  }
  if (action.startsWith("setting:")) {
    const [, name, value] = action.split(":");
    if (name === "displayCurrency") {
      if (!getCurrencyState().rates[value]) {
        openCurrencyRatesDialog(value);
        return;
      }
      setSettingsDropdown(name, value, `${displayCurrencies[value].symbol} · ${displayCurrencies[value].name}`);
    } else if (name === "financialYearStartMonth") {
      const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      setSettingsDropdown(name, value, months[Number(value) - 1]);
    }
    return;
  }
  if (action === "currency:rates") {
    openCurrencyRatesDialog();
    return;
  }
  if (action.startsWith("currency:")) {
    const code = action.slice("currency:".length);
    const state = getCurrencyState();
    if (state.rates[code]) {
      state.active = code;
      saveCurrencyState(state);
      updateCurrencySwitcher();
      showPage(crumb.textContent);
      return;
    }
    openCurrencyRatesDialog(code);
    return;
  }
  if (action === "download-csv") {
    downloadSummary();
    return;
  }
  if (action === "download-excel") {
    downloadExcel();
    return;
  }
  if (action === "download-pdf") {
    downloadPDF();
    return;
  }
  showToast(action === "details" ? "Dashboard figures are at zero and ready for your accounts." : "You’re all caught up.");
}

// Page controls and delegated event handlers connect rendered controls to app actions.
navItems.forEach(item => {
  item.addEventListener("click", () => showPage(item.dataset.page));
});

// Search provides quick navigation across the app's main sections.
const appSearch = document.querySelector("[data-app-search]");
const appSearchInput = appSearch?.querySelector("[data-app-search-input]");
const appSearchResults = appSearch?.querySelector(".app-search-results");
function closeAppSearch() {
  if (!appSearchInput || !appSearchResults) return;
  appSearchResults.hidden = true;
  appSearchInput.setAttribute("aria-expanded", "false");
}
function updateAppSearch() {
  if (!appSearchInput || !appSearchResults) return;
  const query = appSearchInput.value.trim().toLowerCase();
  appSearchResults.replaceChildren();
  if (!query) { closeAppSearch(); return; }
  const matches = [...document.querySelectorAll(".desktop-sidebar-nav [data-page]")]
    .map(item => ({ page: item.dataset.page, label: item.textContent.trim().replace(/\s+/g, " ") }))
    .filter(item => item.label.toLowerCase().includes(query) || item.page.toLowerCase().includes(query));
  if (matches.length) {
    matches.forEach(({ page, label }) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "app-search-option";
      option.role = "option";
      option.dataset.searchPage = page;
      option.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM14 4h6v5h-6zM14 12h6v8h-6zM4 14h7v6H4z"/></svg>';
      const text = document.createElement("span");
      text.textContent = label;
      option.append(text);
      appSearchResults.append(option);
    });
  } else {
    const empty = document.createElement("div");
    empty.className = "app-search-empty";
    empty.textContent = "No matching sections";
    appSearchResults.append(empty);
  }
  appSearchResults.hidden = false;
  appSearchInput.setAttribute("aria-expanded", "true");
}
appSearchInput?.addEventListener("input", updateAppSearch);
appSearchInput?.addEventListener("keydown", event => {
  if (event.key === "Escape") { closeAppSearch(); appSearchInput.blur(); }
  if (event.key === "Enter") {
    const first = appSearchResults?.querySelector("[data-search-page]");
    if (first) { showPage(first.dataset.searchPage); appSearchInput.value = ""; closeAppSearch(); appSearchInput.blur(); }
  }
});
appSearchResults?.addEventListener("click", event => {
  const option = event.target.closest("[data-search-page]");
  if (!option) return;
  showPage(option.dataset.searchPage);
  appSearchInput.value = "";
  closeAppSearch();
});
document.addEventListener("pointerdown", event => { if (appSearch && !appSearch.contains(event.target)) closeAppSearch(); });
document.addEventListener("keydown", event => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
  event.preventDefault();
  appSearchInput?.focus();
});

// Phone sidebar menu: opens from the hamburger, closes on backdrop, Escape, navigation, or leaving phone width.
const navDrawer = document.querySelector("#mobile-drawer");
const navToggles = [...document.querySelectorAll("[data-nav-toggle]")];
const mobileMoreMenu = document.querySelector("#mobile-more-menu");
const mobileMoreToggle = document.querySelector("[data-mobile-more]");
let drawerOpener = null;
const phoneNavQuery = window.matchMedia("(max-width: 880px)");
const compactPhoneQuery = window.matchMedia("(max-width: 600px)");
const phoneAccountMenu = document.querySelector("#phone-account-menu");
function closePhoneAccountMenu() {
  if (phoneAccountMenu) phoneAccountMenu.hidden = true;
  document.querySelector(".profile-button")?.setAttribute("aria-expanded", "false");
}
document.addEventListener("pointerdown", event => {
  if (!compactPhoneQuery.matches || phoneAccountMenu?.hidden) return;
  if (event.target.closest(".profile-button, #phone-account-menu")) return;
  closePhoneAccountMenu();
}, true);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && compactPhoneQuery.matches && phoneAccountMenu && !phoneAccountMenu.hidden) {
    closePhoneAccountMenu();
    document.querySelector(".profile-button")?.focus();
  }
});
compactPhoneQuery.addEventListener("change", closePhoneAccountMenu);

function setNavDrawer(open, { restoreFocus = true, opener = drawerOpener } = {}) {
  if (!navDrawer || !navToggles.length) return;
  const wasOpen = appShell.classList.contains("drawer-open");
  appShell.classList.toggle("drawer-open", open);
  document.body.classList.toggle("drawer-scroll-lock", open);
  navToggles.forEach(toggle => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
  navDrawer.inert = !open;
  if (open) {
    drawerOpener = opener;
    (navDrawer.querySelector(".drawer-item.active") || navDrawer.querySelector(".drawer-item"))?.focus();
  } else if (wasOpen && restoreFocus) {
    (opener || drawerOpener || navToggles[0])?.focus();
    drawerOpener = null;
  }
}

function setMobileMoreMenu(open, { restoreFocus = true } = {}) {
  if (!mobileMoreMenu || !mobileMoreToggle) return;
  appShell.classList.toggle("more-menu-open", open);
  mobileMoreMenu.inert = !open;
  mobileMoreMenu.setAttribute("aria-hidden", String(!open));
  mobileMoreToggle.setAttribute("aria-expanded", String(open));
  mobileMoreToggle.setAttribute("aria-label", open ? "Close more pages" : "Open more pages");
  if (open) {
    (mobileMoreMenu.querySelector(".mobile-more-item.active") || mobileMoreMenu.querySelector(".mobile-more-item"))?.focus();
  } else if (restoreFocus) {
    mobileMoreToggle.focus();
  }
}
mobileMoreToggle?.addEventListener("click", () => setMobileMoreMenu(!appShell.classList.contains("more-menu-open")));
mobileMoreMenu?.addEventListener("click", event => {
  if (event.target.closest(".mobile-more-item")) setMobileMoreMenu(false);
});
document.addEventListener("pointerdown", event => {
  if (!appShell.classList.contains("more-menu-open")) return;
  if (mobileMoreMenu?.contains(event.target) || mobileMoreToggle?.contains(event.target)) return;
  setMobileMoreMenu(false, { restoreFocus: false });
}, true);

// On phones the header's date, currency and theme buttons live in the sidebar. The real nodes are
// moved (not cloned) so every querySelector, delegated handler and stored setting keeps working.
const drawerTools = document.querySelector("[data-drawer-tools]");
const movableControls = [".date-select", ".currency-select", ".theme-toggle", ".sign-out-button"]
  .map(selector => document.querySelector(`.topbar-actions ${selector}`))
  .filter(Boolean);
function placeHeaderControls(isPhone) {
  if (!drawerTools) return;
  const home = document.querySelector(".topbar-actions");
  const profile = home?.querySelector(".profile-button");
  movableControls.forEach(control => {
    if (isPhone) drawerTools.append(control);
    else home.insertBefore(control, profile);
  });
}
placeHeaderControls(phoneNavQuery.matches);
phoneNavQuery.addEventListener("change", event => placeHeaderControls(event.matches));
// Keep the drawer toggle's state independent from menus opened inside the drawer.
drawerTools?.addEventListener("click", () => setTimeout(() =>
  navToggles.forEach(toggle => toggle.setAttribute("aria-expanded", String(appShell.classList.contains("drawer-open")))), 0));

navToggles.forEach(toggle => toggle.addEventListener("click", () => {
  const opening = !appShell.classList.contains("drawer-open");
  setNavDrawer(opening, { opener: toggle });
}));
navDrawer?.addEventListener("click", event => {
  if (event.target.closest(".drawer-item, .top-brand")) setNavDrawer(false, { restoreFocus: false });
});
document.querySelector(".drawer-backdrop")?.addEventListener("click", () => setNavDrawer(false));
navDrawer?.querySelector(".drawer-close")?.addEventListener("click", () => setNavDrawer(false));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && appShell.classList.contains("more-menu-open")) {
    setMobileMoreMenu(false);
    return;
  }
  if (event.key === "Tab" && appShell.classList.contains("more-menu-open")) {
    const focusable = [...mobileMoreMenu.querySelectorAll("button")].filter(item => item.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  if (event.key === "Escape" && appShell.classList.contains("drawer-open") && !document.querySelector(".action-popover")) setNavDrawer(false);
  // Keep Tab focus inside the open drawer.
  if (event.key === "Tab" && appShell.classList.contains("drawer-open")) {
    const focusable = [...navDrawer.querySelectorAll("button, a[href]")].filter(item => item.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});
phoneNavQuery.addEventListener("change", event => { if (!event.matches) setNavDrawer(false, { restoreFocus: false }); });
compactPhoneQuery.addEventListener("change", event => { if (!event.matches) setMobileMoreMenu(false, { restoreFocus: false }); });
phoneNavQuery.addEventListener("change", event => {
  if (!appShell.hidden) return;
  const currentPage = decodeURIComponent(window.location.hash.slice(1));
  if (event.matches && ["", "home", "welcome"].includes(currentPage)) {
    let introSeen = false;
    try { introSeen = appStorage.getItem(phoneIntroStorageKey) === "true"; } catch { /* Treat unavailable storage as a first visit. */ }
    if (introSeen) showPhoneWelcome();
    else showPhoneIntro();
  } else if (!event.matches && ["intro", "welcome"].includes(currentPage)) {
    showPublicPage("landing");
  }
});
// If the app locks or signs out while the menu is open, reset it so it is closed on return.
new MutationObserver(() => { if (appShell.hidden) setNavDrawer(false, { restoreFocus: false }); })
  .observe(appShell, { attributes: true, attributeFilter: ["hidden"] });

function friendlyAuthMessage(error, fallback = "We couldn’t complete that just now. This may work again in a little while.") {
  const message = [error?.message, error?.code, error?.details, error?.hint, error?.status, error]
    .filter(value => value !== undefined && value !== null)
    .map(String)
    .join(" ")
    .toLowerCase();
  if (/email.*rate limit|rate limit.*email|over_email_send_rate_limit/.test(message)) {
    return "We’ve sent several account emails recently, so delivery is paused for a little while. We should be able to send another in about an hour.";
  }
  if (/rate limit exceeded|429|too many requests/.test(message)) {
    return "There have been several attempts in a short time, so we’ve paused this for a little while. Another try soon may work.";
  }
  if (/invalid login credentials|invalid.*credentials/.test(message)) {
    return "Those sign-in details didn’t match an account. The email and password are worth checking, and “Forgot your password?” is there if you need a reset link.";
  }
  if (/email not confirmed|email.*not.*confirm/.test(message)) {
    return "This email still needs confirmation. The link may be in your inbox or spam folder. An expired link can be requested again after the email limit resets.";
  }
  if (/pgrst204|could not find the .* column .* in the schema cache/.test(message)) {
    return "You’re signed in, but some account information isn’t available right now. Please try again later or contact support.";
  }
  if (/pgrst205|42p01|could not find the table|relation .* does not exist|schema cache/.test(message)) {
    return "You’re signed in, but some account information isn’t available right now. Please try again later or contact support.";
  }
  if (/row.level security|permission denied|insufficient privilege|not authorized|42501/.test(message)) {
    return "You’re signed in, but we can’t open your account information right now. Please try again later or contact support.";
  }
  if (/user already registered|already.*registered|already.*exists/.test(message)) {
    return "There’s already an account with this email. Signing in or using “Forgot your password?” should get you back in.";
  }
  if (/weak password|password.*too short/.test(message)) {
    return "A password with at least 8 characters is needed.";
  }
  if (/passkey_disabled/.test(message)) {
    return "Passkeys aren’t available here yet. You can still sign in with your email and password.";
  }
  if (/failed to fetch|network|load failed|fetch error/.test(message)) {
    return "We couldn’t reach the sign-in service just now. A connection check and another try may help.";
  }
  if (/sign-in succeeded|could not load your account/.test(message)) {
    return "You’re signed in, but your account data didn’t load just now. Your saved information is still here; another try in a little while may help.";
  }
  return fallback;
}

// Handle local sign-in, profile edits, settings, and financial record submissions.
document.addEventListener("submit", async event => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;

  if (form.matches("[data-auth-form]")) {
    event.preventDefault();
    const formData = new FormData(form);
    const email = String(formData.get("email") || "").trim().toLowerCase();
    const password = String(formData.get("password") || "");
    const isSignup = form.dataset.authForm === "signup";
    const error = form.querySelector(".auth-error");
    const fail = message => {
      error.textContent = message;
      error.classList.remove("success");
      error.hidden = false;
    };
    const passwordRules = isSignup ? signupPasswordRequirements(password) : null;
    const signupPasswordValid = !isSignup || Object.values(passwordRules).every(Boolean);
    if (!email.includes("@") || !password || !signupPasswordValid) {
      if (isSignup) updateSignupPasswordChips(form);
      fail(isSignup
        ? "Use a password with at least 8 characters, one uppercase letter, one special character, and one number."
        : "A valid email address and password are needed.");
      return;
    }
    if (isSignup && password !== String(formData.get("confirmPassword") || "")) {
      fail("The passwords don’t match. Re-enter the same password in both fields.");
      form.querySelector('input[name="confirmPassword"]')?.focus();
      return;
    }

    if (window.NETRAOS_SUPABASE_CONFIG && !window.NetraSupabase?.enabled) {
      fail("We couldn’t connect to the sign-in service just now. A connection check and another try may help.");
      return;
    }

    if (window.NetraSupabase?.enabled) {
      const name = String(formData.get("name") || "").trim();
      let authStage = isSignup ? "sign-up" : "sign-in";
      if (isSignup && name.length < 2) { fail("The name you’d like associated with your account is needed."); return; }
      if (isSignup && !formData.has("acceptTerms")) { fail("Please accept the Terms of Service and acknowledge the Privacy Policy to create your account."); return; }
      setAuthSubmitLoading(form, true);
      try {
        if (isSignup) {
          const termsAcceptedAt = new Date().toISOString();
          const phone = String(formData.get("phone") || "").trim();
          const result = await window.NetraSupabase.signUp(email, password, { full_name: name, phone_number: phone, terms_version: termsVersion, terms_accepted_at: termsAcceptedAt });
          if (result.error) throw result.error;
          if (!result.data.session) {
            error.textContent = `A confirmation email is on its way to ${email}. The link in it will finish setting up your account; you can return here to sign in afterward.`;
            error.classList.add("success");
            error.hidden = false;
            return;
          }
          authStage = "load-account-data";
          const profile = await window.NetraSupabase.bootstrap();
          if (!profile) throw new Error("Account setup completed, but NetraOS couldn’t load your account.");
          showPreferredNamePrompt(profile);
          return;
        }
        const result = await window.NetraSupabase.signIn(email, password);
        if (result.error) throw result.error;
        authStage = "load-account-data";
        const profile = await window.NetraSupabase.bootstrap();
        if (!profile) throw new Error("Sign-in succeeded, but NetraOS could not load your account.");
        if (!profile.username) showPreferredNamePrompt(profile);
        else enterApp(profile);
      } catch (authError) {
        // Friendly text hides the cause; keep the real error in the console for debugging (no email or password logged).
        console.error(`[NetraOS] ${authStage} failed:`, { status: authError?.status, code: authError?.code, message: authError?.message || String(authError), details: authError?.details, hint: authError?.hint }, authError);
        fail(friendlyAuthMessage(authError, isSignup
          ? "We couldn’t finish setting up your account just now. This may work again in a little while."
          : "We couldn’t sign you in just now. Another try or the password-reset link may help."));
      } finally {
        setAuthSubmitLoading(form, false);
      }
      return;
    }

    if (form.dataset.authForm === "signup") {
      const name = String(formData.get("name") || "").trim();
      if (name.length < 2) {
        fail("The name you’d like associated with your profile is needed.");
        return;
      }
      if (!formData.has("acceptTerms")) {
        fail("Creating a profile requires accepting the Terms of Service and acknowledging the Privacy Policy.");
        return;
      }
      const currentProfile = getStoredProfile();
      if (currentProfile && String(currentProfile.email || "").toLowerCase() !== email) {
      fail("This browser already has a local profile. Its saved email address is the one to use when signing in.");
        return;
      }
      if (currentProfile?.passwordHash) {
      fail("A local profile already uses this email. The Log in option will take you back to it.");
        return;
      }
      let passwordVerifier;
      setAuthSubmitLoading(form, true);
      try { passwordVerifier = await createLocalPasswordVerifier(password); }
      catch { fail("We couldn’t set up your password securely in this browser. Please try another browser or device."); return; }
      finally { setAuthSubmitLoading(form, false); }
      const profile = {
        ...(currentProfile || {}),
        name,
        email,
        phone: String(formData.get("phone") || "").trim(),
        ...passwordVerifier,
        termsVersion,
        termsAcceptedAt: new Date().toISOString()
      };
      if (currentProfile) {
        showEmailCodeChallenge({
          email,
          purpose: "account-upgrade",
          title: "Verify your email",
          description: "We found this profile on your device. Verify your email to finish connecting it to an account.",
          onVerified: () => showPreferredNamePrompt(profile)
        });
        return;
      }
      showEmailCodeChallenge({
        email,
        purpose: "account-signup",
        title: "Verify your email",
        description: "We’ll use this code to finish setting up your account.",
        onVerified: () => showPreferredNamePrompt(profile)
      });
      return;
    }

    const profile = getStoredProfile();
    if (!profile || String(profile.email || "").toLowerCase() !== email) {
      fail("We couldn’t find a profile for that email in this browser. If this is your first time here, you can create a profile.");
      return;
    }
    if (!profile.passwordHash || !profile.passwordSalt) {
      fail("This profile uses an older sign-in method. Please create an account and confirm your email to finish upgrading it.");
      return;
    }
    let passwordMatches = false;
    setAuthSubmitLoading(form, true);
    try { passwordMatches = await verifyLocalPassword(password, profile); }
    catch { fail("We couldn’t verify your password securely in this browser. Another browser or device may help."); return; }
    finally { setAuthSubmitLoading(form, false); }
    if (!passwordMatches) { fail("That password didn’t match this local profile. Please try again."); return; }
    showEmailCodeChallenge({
      email,
      purpose: "login-two-factor",
      title: "Verify your sign-in",
      description: "We’ll use this code to finish signing you in.",
      onVerified: () => enterApp(profile)
    });
  }

  if (form.matches("[data-account-form='profile']")) {
    event.preventDefault();
    const afterSave = settingsAfterSave;
    settingsAfterSave = null;
    const formData = new FormData(form);
    const existingProfile = getStoredProfile() || {};
    const photoInput = form.querySelector('input[name="photo"]');
    const photoFile = photoInput?.files?.[0];
    if (photoFile && !isProfileImageFile(photoFile)) {
      showToast("Pick a photo under 12 MB.");
      return;
    }
    let image = form.dataset.removeImage === "true" ? "" : getProfilePhotoSource(existingProfile);
    if (photoFile) {
      try {
        image = await compressProfileImage(photoFile);
      } catch {
        showToast("Unable to process that profile image.");
        return;
      }
    }
    const profile = {
      ...existingProfile,
      name: String(formData.get("name") || "").trim(),
      username: String(formData.get("username") || "").trim().replace(/\s+/g, " "),
      email: String(formData.get("email") || "").trim().toLowerCase(),
      phone: String(formData.get("phone") || "").trim(),
      sex: String(formData.get("sex") || ""),
      dateOfBirth: String(formData.get("dateOfBirth") || ""),
      image
    };
    if (window.NetraSupabase?.enabled) {
      const authUser = await window.NetraSupabase.getUser();
      if (authUser?.email?.toLowerCase() !== profile.email.toLowerCase()) {
        showToast("To change your email, follow the confirmation link sent to your current address.");
        return;
      }
    }
    if (profile.name.length < 2 || !profile.username || profile.username.length > 40 || !profile.email.includes("@") || (profile.dateOfBirth && profile.dateOfBirth > localDateValue())) {
      showToast(profile.dateOfBirth > localDateValue()
        ? "Date of birth cannot be in the future."
        : "Enter a valid full name, preferred name, and email address.");
      return;
    }
    try {
      saveStoredProfile(profile);
      setProfileName(profile.username);
      applyProfileAvatar();
      if (profilePreviewUrl) URL.revokeObjectURL(profilePreviewUrl);
      profilePreviewUrl = "";
      if (form.closest(".settings-page")) {
        activeSettingsTab = "profile";
        showPage("Settings");
      } else showPage("Profile");
      afterSave?.();
      showToast("Profile saved.");
    } catch {
      showToast("Unable to save the profile.");
    }
  }

  if (form.matches("[data-account-form='settings']")) {
    event.preventDefault();
    const afterSave = settingsAfterSave;
    settingsAfterSave = null;
    const formData = new FormData(form);
    const previousSettings = getStoredSettings();
    const paydayRaw = String(formData.get("paydayAnchorDay") ?? "").trim();
    const paydayDay = Number(paydayRaw);
    if (!paydayRaw || !Number.isInteger(paydayDay) || paydayDay < 1 || paydayDay > 31) {
      showToast("Enter a payday between 1 and 31.");
      form.querySelector('[name="paydayAnchorDay"]')?.focus();
      return;
    }
    const settings = {
      alwaysShowCents: formData.has("alwaysShowCents"),
      reduceMotion: formData.has("reduceMotion"),
      themeMode: ["light", "dark", "system"].includes(formData.get("themeMode")) ? String(formData.get("themeMode")) : previousSettings.themeMode,
      darkMode: formData.get("themeMode") === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : formData.get("themeMode") === "dark",
      goalNotifications: formData.has("goalNotifications"),
      monthlyReminders: formData.has("monthlyReminders"),
      debtNotifications: formData.has("debtNotifications"),
      budgetNotifications: formData.has("budgetNotifications"),
      performanceTelemetryConsent: previousSettings.performanceTelemetryConsent,
      cookieConsentVersion: previousSettings.cookieConsentVersion,
      financialYearStartMonth: Number(formData.get("financialYearStartMonth")),
      paydayAnchorDay: paydayDay,
      autoLockPromptDismissed: previousSettings.autoLockPromptDismissed,
      privacyShortcut: String(formData.get("privacyShortcut") || "Shift+S"),
      taxPaye: formData.has("taxPaye"),
      taxNssf: formData.has("taxNssf"),
      taxShif: formData.has("taxShif"),
      taxAhl: formData.has("taxAhl"),
      personalRelief: Math.max(0, Number(formData.get("personalRelief") || 0)),
      insuranceRelief: Math.max(0, Number(formData.get("insuranceRelief") || 0)),
      customRelief: Math.max(0, Number(formData.get("customRelief") || 0)),
      monthlyBackupPrompt: formData.has("monthlyBackupPrompt"),
      lastBackupPromptAt: previousSettings.lastBackupPromptAt,
      accentProfile: normalizeAccent(String(formData.get("accentProfile") || "leo")),
      showXpPoints: formData.has("showXpPoints"),
      questSounds: formData.has("questSounds"),
      questAnimations: formData.has("questAnimations"),
      lockTimeoutMinutes: Number(formData.get("lockTimeoutMinutes") || 0),
      localPinSalt: previousSettings.localPinSalt,
      localPinHash: previousSettings.localPinHash,
      localPinLength: previousSettings.localPinLength,
      accountPinEnabled: previousSettings.accountPinEnabled
    };
    if (settings.monthlyBackupPrompt && !previousSettings.monthlyBackupPrompt) settings.lastBackupPromptAt = new Date().toISOString();
    const newPin = String(formData.get("newPin") || "");
    const confirmPin = String(formData.get("confirmPin") || "");
    const changingExistingPin = Boolean((previousSettings.localPinHash || previousSettings.accountPinEnabled) && (formData.has("clearPin") || newPin || confirmPin));
    if (changingExistingPin) {
      const currentPin = String(formData.get("currentPin") || "");
      let currentPinMatches = false;
      try { currentPinMatches = await verifyWorkspacePin(currentPin, previousSettings); } catch { /* Treat unavailable verification as an invalid confirmation. */ }
      if (!currentPinMatches) {
        showToast("Enter your current PIN to change or remove it, or use Forgot your current PIN.");
        form.querySelector('input[name="currentPin"]')?.focus();
        return;
      }
    }
    if (formData.has("clearPin") && (previousSettings.localPinHash || previousSettings.accountPinEnabled)) {
      const password = String(formData.get("pinRemovalPassword") || "");
      let passwordMatches = false;
      try { passwordMatches = await verifyAccountPassword(password); } catch { /* Treat unavailable account verification as invalid. */ }
      if (!passwordMatches) {
        showToast(window.NetraSupabase?.enabled && !navigator.onLine
          ? "Connect to the internet to verify your account password before removing the PIN."
          : "Enter your correct account password to remove the current PIN.");
        form.querySelector('input[name="pinRemovalPassword"]')?.focus();
        return;
      }
    }
    if (formData.has("clearPin")) {
      settings.localPinSalt = "";
      settings.localPinHash = "";
      settings.localPinLength = 4;
      settings.lockTimeoutMinutes = 0;
    } else if (newPin || confirmPin) {
      if (!/^[0-9]{4}$/.test(newPin) || newPin !== confirmPin) {
        showToast("Enter and confirm the same four-digit PIN.");
        return;
      }
      try {
        Object.assign(settings, await createLocalPinVerifier(newPin), { localPinLength: 4 });
      } catch {
        showToast("Secure local PIN setup is unavailable in this browser context.");
        return;
      }
    }
    if (settings.lockTimeoutMinutes && !settings.localPinHash && !settings.accountPinEnabled && !newPin) {
      showToast("Set a four-digit PIN before enabling auto-lock.");
      return;
    }
    const desiredCurrency = String(formData.get("displayCurrency") || "KES");
    const currencyState = getCurrencyState();
    if (!currencyState.rates[desiredCurrency]) {
      showToast(`Set a manual exchange rate for ${desiredCurrency} before selecting it.`);
      openCurrencyRatesDialog(desiredCurrency);
      return;
    }
    if (formData.has("clearPin") || newPin) {
      const cloud = window.NetraSupabase;
      if (cloud?.enabled) {
        let cloudUser = null;
        try { cloudUser = await cloud.getUser(); } catch {
          if (navigator.onLine || previousSettings.accountPinEnabled) {
            showToast("Unable to check your account session. Try again when connected.");
            return;
          }
        }
        if (!navigator.onLine && (cloudUser || previousSettings.accountPinEnabled)) {
          showToast("Connect to the internet before changing this account’s PIN.");
          return;
        }
        if (cloudUser) {
          try {
            const supported = formData.has("clearPin") ? await cloud.clearPin() : await cloud.setPin(newPin);
            settings.accountPinEnabled = !formData.has("clearPin") && supported;
          } catch {
            showToast("The account PIN could not be updated. Check your connection and try again.");
            return;
          }
        }
      }
    }
    currencyState.active = desiredCurrency;
    try {
      saveCurrencyState(currencyState);
      appStorage.setItem(settingsStorageKey, JSON.stringify(settings));
      setPrivacyMode(formData.has("privacyShield"));
      recordSecurityAudit("Updated local security and privacy settings");
      applyStoredSettings();
      updateCurrencySwitcher();
      showPage(crumb.textContent);
      scheduleAutoLock();
      maybePromptForBackup();
      afterSave?.();
      showToast("Settings saved.");
    } catch {
      showToast("Couldn’t save your settings. Please try again.");
    }
  }
});

// Route clicks for app actions, dialog controls, profile menus, and privacy controls.
document.addEventListener("click", async event => {
  const target = event.target;
  const homeLink = target.closest("[data-home-link]");
  if (homeLink) {
    event.preventDefault();
    if (!appShell.hidden) showPage("Dashboard");
    else showPublicPage("landing");
    return;
  }
  const passwordReset = target.closest("[data-password-reset]");
  if (passwordReset) {
    const form = passwordReset.closest(".auth-content")?.querySelector("[data-auth-form]");
    const email = String(form?.elements.email.value || "").trim().toLowerCase();
    if (!email.includes("@")) { showToast("Your account email is needed for a reset link. It can be added above whenever you’re ready."); form?.elements.email.focus(); return; }
    if (!window.NetraSupabase?.enabled) { showToast("Password reset isn’t available just now because the sign-in service couldn’t connect. It may work again in a little while."); return; }
    window.NetraSupabase.resetPassword(email).then(({ error }) => {
      if (error) showToast(friendlyAuthMessage(error, "We couldn’t send a reset link just now. Another try in a little while may help."));
      else showToast("If there’s an account for that email, a password reset link is on its way. It may take a few minutes to arrive.");
    }).catch(error => showToast(friendlyAuthMessage(error, "We couldn’t send a reset link just now. Another try in a little while may help.")));
    return;
  }
  const publicLink = target.closest("[data-public-action]");
  if (publicLink && publicLink.tagName === "A" && publicLink.target !== "_blank") {
    const action = publicLink.dataset.publicAction;
    if (["signup", "login", "landing", "terms", "privacy", "cookies"].includes(action)) {
      event.preventDefault();
      showPublicPage(action);
      return;
    }
  }
  const themeToggle = target.closest("[data-theme-toggle]");
  if (themeToggle) {
    // Save the appearance choice with the other local preferences so it survives reloads.
    const settings = getStoredSettings();
    settings.themeMode = settings.darkMode ? "light" : "dark";
    settings.darkMode = settings.themeMode === "dark";
    appShell.classList.toggle("theme-dark", settings.darkMode);
    publicShell.classList.toggle("theme-dark", settings.darkMode);
    document.body.classList.toggle("theme-dark", settings.darkMode);
    try {
      appStorage.setItem(settingsStorageKey, JSON.stringify(settings));
      applyStoredSettings();
      showToast(settings.darkMode ? "Dark mode enabled." : "Light mode enabled.");
    } catch {
      applyStoredSettings();
      showToast("Your theme changed for now, but couldn’t be saved. Please try again.");
    }
    return;
  }
  const onboardingAction = target.closest("[data-onboarding-action]");
  if (onboardingAction) {
    const action = onboardingAction.dataset.onboardingAction;
    if (action === "account") openInventoryDialog("add-asset");
    else if (action === "goal") {
      const placeholder = getQuests().find(quest => !(Number(quest.target) > 0));
      openQuestDialog(placeholder?.id || "");
    } else if (action === "income") openPowerUpDialog("income");
    else if (action === "budget") openPowerUpDialog("budget");
    return;
  }
  const exploreLink = target.closest(".landing-text-link[href='#features']");
  if (exploreLink) {
    const features = document.querySelector("#features");
    if (features) {
      event.preventDefault();
      window.history.replaceState(null, "", "#features");
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      features.scrollIntoView({ behavior, block: "start" });
    }
    return;
  }
  if (target.closest(".landing-back-top")) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) window.scrollTo(0, 0);
    else window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  const menuItem = target.closest("[data-menu-choice]");
  if (menuItem) {
    handleMenuChoice(menuItem.dataset.menuChoice);
    return;
  }
  const pageLink = target.closest("[data-jump]");
  if (pageLink) {
    event.preventDefault();
    navigateToAction(pageLink.dataset.jump, pageLink.dataset.jumpAction || "");
    return;
  }
  const button = target.closest("button");
  if (!button) return;
  if (button.matches("[data-choose-profile-image]")) {
    const form = button.closest("form");
    const input = form?.querySelector('input[name="photo"]');
    if (form) form.dataset.removeImage = "false";
    input?.click();
    return;
  }
  if (button.matches(".profile-button") && compactPhoneQuery.matches) {
    const menu = document.querySelector("#phone-account-menu");
    const open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(open));
    if (menu) menu.hidden = !open;
    return;
  }
  if (button.matches("[data-phone-account-go]")) {
    closePhoneAccountMenu();
    const [page, action] = button.dataset.phoneAccountGo.split(":");
    if (action) navigateToAction(page, action);
    else showPage(page);
    return;
  }
  if (button.matches("[data-phone-currency]")) {
    document.querySelector(".currency-select")?.click();
    const popover = document.querySelector(".action-popover");
    if (popover) {
      const rect = button.getBoundingClientRect();
      popover.style.left = Math.max(12, Math.min(rect.left, window.innerWidth - popover.offsetWidth - 12)) + "px";
      popover.style.top = Math.max(12, Math.min(rect.bottom + 6, window.innerHeight - popover.offsetHeight - 12)) + "px";
    }
    closePhoneAccountMenu();
    return;
  }
  if (button.matches("[data-phone-sign-out]")) {
    const profileButton = document.querySelector(".profile-button");
    const menu = document.querySelector("#phone-account-menu");
    if (menu) menu.hidden = true;
    profileButton?.setAttribute("aria-expanded", "false");
    handleMenuChoice("sign-out");
    return;
  }
  if (button.matches(".notification-toggle")) {
    toggleNotificationCenter(button);
    return;
  }
  if (button.matches("[data-notification-read-all]")) {
    saveInAppNotifications(getInAppNotifications().map(item => ({ ...item, read: true })));
    renderNotificationCenter();
    return;
  }
  if (button.matches("[data-notification-dismiss]")) {
    const id = button.dataset.notificationDismiss;
    saveInAppNotifications(getInAppNotifications().filter(item => item.id !== id));
    renderNotificationCenter();
    return;
  }
  if (button.matches("[data-notification-open]")) {
    const id = button.dataset.notificationOpen;
    const items = getInAppNotifications();
    const item = items.find(entry => entry.id === id);
    if (item) {
      item.read = true;
      saveInAppNotifications(items);
      activeNotificationId = id;
      renderNotificationCenter();
    }
    return;
  }
  if (button.matches("[data-notification-back]")) {
    activeNotificationId = "";
    renderNotificationCenter();
    return;
  }
  if (button.matches("[data-notification-action]")) {
    const id = button.dataset.notificationAction;
    const items = getInAppNotifications();
    const item = items.find(entry => entry.id === id);
    if (item) {
      item.read = true;
      saveInAppNotifications(items);
      activeNotificationId = "";
      closeNotificationCenter();
      const route = String(item.actionTarget || "");
      if (route.toLowerCase() === "settings:payday") navigateToAction("Settings", "payday");
      else if (["Dashboard", "Inventory", "Power-Up", "Quests", "Stats", "Achievements", "Contact", "Profile", "Settings"].includes(item.page)) {
        let [actionPage, action] = route.split(":", 2);
        if (!action && actionPage === "Power-Up") {
          if (/emergency fund/i.test(item.body || "")) {
            const emergency = getQuests().find(quest => quest.category === "Emergency Buffer" || /emergency fund/i.test(quest.name || ""));
            actionPage = "Quests";
            action = emergency?.id || "add";
          } else if (/income/i.test(item.actionLabel || item.title || "")) action = "income";
          else if (/spend/i.test(`${item.title || ""} ${item.body || ""}`)) action = "spending";
          else action = "budget";
        }
        if (!actionPage || !["Dashboard", "Inventory", "Power-Up", "Quests", "Stats", "Achievements", "Contact", "Profile", "Settings"].includes(actionPage)) actionPage = item.page;
        navigateToAction(actionPage, action || "");
      }
    }
    return;
  }
  if (button.matches("[data-inventory-toggle]")) {
    const row = button.closest(".inventory-account-row");
    const details = row?.querySelector("[data-inventory-details]");
    if (row && details) {
      const expanded = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(expanded));
      button.setAttribute("aria-label", `${expanded ? "Hide" : "Show"} ${row.dataset.inventoryType === "asset" ? "asset" : "liability"} details for ${row.querySelector(".inventory-account-name strong")?.textContent || "item"}`);
      details.hidden = !expanded;
      row.classList.toggle("is-expanded", expanded);
    }
    return;
  }
  if (button.matches("[data-security-audit-download]")) {
    const period = button.closest(".settings-audit")?.querySelector("[data-security-audit-period]")?.value;
    downloadSecurityAudit(period);
    return;
  }
  if (button.matches("[data-delete-passkey]")) {
    void handlePasskeySettingsAction("delete-passkey", button);
    return;
  }
  if (button.matches("[data-pin-recovery]")) {
    showPinRecovery();
    return;
  }
  if (button.matches("[data-settings-action]")) {
    if (button.dataset.settingsAction === "replay-tour") { showPage("Dashboard"); startAppTour({ force: true, full: true }); }
    if (button.dataset.settingsAction === "export-json") downloadAllLocalData("json");
    else if (button.dataset.settingsAction === "export-csv") downloadAllLocalData("csv");
    else if (button.dataset.settingsAction === "download-summary-csv") downloadSummary();
    else if (button.dataset.settingsAction === "download-summary-excel") downloadExcel();
    else if (button.dataset.settingsAction === "download-summary-pdf") downloadPDF();
    else if (button.dataset.settingsAction === "manage-rates") openCurrencyRatesDialog();
    else if (["register-passkey", "refresh-passkeys"].includes(button.dataset.settingsAction)) void handlePasskeySettingsAction(button.dataset.settingsAction, button);
    else if (button.dataset.settingsAction === "clear-data") clearAllLocalData();
    else if (button.dataset.settingsAction === "delete-account") showPermanentAccountDeletion();
    else if (button.dataset.settingsAction === "download-terms") downloadLegalDocument("terms");
    else if (button.dataset.settingsAction === "download-privacy") downloadLegalDocument("privacy");
    else if (button.dataset.settingsAction === "download-cookies") downloadLegalDocument("cookies");
    return;
  }
  if (button.matches("[data-remove-profile-image]")) {
    const form = button.closest("form");
    const input = form?.querySelector('input[name="photo"]');
    const preview = document.querySelector(".profile-photo-preview");
    if (input) input.value = "";
    if (form) form.dataset.removeImage = "true";
    if (preview) {
      const name = form?.querySelector('input[name="name"]')?.value || "";
      const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
      preview.innerHTML = `<span>${escapeHTML(initials)}</span>`;
    }
    if (profilePreviewUrl) URL.revokeObjectURL(profilePreviewUrl);
    profilePreviewUrl = "";
    return;
  }
  if (button.matches("[data-public-action]")) {
    const action = button.dataset.publicAction;
    if (["signup", "login", "landing", "terms", "privacy", "cookies"].includes(action)) {
      showPublicPage(action);
    }
    return;
  }
  if (button.matches("[data-settings-dropdown]")) {
    openMenu(button, settingsDropdownChoices(button.dataset.settingsDropdown));
    return;
  }
  if (button.matches(".date-select")) {
    openMenu(button, getRecentNavigationMonths(12));
    return;
  }
  if (button.matches(".currency-select")) {
    const current = getCurrencyState();
    const choices = Object.entries(displayCurrencies).map(([code, currency]) => ({
      label: `${code === current.active ? "✓ " : ""}${currency.symbol} · ${currency.name}${current.rates[code] ? "" : " · Set rate"}`,
      action: `currency:${code}`
    }));
    choices.push({ label: "Manage exchange rates…", action: "currency:rates" });
    openMenu(button, choices);
    return;
  }
  if (button.matches(".more-button")) {
    openMenu(button, [
      { label: "View details", action: "details" },
      { label: "Download Excel workbook (.xls)", action: "download-excel" },
      { label: "Download CSV", action: "download-csv" }
    ]);
    return;
  }
  if (button.matches(".delete-quest")) {
    deleteQuest(button);
    return;
  }
  if (button.matches("[data-quest-action='add']")) {
    openQuestDialog();
    return;
  }
  if (button.matches("[data-quest-filter]")) {
    const panel = button.closest(".quest-page-panel");
    const filter = button.dataset.questFilter;
    if (!panel || !["active", "completed", "all"].includes(filter)) return;
    activeQuestFilter = filter;
    const quests = getQuests();
    const active = activeQuests(quests);
    const completed = quests.filter(quest => questProgress(quest) === 100).length;
    const visible = questsForFilter(quests);
    panel.querySelectorAll("[data-quest-filter]").forEach(tab => {
      const selected = tab.dataset.questFilter === filter;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-pressed", String(selected));
      const count = tab.querySelector("span");
      if (count) count.textContent = String(tab.dataset.questFilter === "active" ? active.length : tab.dataset.questFilter === "completed" ? completed : quests.length);
    });
    const list = panel.querySelector("[data-quest-list]");
    if (list) list.innerHTML = visible.length ? renderQuestRows(visible) : renderQuestEmptyState(filter, active.length < 4);
    const count = panel.querySelector(".inventory-account-count");
    if (count) count.textContent = `${visible.length} ${visible.length === 1 ? "goal" : "goals"}`;
    return;
  }
  if (button.matches("[data-quest-actions]")) {
    const id = button.dataset.questActions;
    openMenu(button, [{ label: "Delete quest", action: `delete-quest:${id}` }]);
    return;
  }
  if (button.matches("[data-edit-quest]")) {
    openQuestDialog(button.dataset.editQuest);
    return;
  }
  if (button.matches("[data-inventory-action]")) {
    openInventoryDialog(button.dataset.inventoryAction);
    return;
  }
  if (button.matches("[data-inventory-filter]")) {
    const filter = button.dataset.inventoryFilter;
    const section = button.closest(".inventory-accounts");
    if (!section || !["all", "asset", "liability"].includes(filter)) return;
    section?.querySelectorAll("[data-inventory-filter]").forEach(option => {
      const active = option === button;
      option.classList.toggle("active", active);
      option.setAttribute("aria-pressed", String(active));
    });
    const rows = [...section.querySelectorAll(".inventory-account-rows > .inventory-account-row")];
    let visibleCount = 0;
    rows.forEach(row => {
      const visible = filter === "all" || row.dataset.inventoryType === filter;
      row.hidden = !visible;
      row.style.display = visible ? "" : "none";
      if (!row.hidden) visibleCount += 1;
    });
    section.querySelectorAll("[data-inventory-group-heading]").forEach(heading => {
      heading.hidden = filter !== "all" && heading.dataset.inventoryGroupHeading !== filter;
    });
    const empty = section.querySelector("[data-inventory-filter-empty]");
    if (empty) empty.hidden = visibleCount !== 0 || rows.length === 0;
    return;
  }
  if (button.matches("[data-power-action]")) {
    if (button.dataset.powerAction === "received-income") {
      const forecast = button.closest(".cashflow-forecast");
      const selectedDate = forecast?.querySelector("[data-forecast-date].is-selected")?.dataset.forecastDate || localDateValue();
      const selectedMonth = selectedDate.slice(0, 7);
      const dueSources = getPowerUpData().incomes.filter(item => incomeExpectedInMonth(item, selectedMonth)
        && forecastPaymentDate(item, selectedMonth) === selectedDate);
      try {
        openPowerUpDialog("received-income", null, {
          date: selectedDate,
          sourceId: dueSources.length === 1 ? dueSources[0].id : ""
        });
      } catch (error) {
        console.error("Could not open the received-income form", error);
        showToast("Couldn’t open the income form. Please try again.");
      }
    } else {
      openPowerUpDialog(button.dataset.powerAction);
    }
    return;
  }
  if (button.matches("[data-forecast-month-nav]")) {
    const nextOffset = incomeCalendarOffset + (button.dataset.forecastMonthNav === "next" ? 1 : -1);
    if (nextOffset < -2 || nextOffset > 11) return;
    const forecast = button.closest(".cashflow-forecast");
    incomeCalendarOffset = nextOffset;
    if (forecast) {
      const replacement = document.createElement("div");
      replacement.innerHTML = renderIncomeForecast(getPowerUpData().incomes);
      forecast.replaceWith(replacement.firstElementChild);
    }
    return;
  }
  if (button.matches("[data-forecast-date]")) {
    const forecast = button.closest(".cashflow-forecast");
    const selectedDate = button.dataset.forecastDate;
    const month = selectedDate.slice(0, 7);
    const payments = getPowerUpData().incomes
      .filter(item => incomeExpectedInMonth(item, month) && forecastPaymentDate(item, month) === selectedDate)
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    const details = forecast?.querySelector("[data-forecast-selected-day]");
    if (details) {
      details.hidden = false;
      const dateLabel = new Date(`${selectedDate}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
      const total = payments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const rows = payments.map(item => `<li><span><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.category || "Income")}</small><b>${formatKsh(item.amount)}</b></span><div class="forecast-income-actions"><button type="button" data-edit-power-item="income" data-item-id="${escapeHTML(item.id)}" aria-label="Edit ${escapeHTML(item.name)}" title="Edit planned income">Edit</button><button type="button" data-delete-power-item="income" data-item-id="${escapeHTML(item.id)}" aria-label="Delete ${escapeHTML(item.name)}" title="Delete planned income">×</button></div></li>`).join("");
      details.innerHTML = payments.length
        ? `<div class="forecast-selected-day-heading"><strong>${escapeHTML(dateLabel)}</strong><b>${formatKsh(total)} expected</b></div><ul>${rows}</ul>`
        : `<strong>${escapeHTML(dateLabel)}</strong><span>No income is planned for this date.</span>`;
      forecast.querySelectorAll("[data-forecast-date]").forEach(day => {
        const selected = day === button;
        day.classList.toggle("is-selected", selected);
        day.setAttribute("aria-pressed", String(selected));
      });
    }
    return;
  }
  if (button.matches("[data-dashboard-chart-view]")) {
    const requestedView = button.dataset.dashboardChartView;
    if (["cashflow", "position", "quests"].includes(requestedView)) {
      dashboardChartView = requestedView;
      updateDashboardCashflowChart();
    }
    return;
  }
  if (button.matches("[data-power-fab]")) {
    setPowerFab(false);
    handleMenuChoice(`power-add:${button.dataset.powerFab}`);
    return;
  }
  if (button.matches("[data-power-add-menu]") && window.matchMedia("(max-width: 760px)").matches) {
    setPowerFab(document.querySelector("[data-power-fab-row]")?.hidden !== false);
    return;
  }
  if (button.matches("[data-power-add-menu]")) {
    openMenu(button, [
      { label: "Add income", action: "power-add:income" },
      { label: "Add budget", action: "power-add:budget" },
      { label: "Record spending", action: "power-add:spending" },
      { label: "Transfer between accounts", action: "power-add:transfer" }
    ]);
    return;
  }
  if (button.matches("[data-edit-power-item]")) {
    openPowerUpDialog(button.dataset.editPowerItem, button.dataset.itemId);
    return;
  }
  if (button.matches("[data-edit-entry]")) {
    const entry = getInventoryEntries().find(item => item.id === button.dataset.editEntry);
    if (entry) openInventoryDialog(entry.type === "asset" ? "add-asset" : "add-liability", entry.id);
    return;
  }
  if (button.matches(".phone-panel-toggle")) {
    const panel = button.closest(".phone-collapsible");
    setPhoneToggleState(panel, !panel.classList.contains("phone-expanded"));
    return;
  }
  if (button.matches("[data-delete-power-item]")) {
    const current = getPowerUpData();
    const item = [...current.incomes, ...current.budgets, ...current.spending].find(entry => entry.id === button.dataset.itemId);
    const movesMoney = Boolean(item?.accountId) && (button.dataset.deletePowerItem === "spending" || item.status === "received");
    if (await confirmAction({ title: `Delete “${item?.name || "this item"}”?`, text: `${movesMoney ? "The linked account balance will be adjusted. " : ""}This can’t be undone.`, confirm: "Delete", danger: true }) !== "confirm") return;
    const data = getPowerUpData();
    const list = button.dataset.deletePowerItem === "income"
      ? "incomes"
      : button.dataset.deletePowerItem === "spending" ? "spending" : "budgets";
    const deleting = data[list].find(item => item.id === button.dataset.itemId);
    if (list === "incomes" && deleting?.status === "received" && deleting.sourceId) {
      const sourceIndex = data.incomes.findIndex(item => item.id === deleting.sourceId);
      if (sourceIndex >= 0) data.incomes[sourceIndex] = { ...data.incomes[sourceIndex], receivedMonths: (data.incomes[sourceIndex].receivedMonths || []).filter(month => month !== (deleting.date || "").slice(0, 7)) };
    }
    const updated = data[list].filter(item => item.id !== button.dataset.itemId);
    data[list] = updated;
    const accountUpdate = list === "spending" || (list === "incomes" && deleting?.status === "received")
      ? adjustAccountBalanceForRecordChange(deleting, null, list === "incomes" ? "income" : "spending")
      : { changed: false };
    if (accountUpdate.error) {
      showToast(accountUpdate.error);
      return;
    }
    try {
      savePowerUpData(data);
      recordSecurityAudit("Removed a monthly plan item");
      refreshFinancialPage();
      showToast("Monthly plan item removed.");
    } catch {
      if (accountUpdate.changed) adjustAccountBalanceForRecordChange(null, deleting, list === "incomes" ? "income" : "spending");
      showToast("Couldn’t save your changes. Please try again.");
    }
    return;
  }
  if (button.matches(".inventory-delete")) {
    const id = button.dataset.deleteEntry;
    const name = getInventoryEntries().find(entry => entry.id === id)?.name || "this item";
    if (await confirmAction({ title: `Delete “${name}”?`, text: "It will no longer count towards your net worth. This can’t be undone.", confirm: "Delete", danger: true }) !== "confirm") return;
    const entries = getInventoryEntries().filter(entry => entry.id !== id);
    try {
      saveInventoryEntries(entries);
      recordSecurityAudit("Removed an asset or liability record");
      content.innerHTML = renderInventoryPage();
      showToast("Inventory item removed.");
    } catch {
      showToast("Couldn’t save your changes. Please try again.");
    }
    return;
  }
  if (button.matches(".profile-button")) {
    navigateToAction("Settings", "profile");
    return;
  }
  if (button.matches(".sign-out-button")) {
    handleMenuChoice("sign-out");
    return;
  }
  if (button.matches(".icon-button")) {
    showToast("You’re all caught up.");
    return;
  }
  if (button.matches(".empty-action")) {
    showToast("This section is ready for your financial data.");
    return;
  }
});

// Shared dropdown: every <select> becomes a button that opens its choices right underneath (no pop-up).
// The real <select> stays in the page, hidden, so forms and existing code keep working.
const ddChevron = '<svg class="dd-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3"/></svg>';
const ddCheck = '<svg class="dd-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 12.5 4.2 4.2 8.8-9.4"/></svg>';

function ddOptionIcon(select, value) {
  try {
    const kind = select.dataset.ddIcons;
    if (kind === "inventory") return inventoryCategoryIcon({ type: select.form?.querySelector("#inventory-entry-type")?.value || "asset", category: value });
    if (kind === "income") return (incomeCategoryByLabel[value] || incomeCategories[0]).icon;
    if (kind === "budget") return budgetCategoryIcons[value] || "";
    if (kind === "quest") return questCategoryIcon(value);
  } catch { /* A missing icon just means the row shows text only. */ }
  return "";
}

function enhanceSelect(select) {
  if (!(select instanceof HTMLSelectElement) || select.dataset.ddReady || select.multiple || select.size > 1 || select.closest("[data-native-select]")) return;
  select.dataset.ddReady = "1";
  const wrap = document.createElement("span");
  wrap.className = "dd";
  select.before(wrap);
  wrap.append(select);
  select.classList.add("dd-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dd-button";
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");
  const ariaLabel = select.getAttribute("aria-label");
  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
  button.innerHTML = `<span class="dd-icon" aria-hidden="true" hidden></span><span class="dd-label"></span>${ddChevron}`;
  const list = document.createElement("div");
  list.className = "dd-list";
  list.setAttribute("role", "listbox");
  list.hidden = true;
  wrap.append(button, list);

  const sync = () => {
    const chosen = select.selectedOptions[0];
    const text = chosen ? chosen.textContent.trim() : "";
    button.querySelector(".dd-label").textContent = text || "Choose";
    button.classList.toggle("is-placeholder", !text || chosen?.value === "");
    const icon = chosen ? ddOptionIcon(select, chosen.value) : "";
    const iconBox = button.querySelector(".dd-icon");
    iconBox.innerHTML = icon;
    iconBox.hidden = !icon;
    button.disabled = select.disabled;
    wrap.classList.toggle("is-disabled", select.disabled);
  };
  const close = () => {
    list.hidden = true;
    wrap.classList.remove("is-open");
    button.setAttribute("aria-expanded", "false");
  };
  const buildList = () => {
    list.replaceChildren();
    const addOption = (option, parent) => {
      if (option.hidden) return;
      const item = document.createElement("button");
      item.type = "button";
      item.className = "dd-option";
      item.setAttribute("role", "option");
      item.dataset.value = option.value;
      item.disabled = option.disabled;
      const selected = option.value === select.value;
      item.setAttribute("aria-selected", String(selected));
      const icon = ddOptionIcon(select, option.value);
      item.innerHTML = `${icon ? `<span class="dd-icon" aria-hidden="true">${icon}</span>` : ""}<span class="dd-text">${escapeHTML(option.textContent.trim())}</span>${ddCheck}`;
      parent.append(item);
    };
    [...select.children].forEach(child => {
      if (child instanceof HTMLOptGroupElement) {
        const title = document.createElement("div");
        title.className = "dd-group";
        title.textContent = child.label;
        list.append(title);
        [...child.children].forEach(option => addOption(option, list));
      } else if (child instanceof HTMLOptionElement) {
        addOption(child, list);
      }
    });
  };
  const open = () => {
    document.querySelectorAll(".dd.is-open").forEach(other => { if (other !== wrap) other.dispatchEvent(new Event("dd-close")); });
    buildList();
    list.hidden = false;
    wrap.classList.add("is-open");
    button.setAttribute("aria-expanded", "true");
    const selected = list.querySelector('[aria-selected="true"]');
    window.requestAnimationFrame(() => {
      if (selected) list.scrollTop = Math.max(0, selected.offsetTop - list.clientHeight / 2 + selected.clientHeight / 2);
      wrap.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  };
  wrap.addEventListener("dd-close", close);
  button.addEventListener("click", event => {
    event.preventDefault();
    if (select.disabled) return;
    if (list.hidden) open(); else close();
  });
  list.addEventListener("click", event => {
    event.preventDefault();
    const item = event.target instanceof Element ? event.target.closest(".dd-option") : null;
    if (!item || item.disabled) return;
    const changed = select.value !== item.dataset.value;
    select.value = item.dataset.value;
    close();
    if (changed) {
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    button.focus({ preventScroll: true });
  });
  // Code that sets the value directly (select.value = ...) still updates the button.
  const valueDescriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  Object.defineProperty(select, "value", { configurable: true, get() { return valueDescriptor.get.call(this); }, set(next) { valueDescriptor.set.call(this, next); sync(); } });
  const indexDescriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex");
  Object.defineProperty(select, "selectedIndex", { configurable: true, get() { return indexDescriptor.get.call(this); }, set(next) { indexDescriptor.set.call(this, next); sync(); } });
  new MutationObserver(() => { sync(); if (!list.hidden) buildList(); }).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
  select.addEventListener("change", sync);
  select.form?.addEventListener("reset", () => window.setTimeout(sync));
  sync();
}

function enhanceSelects(root = document) {
  if (root instanceof HTMLSelectElement) { enhanceSelect(root); return; }
  root.querySelectorAll?.("select").forEach(enhanceSelect);
}

enhanceSelects(document);
new MutationObserver(records => {
  records.forEach(record => record.addedNodes.forEach(node => { if (node instanceof Element) enhanceSelects(node); }));
}).observe(document.body, { childList: true, subtree: true });

document.addEventListener("click", event => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  // Tapping the words next to a dropdown opens it, like tapping the button.
  const label = target.closest("label");
  const hostedDropdown = label?.querySelector(".dd");
  if (label && hostedDropdown && !target.closest(".dd, button, input, textarea, a")) {
    event.preventDefault();
    hostedDropdown.querySelector(".dd-button")?.click();
    return;
  }
  document.querySelectorAll(".dd.is-open").forEach(open => { if (!open.contains(target)) open.dispatchEvent(new Event("dd-close")); });
}, true);

document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const openDropdown = document.querySelector(".dd.is-open");
  if (!openDropdown) return;
  openDropdown.dispatchEvent(new Event("dd-close"));
  event.stopPropagation();
}, true);


function syncPaydayControls(input) {
  const wrap = input.closest(".settings-payday");
  if (!wrap) return;
  const day = Number(input.value);
  wrap.querySelectorAll("[data-payday-pick]").forEach(chip => chip.classList.toggle("is-selected", Number(chip.dataset.paydayPick) === day));
  const preview = wrap.querySelector("[data-payday-preview]");
  if (preview && Number.isInteger(day) && day >= 1 && day <= 31) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let next = paydayDate(today.getFullYear(), today.getMonth(), day);
    if (next < today) next = paydayDate(today.getFullYear(), today.getMonth() + 1, day);
    preview.textContent = `Next payday: ${next.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}`;
  }
}

document.addEventListener("click", event => {
  const control = event.target instanceof Element ? event.target.closest("[data-payday-pick], [data-payday-step]") : null;
  const input = control?.closest(".settings-payday")?.querySelector('input[name="paydayAnchorDay"]');
  if (!control || !input) return;
  const next = control.dataset.paydayPick ? Number(control.dataset.paydayPick) : Math.min(31, Math.max(1, (Number(input.value) || 1) + Number(control.dataset.paydayStep)));
  input.value = String(next);
  syncPaydayControls(input);
});

document.addEventListener("input", event => {
  if (event.target instanceof HTMLInputElement && event.target.name === "paydayAnchorDay") syncPaydayControls(event.target);
});

// Validate profile image uploads and show a local preview before saving the profile.
document.addEventListener("change", event => {
  const input = event.target;
  if (input instanceof HTMLInputElement && input.name === "clearPin") {
    const passwordField = input.form?.querySelector("[data-pin-removal-password-field]");
    if (passwordField) {
      passwordField.hidden = !input.checked;
      const passwordInput = passwordField.querySelector('input[name="pinRemovalPassword"]');
      if (passwordInput) {
        passwordInput.required = input.checked;
        if (!input.checked) passwordInput.value = "";
      }
    }
    return;
  }
  if (input instanceof HTMLSelectElement && input.name === "displayCurrency") {
    // A currency needs an exchange rate first; otherwise ask for it and keep the old choice.
    if (!getCurrencyState().rates[input.value]) {
      const wanted = input.value;
      input.value = getCurrencyState().active;
      openCurrencyRatesDialog(wanted);
    }
    return;
  }
  if (input instanceof HTMLSelectElement && input.name === "lockTimeoutMinutes") {
    const autoLockOptions = input.form?.querySelector("[data-autolock-options]");
    const isNever = Number(input.value) === 0;
    const keepsPin = autoLockOptions?.dataset.hasPin === "true";
    if (autoLockOptions) autoLockOptions.hidden = isNever && !keepsPin;
    if (isNever && autoLockOptions && !keepsPin) {
      const removePin = autoLockOptions.querySelector('input[name="clearPin"]');
      if (removePin) removePin.checked = false;
      autoLockOptions.querySelectorAll('input[name="newPin"], input[name="confirmPin"]').forEach(field => { field.value = ""; });
    }
    return;
  }
  if (!(input instanceof HTMLInputElement)) return;
  if (input.matches("[data-settings-import]")) {
    const backupFile = input.files?.[0];
    if (backupFile) restoreLocalData(backupFile);
    input.value = "";
    return;
  }
  if (input.name !== "photo") return;
  const file = input.files?.[0];
  if (!file) return;
  if (!isProfileImageFile(file)) {
    input.value = "";
    showToast("Pick a photo under 12 MB.");
    return;
  }
  const preview = document.querySelector(".profile-photo-preview");
  if (!preview) return;
  if (profilePreviewUrl) URL.revokeObjectURL(profilePreviewUrl);
  profilePreviewUrl = "";
  input.closest("form")?.removeAttribute("data-remove-image");
  compressProfileImage(file)
    .then(dataUrl => { preview.innerHTML = `<img src="${dataUrl}" alt="Selected profile photo preview">`; })
    .catch(() => { input.value = ""; showToast("That photo couldn’t be opened. Try a different one."); });
});

// Accept a dropped JSON backup only over the Settings restore target.
document.addEventListener("dragover", event => {
  if (event.target.closest?.("[data-settings-drop]")) event.preventDefault();
});
document.addEventListener("drop", event => {
  const dropTarget = event.target.closest?.("[data-settings-drop]");
  if (!dropTarget) return;
  event.preventDefault();
  const file = event.dataTransfer?.files?.[0];
  if (file) restoreLocalData(file);
});

// Close open action menus when the user presses Escape.
document.addEventListener("keydown", event => {
  if (event.key === "Escape") { closePopover(); closeNotificationCenter(); }
});

document.addEventListener("click", event => {
  const toggle = event.target.closest?.("[data-card-collapse-toggle]");
  if (toggle && content.contains(toggle)) {
    const card = toggle.closest("[data-card-collapsible]");
    if (card) toggleInformationCard(card, toggle.getAttribute("aria-expanded") !== "true");
    return;
  }
  const heading = event.target.closest?.("[data-card-collapse-heading], .panel-heading, .metric-heading");
  if (!heading || !content.contains(heading) || event.target.closest("button, a, input, select, textarea, [contenteditable='true']")) return;
  const card = heading.parentElement;
  if (card?.dataset.cardCollapsible === "true" && !(phoneQuery.matches && card.dataset.phoneCollapse === "no")) {
    const toggleButton = card.querySelector("[data-card-collapse-toggle]");
    toggleInformationCard(card, toggleButton?.getAttribute("aria-expanded") !== "true");
  }
});

// Initialize preferences and summaries before restoring any local session.
enhanceInformationCards(content);
phoneQuery.addEventListener("change", () => {
  enhanceInformationCards(content);
  content.querySelectorAll(".phone-collapsible").forEach(panel => setPhoneToggleState(panel, !phoneQuery.matches));
});
const informationCardObserver = new MutationObserver(() => enhanceInformationCards(content));
informationCardObserver.observe(content, { childList: true, subtree: true });
updateDateSwitcher();
updateNotificationBadge();
initializePrivacyMode();
markRequiredFields();
const requiredFieldObserver = new MutationObserver(records => {
  records.forEach(record => record.addedNodes.forEach(node => {
    if (node instanceof Element) markRequiredFields(node);
  }));
});
requiredFieldObserver.observe(document.body, { childList: true, subtree: true });
const copyrightYear = document.querySelector("#footer-copyright-year");
if (copyrightYear) copyrightYear.textContent = String(new Date().getFullYear());
const authQuery = new URLSearchParams(window.location.search);
const authCallbackParams = new URLSearchParams(window.location.hash.slice(1));
const confirmationReturn = authQuery.get("auth") === "confirm" || authCallbackParams.get("type") === "signup";
const passwordRecoveryReturn = authQuery.get("auth") === "recovery" || authCallbackParams.get("type") === "recovery";
const initialPage = confirmationReturn ? "dashboard" : passwordRecoveryReturn ? "login" : decodeURIComponent(window.location.hash.slice(1));
let activePinLockoutUntil = 0;
try {
  activePinLockoutUntil = Number(appStorage.getItem(pinLockoutStorageKey)) || 0;
  if (activePinLockoutUntil <= Date.now()) {
    activePinLockoutUntil = 0;
    appStorage.removeItem(pinLockoutStorageKey);
  }
} catch { activePinLockoutUntil = 0; }
const appRouteByHash = { dashboard: "Dashboard", inventory: "Inventory", "power-up": "Power-Up", quests: "Quests", stats: "Stats", achievements: "Achievements", contact: "Contact", profile: "Profile", settings: "Settings" };
updateDashboardInventorySummary();
updateDashboardPowerUpSummary();
updateDashboardQuests();
updateCurrencySwitcher();
applyStoredSettings();
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (getStoredSettings().themeMode === "system") applyStoredSettings();
});
// Remove the legacy persistent local session marker. The workspace only opens after
// a successful sign-in in this running app instance.
try { appStorage.removeItem(sessionStorageKey); } catch {}
if (passwordRecoveryReturn) {
  // Keep Supabase's access token / code in the URL until getSession() completes
  // its recovery exchange below. showPublicPage normally writes #login here.
  showPublicPage("login", { preserveAuthCallback: true });
} else if (activePinLockoutUntil) {
  showPublicPage("login");
  showPinLockoutScreen(activePinLockoutUntil);
} else if (["login", "signup", "terms", "privacy", "cookies"].includes(initialPage)) {
  showPublicPage(initialPage);
} else if (phoneNavQuery.matches) {
  showPhoneSplash();
} else {
  showPublicPage("landing");
}

window.addEventListener("netraos-auth-event", event => {
  if (event.detail?.event === "PASSWORD_RECOVERY" && event.detail?.session) {
    activePinLockoutUntil = 0;
    try { appStorage.removeItem(pinLockoutStorageKey); } catch { /* A verified recovery session still works if storage is unavailable. */ }
    clearPinFailureCount();
    window.history.replaceState(null, "", `${window.location.pathname}#login`);
    showPasswordResetForm();
  }
});
function closeTopOverlay() {
  const dialog = [...document.querySelectorAll("dialog[open]")].pop();
  if (dialog) {
    if (dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) dialog.close();
    return true;
  }
  if (appTourState) { endAppTour(true); return true; }
  if (helpChatOpen) { helpChatOpen = false; renderHelpChat(); return true; }
  if (document.querySelector(".action-popover")) { closePopover(); return true; }
  if (document.querySelector(".notification-center")) { closeNotificationCenter(); return true; }
  if (phoneAccountMenu && !phoneAccountMenu.hidden) {
    phoneAccountMenu.hidden = true;
    document.querySelector(".profile-button")?.setAttribute("aria-expanded", "false");
    return true;
  }
  if (appShell.classList.contains("more-menu-open")) { setMobileMoreMenu(false); return true; }
  if (appShell.classList.contains("drawer-open")) { setNavDrawer(false); return true; }
  if (document.querySelector("[data-power-fab-row]")?.hidden === false) { setPowerFab(false); return true; }
  return false;
}
// Back closes whatever is open on top first, then returns to the previous screen.
window.addEventListener("popstate", () => {
  const hash = decodeURIComponent(window.location.hash.slice(1)).toLowerCase();
  const isDetail = window.history.state?.netraosDetail === true;
  if (hash === routeHash && isDetail === settingsDetailEntry) return;
  const stay = () => window.history.pushState(settingsDetailEntry ? { netraosDetail: true } : null, "", `#${routeHash}`);
  if (appShell.hidden) {
    // A locked workspace stays locked.
    if (localAppSessionActive) { stay(); return; }
    if (hash === "welcome") showPhoneWelcome();
    else if (hash === "intro") showPhoneIntro();
    else if (hash === "home") showPublicPage("landing");
    else if (["login", "signup", "terms", "privacy", "cookies"].includes(hash)) showPublicPage(hash);
    return;
  }
  if (closeTopOverlay()) { stay(); return; }
  const page = appRouteByHash[hash];
  if (!page) { window.history.replaceState(null, "", `#${routeHash}`); return; }
  if (page === crumb.textContent) {
    if (settingsDetailEntry && !isDetail) {
      if (settingsReturnToMenu?.()) settingsDetailEntry = false;
      else stay();
    } else window.history.replaceState(null, "", `#${routeHash}`);
    return;
  }
  if (isDetail) window.history.replaceState(null, "", `#${hash}`);
  const previousRoute = routeHash, previousDetail = settingsDetailEntry;
  showPage(page);
  // Unsaved settings can hold the page open; put its address back.
  if (crumb.textContent !== page) { routeHash = previousRoute; settingsDetailEntry = previousDetail; stay(); }
});
// Clicking a notification while NetraOS is already open goes to its page.
navigator.serviceWorker?.addEventListener("message", event => {
  const page = event.data?.type === "netraos-open-page" ? appRouteByHash[event.data.page] : "";
  if (!page || !localAppSessionActive) return;
  closeNotificationCenter();
  showPage(page);
});
window.addEventListener("netraos:push-state", event => {
  if (event.detail?.state === "deactivation_unconfirmed" && event.detail?.confirmed === false) {
    showToast("Push deactivation is unconfirmed. The account-scoped retry will run when you sign in again.");
  }
});
if (window.NETRAOS_LAST_AUTH_EVENT === "PASSWORD_RECOVERY") {
  activePinLockoutUntil = 0;
  try { appStorage.removeItem(pinLockoutStorageKey); } catch { /* A verified recovery session still works if storage is unavailable. */ }
  clearPinFailureCount();
  window.history.replaceState(null, "", `${window.location.pathname}#login`);
  showPasswordResetForm();
}
// ---- Online only: nothing can be changed while it cannot be saved ----
function showConnectionDialog() {
  const offline = !navigator.onLine;
  let dialog = document.querySelector("#connection-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "connection-dialog";
    dialog.className = "connection-dialog";
    dialog.setAttribute("aria-labelledby", "connection-title");
    dialog.innerHTML = `<span class="section-kicker">CONNECTION NEEDED</span><h2 id="connection-title"></h2><p data-connection-copy></p><button class="public-primary" type="button" data-connection-retry>Try again</button>`;
    dialog.addEventListener("cancel", event => event.preventDefault());
    dialog.querySelector("[data-connection-retry]").addEventListener("click", retryConnection);
    document.body.append(dialog);
  }
  const unsaved = window.NetraSupabase?.hasUnsavedChanges?.();
  dialog.querySelector("h2").textContent = offline ? "You’re offline." : "We can’t reach NetraOS.";
  dialog.querySelector("[data-connection-copy]").textContent = unsaved
    ? "Your last change isn’t saved yet. Keep this page open and we’ll save it as soon as you’re connected."
    : "NetraOS works online so your records are always up to date. We’ll continue as soon as you’re connected.";
  // Reopening puts it above any form that is already open, without closing it.
  if (!dialog.open) dialog.showModal();
}
function hideConnectionDialog() {
  document.querySelector("#connection-dialog")?.close();
}
async function retryConnection() {
  if (!navigator.onLine) return;
  if (!localAppSessionActive) { window.location.reload(); return; }
  if (window.NetraSupabase.hasUnsavedChanges()) {
    try { await window.NetraSupabase.syncNow(); } catch { return; }
  }
  hideConnectionDialog();
}
let saveStatusTimer = 0;
function showSaveStatus(text, hideAfter = 0) {
  let status = document.querySelector("#save-status");
  if (!status) {
    status = document.createElement("div");
    status.id = "save-status";
    status.setAttribute("role", "status");
    document.body.append(status);
  }
  window.clearTimeout(saveStatusTimer);
  status.textContent = text;
  status.hidden = !text;
  if (hideAfter) saveStatusTimer = window.setTimeout(() => { status.hidden = true; }, hideAfter);
}
window.addEventListener("netraos-save-state", event => {
  if (!localAppSessionActive) return;
  const state = event.detail.state;
  if (state === "unreachable") { showSaveStatus("Not saved"); showConnectionDialog(); return; }
  if (state === "failed") { showSaveStatus("Not saved. Trying again…"); return; }
  if (state === "saving") { showSaveStatus("Saving…"); return; }
  showSaveStatus("Saved", 1500);
  if (navigator.onLine) hideConnectionDialog();
});
window.addEventListener("offline", () => { if (localAppSessionActive) showConnectionDialog(); });
window.addEventListener("online", () => { if (document.querySelector("#connection-dialog")?.open) void retryConnection(); });
window.addEventListener("beforeunload", event => {
  if (window.NetraSupabase?.hasUnsavedChanges?.()) { event.preventDefault(); event.returnValue = ""; }
});
async function finishSignOut() {
  const cloud = window.NetraSupabase;
  if (cloud?.enabled && cloud.hasUnsavedChanges()) {
    try { await cloud.syncNow(); } catch { /* The choice below covers a failed save. */ }
    if (cloud.hasUnsavedChanges() && !window.confirm("Your last change couldn’t be saved online. If you sign out now it will be lost. Sign out anyway?")) return;
  }
  localAppSessionActive = false;
  clearSessionInactivityTracking();
  window.clearTimeout(autoLockNudgeTimer);
  hideConnectionDialog();
  showPublicPage("landing");
  if (cloud?.enabled) await cloud.signOut().catch(error => console.warn("Supabase sign-out failed:", error.message));
}
window.addEventListener("netraos-session-ended", () => {
  showSaveStatus("");
  closeNotificationCenter();
  content.innerHTML = dashboardMarkup; // Remove the last page's figures too.
  updateNotificationBadge();
  if (!localAppSessionActive) return;
  localAppSessionActive = false;
  clearSessionInactivityTracking();
  hideConnectionDialog();
  document.querySelector("#security-lock-screen")?.remove();
  appShell.hidden = true;
  showPublicPage("login");
  showToast("You’ve been signed out. Please sign in again.");
});
window.addEventListener("netraos-cloud-refresh", () => {
  if (appShell.hidden || !crumb.textContent) return;
  if (content.querySelector(".settings-form, .account-form")) return;
  applyStoredSettings();
  updateCurrencySwitcher();
  setProfileName(getStoredProfile()?.username || getStoredProfile()?.name || "Jordan Davis");
  applyProfileAvatar();
  showPage(crumb.textContent);
});
window.addEventListener("netraos-sync-error", () => {
  if (!appShell.hidden) showToast("Some changes couldn’t be updated. Please check your connection and try again.");
});

// Supabase Auth, not the old browser-only flag, authorizes a cloud account.
if ((!activePinLockoutUntil || passwordRecoveryReturn) && window.NetraSupabase?.enabled && !["terms", "privacy", "cookies"].includes(initialPage)) {
  withAuthTimeout(window.NetraSupabase.getSession(), 20000).then(async ({ data, error }) => {
    if (error) throw error;
    if (passwordRecoveryReturn) {
      if (data.session) {
        activePinLockoutUntil = 0;
        try { appStorage.removeItem(pinLockoutStorageKey); } catch { /* A verified recovery session still works if storage is unavailable. */ }
        clearPinFailureCount();
        window.history.replaceState(null, "", `${window.location.pathname}#login`);
        showPasswordResetForm();
      }
      else {
        // Only discard the recovery URL once session restoration has completed.
        // Supabase needs its callback parameters to exchange the recovery token.
        window.history.replaceState(null, "", `${window.location.pathname}#login`);
        showPublicPage("login");
        showToast("This password reset link may have expired. Request a fresh link and open it on this device.");
      }
      return;
    }
    let googleOAuthIntent = "";
    try { googleOAuthIntent = sessionStorage.getItem(googleOAuthConsentStorageKey) || ""; } catch { /* Continue without the optional redirect marker. */ }
    if (!data.session) {
      if (googleOAuthIntent) {
        sessionStorage.removeItem(googleOAuthConsentStorageKey);
        const returnPage = googleOAuthIntent === "signup" ? "signup" : "login";
        window.history.replaceState(null, "", `${window.location.pathname}#${returnPage}`);
        showPublicPage(returnPage);
        showToast("Social sign-in didn’t complete. Try again or use email and password.");
      }
      if (confirmationReturn) {
        window.history.replaceState(null, "", `${window.location.pathname}#login`);
        showPublicPage("login");
        showToast("Your email is confirmed. Please sign in to open your dashboard.");
      }
      return;
    }
    if (googleOAuthIntent) sessionStorage.removeItem(googleOAuthConsentStorageKey);
    if (googleOAuthIntent === "signup") {
      if (!data.session.user?.user_metadata?.terms_version) {
        const termsResult = await window.NetraSupabase.acceptTerms({
          terms_version: termsVersion,
          terms_accepted_at: new Date().toISOString()
        });
        if (termsResult.error) throw termsResult.error;
      }
    }
    if (googleOAuthIntent === "login" && !data.session.user?.user_metadata?.terms_version) {
      await window.NetraSupabase.signOut({ scope: "local" });
      window.history.replaceState(null, "", `${window.location.pathname}#signup`);
      showPublicPage("signup");
      showToast("To create a new account, choose Create an account and accept the terms first.");
      return;
    }
    if (confirmationReturn) {
      // The email confirmation callback may itself establish a session. Clear only
      // that callback session and require an explicit first sign-in.
      const { error: signOutError } = await window.NetraSupabase.signOut({ scope: "local" });
      if (signOutError) console.warn("Unable to clear the email-confirmation session:", signOutError.message);
      window.history.replaceState(null, "", `${window.location.pathname}#login`);
      showPublicPage("login");
      showToast("Your email is confirmed. Please sign in to open your dashboard.");
      return;
    }

    // A valid Supabase session in this tab means this is a reload of an
    // authenticated app. Restore the workspace; never trust the old local flag.
    if (localAppSessionActive) return;
    const profile = await window.NetraSupabase.bootstrap();
    if (!profile) throw new Error("Your session is active, but NetraOS could not load your account.");
    if (googleOAuthIntent === "signup") showPreferredNamePrompt(profile);
    else if (profile.username) enterApp(profile, { restoredSession: true, page: appRouteByHash[initialPage.toLowerCase()] || "Dashboard" });
    else showPreferredNamePrompt(profile);
  }).catch(error => {
    console.error("Unable to restore the Supabase session:", error);
    // enterApp() reveals the workspace before its nonessential startup tasks run.
    // If one of those tasks fails, keep the already restored, authenticated
    // workspace visible instead of flashing back to the login screen.
    if (!appShell.hidden) {
      showToast("Your account is open, but some startup tasks could not finish.");
      return;
    }
    showPublicPage("login");
    if (!navigator.onLine) { showConnectionDialog(); return; }
    showToast(friendlyAuthMessage(error, "We couldn’t connect to your account right now. Please check your connection; we’ll try again when you’re back online."));
  });
}

// Bump this when consent categories, choices, or notice meaning change.
const cookieConsentStorageKey = "netraos-cookie-consent-v1";
const cookieConsentVersion = 2;
window.NETRAOS_COOKIE_CONSENT_VERSION = cookieConsentVersion;
function hasCurrentCookieConsent() {
  try {
    const consent = JSON.parse(appStorage.getItem(cookieConsentStorageKey) || "null");
    // Reopen the banner only after the consent notice or cookie behavior is deliberately versioned.
    return Boolean(consent && consent.necessary === true && typeof consent.analytics === "boolean" && consent.version === cookieConsentVersion);
  } catch { /* Treat unavailable or unreadable storage as no saved choice. */ }
  return false;
}
function saveCookiePreferences(analytics) {
  const savedAt = new Date().toISOString();
  appStorage.setItem(cookieConsentStorageKey, JSON.stringify({ necessary: true, analytics: Boolean(analytics), version: cookieConsentVersion, savedAt }));
  let settings = {};
  try { settings = JSON.parse(appStorage.getItem(settingsStorageKey) || "{}"); } catch { /* Replace unreadable preferences with a minimal valid settings object. */ }
  settings.performanceTelemetryConsent = Boolean(analytics);
  settings.cookieConsentVersion = cookieConsentVersion;
  appStorage.setItem(settingsStorageKey, JSON.stringify(settings));
}

function openCookiePreferences() {
  document.querySelector("[data-cookie-banner]")?.remove();
  document.querySelector("[data-cookie-dialog]")?.remove();
  let analytics = false;
  try {
    const consent = JSON.parse(appStorage.getItem(cookieConsentStorageKey) || "null");
    analytics = consent?.analytics === true;
  } catch { /* Keep optional telemetry off when saved consent is unavailable. */ }
  const dialog = document.createElement("dialog");
  dialog.className = "cookie-dialog";
  dialog.dataset.cookieDialog = "";
  dialog.setAttribute("aria-labelledby", "cookie-dialog-title");
  dialog.innerHTML = `<form method="dialog"><div class="section-kicker">YOUR CHOICES</div><h2 id="cookie-dialog-title">Choose what feels right</h2><p>NetraOS remembers your settings and keeps you signed in on this device. We don’t use advertising cookies, and we don’t currently collect information about how you use the app. You can choose whether we may do that if this changes later.</p><label class="cookie-choice"><span><strong>Keep the app working</strong><small>Always on · Remembers your settings and sign-in on this device.</small></span><input type="checkbox" checked disabled aria-label="App settings and sign-in storage are always on"></label><label class="cookie-choice"><span><strong>Help us improve NetraOS</strong><small>Optional · We don’t collect this information now. If that changes, we’ll only do it if you say yes.</small></span><input name="analytics" type="checkbox" ${analytics ? "checked" : ""}></label><div class="cookie-choice cookie-choice-disabled"><span><strong>Advertising and tracking</strong><small>We don’t use these.</small></span><span aria-label="Not used">Not used</span></div><p class="cookie-policy-note">For more details, see our <a href="#cookies" data-public-action="cookies" target="_blank" rel="noopener">Cookie Policy</a>. You can also clear saved site data in your browser settings.</p><div class="cookie-actions"><button type="button" class="cookie-button secondary" data-cookie-cancel>Close</button><button type="button" class="cookie-button secondary" data-cookie-reject>No thanks</button><button type="submit" class="cookie-button">Save my choice</button></div></form>`;
  document.body.append(dialog);
  dialog.querySelector("[data-cookie-cancel]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.querySelector("[data-cookie-reject]").addEventListener("click", () => {
    try {
      saveCookiePreferences(false);
      dialog.close();
      showToast("Your choice has been saved.");
    } catch {
      showToast("Couldn’t save your choice. Please try again.");
    }
  });
  dialog.addEventListener("submit", event => {
    event.preventDefault();
    try {
      saveCookiePreferences(dialog.elements.analytics.checked);
      dialog.close();
      showToast("Your choice has been saved.");
    } catch {
      showToast("Couldn’t save your preferences. Please try again.");
    }
  });
  dialog.showModal();
}

function showCookieBanner() {
  if ((!publicShell || publicShell.hidden) && (!appShell || appShell.hidden)) return;
  if (publicShell && !publicShell.hidden && ["terms", "privacy", "cookies"].includes(window.location.hash.slice(1))) return;
  if (appShell && !appShell.hidden && !hasCurrentCookieConsent() && (appTourPending || appTourState)) {
    cookieBannerPendingAfterTour = true;
    document.querySelector("[data-cookie-banner]")?.remove();
    return;
  }
  if (document.querySelector("[data-cookie-banner]")) return;
  if (hasCurrentCookieConsent()) return;
  const banner = document.createElement("aside");
  banner.className = "cookie-banner";
  banner.dataset.cookieBanner = "";
  banner.setAttribute("aria-label", "Cookie preferences notice");
  banner.innerHTML = `<div class="cookie-banner-copy"><strong>A quick note about cookies</strong><p>We keep you signed in and remember your settings. No advertising cookies. You choose whether we may study how the app is used in future. </p><a href="#cookies" data-public-action="cookies">Learn more</a></div><div class="cookie-actions"><button type="button" class="cookie-button secondary" data-cookie-manage>Choose settings</button><button type="button" class="cookie-button secondary" data-cookie-reject>No thanks</button><button type="button" class="cookie-button" data-cookie-accept>That’s okay</button></div>`;
  document.body.append(banner);
  banner.querySelector("[data-cookie-accept]").addEventListener("click", () => {
    try {
      saveCookiePreferences(true);
      banner.remove();
      showToast("Your choice has been saved.");
    } catch {
      showToast("Couldn’t save your choice. Please try again.");
    }
  });
  banner.querySelector("[data-cookie-reject]").addEventListener("click", () => {
    try {
      saveCookiePreferences(false);
      banner.remove();
      showToast("Your choice has been saved.");
    } catch {
      showToast("Couldn’t save your choice. Please try again.");
    }
  });
}

document.addEventListener("click", event => {
  if (event.target.closest("[data-cookie-manage]")) openCookiePreferences();
});
showCookieBanner();

// Fixed help answers keep this chat private, predictable, and independent of AI services.
const scriptedHelpTopics = [
  { id: "greeting", question: "What can you help me with?", keywords: [], answer: "Hello! Welcome to NetraOS. I can explain your Quick Overview cards, recent activity dates, accent colors, Privacy Shield, budgeting, goals, assets, and reports. What would you like to know?", followUps: ["quick-overview", "recent-activity", "privacy-shield", "accent", "budget", "reports"] },
  { id: "quick-overview", question: "What do the Quick Overview cards show?", keywords: ["quick overview", "overview cards", "income card", "expenses card", "savings card", "dashboard cards"], answer: "Quick Overview shows this month’s income outlook, recorded expenses, and the cash left after expenses (shown as Savings). Each card includes a comparison with the previous month. The See All button opens Stats for more detail.", page: "Dashboard", pageLabel: "Go to Dashboard", followUps: ["recent-activity", "budget", "reports"] },
  { id: "recent-activity", question: "Why does Recent Activity show a time?", keywords: ["recent activity", "date and time", "activity time", "timestamp", "48 hours"], answer: "Recent Activity lists expected and received income along with recorded expenses. Entries with a saved recording time show their date and time for the first 48 hours; older entries show only the month and day. Older records created before recording times were saved may not have an original time to display.", page: "Dashboard", pageLabel: "Go to Dashboard", followUps: ["quick-overview", "privacy-shield"] },
  { id: "privacy-shield", question: "Where is Privacy Shield?", keywords: ["privacy shield", "hide net worth", "mask amount", "hide amounts", "net worth privacy"], answer: "Use the eye control on the Net Worth card to hide or reveal its amount. You can also use the configured keyboard shortcut; its setting is in Settings. The shield is attached to the Net Worth card.", page: "Dashboard", pageLabel: "Go to Dashboard", followUps: ["privacy", "accent"] },
  { id: "accent", question: "How do I change the accent color?", keywords: ["accent color", "accent colour", "change accent", "accent theme", "accent"], answer: "Open Settings and change Accent color under preferences. The selected accent updates the dashboard cards, icons, navbar, and other highlighted controls. Available choices include Growth, Trust, Royal, Terracotta, Blush, and Silverstone.", page: "Settings:accent", pageLabel: "Go to Settings", followUps: ["privacy-shield", "quick-overview"] },
  { id: "mobile-navigation", question: "How does phone navigation work?", keywords: ["mobile navbar", "mobile navigation", "phone navigation", "bottom navigation", "phone menu"], answer: "On a phone, use the bottom navigation for Home, Inventory, Power-Up, and Quests. Open More for Stats, Achievements, Contact, and Settings. The top bar stays pinned while you scroll.", page: "Dashboard", pageLabel: "Go to Dashboard", followUps: ["quick-overview", "accent"] },
  { id: "start", question: "How do I get started?", keywords: ["start", "getting started", "begin", "setup", "set up"], answer: "Welcome! To get a useful overview, add your income, recurring budget, assets, and debts. You can update these details whenever things change.", page: "Inventory", pageLabel: "Go to Inventory", followUps: ["budget", "emergency", "reports"] },
  { id: "budget", question: "How does the budget suggestion work?", keywords: ["budget", "split", "55", "allocation", "income rule"], answer: "The suggested monthly plan sets aside up to 55% for essentials, 10% for debt repayment or investing, 15% for short-term goals, 15% for long-term goals, and 5% for everyday spending. It uses your take-home pay. If essentials are over the suggested limit, you’ll see ideas for bringing the plan back into balance.", page: "Power-Up", pageLabel: "Go to Power-Up", followUps: ["emergency", "rent", "goals"] },
  { id: "emergency", question: "How much should my emergency fund be?", keywords: ["emergency", "rainy day", "six months", "6 months", "fund target"], answer: "A helpful target is six months of your recurring monthly expenses. While you’re building the fund, most of the short-term savings share goes toward it. Your budget and progress can help you see how close you are.", page: "Power-Up", pageLabel: "Review my budget", followUps: ["budget", "savings", "goals"] },
  { id: "rent", question: "What is the rent limit?", keywords: ["rent", "annual rent", "two months", "2 months"], answer: "As a planning guideline, aim to keep a year’s rent at or below two months of your total monthly net salary. This can help keep housing costs within a manageable range.", page: "Power-Up", pageLabel: "Go to Power-Up", followUps: ["budget", "emergency"] },
  { id: "goals", question: "How are goals prioritized?", keywords: ["goal", "goals", "priority", "short term", "long term", "quest"], answer: "Short-term goals are for plans you expect to reach within three years. Long-term goals are for five years or more. If several goals share a budget, their portions are divided in proportion to their priority.", page: "Quests", pageLabel: "Go to Quests", followUps: ["emergency", "budget"] },
  { id: "assets", question: "How are my assets projected to grow?", keywords: ["asset", "assets", "growth", "return", "yield", "interest", "tax", "withholding", "sacco", "bond"], answer: "Your growth estimate is based on the rates and details entered for each asset, and is calculated daily. When you withdraw, withholding tax applies to the earnings portion: 10% for SACCO returns, 15% for Treasury Bonds and Treasury Bills, and 0% for Infrastructure Bonds.", page: "Inventory", pageLabel: "Go to Inventory", followUps: ["reports", "privacy"] },
  { id: "payday", question: "Where can I change my payday?", keywords: ["payday", "pay day", "salary date", "pay date", "cycle", "salary"], answer: "You can update your payday and cycle anchor in Settings. Choose the date your income usually arrives so your monthly plan follows your pay cycle.", page: "Settings:payday", pageLabel: "Go to Settings", followUps: ["start", "privacy"] },
  { id: "reports", question: "Where are downloads and my summary?", keywords: ["download", "downloads", "summary", "pdf", "report", "export"], answer: "In Settings, open Downloads to choose a report or data export. Your summary report can also include suggestions based on the financial information you’ve entered.", page: "Settings:backups", pageLabel: "Go to Downloads in Settings", followUps: ["budget", "privacy"] },
  { id: "privacy", question: "How does my data stay private?", keywords: ["privacy", "data", "security", "account", "sync", "backup", "delete"], answer: "Your information is used to show your financial overview and related suggestions. Keep your sign-in details private. You can review the account, backup, and export options available to you in Settings.", page: "Settings:security", pageLabel: "Go to Settings", followUps: ["reports", "payday"] }
];
let helpChatOpen = false;
const helpChatHistory = [{ role: "assistant", text: "Hello! Welcome to NetraOS. I can explain your Quick Overview, Recent Activity dates, accent colors, Privacy Shield, budgeting, savings goals, assets, settings, and reports. What would you like to know?", followUps: ["quick-overview", "recent-activity", "privacy-shield", "accent", "mobile-navigation", "budget"] }];

function renderHelpChat() {
  const root = document.querySelector("[data-help-chat]");
  if (!root) return;
  const launcher = root.querySelector("[data-help-chat-toggle]");
  const panel = root.querySelector("#help-chat-panel");
  launcher.setAttribute("aria-expanded", String(helpChatOpen));
  panel.hidden = !helpChatOpen;
  const messages = root.querySelector("[data-help-chat-messages]");
  messages.innerHTML = helpChatHistory.map(message => `<div class="help-chat-message is-${message.role}"><span>${message.role === "assistant" ? "NETRAOS ASSISTANT" : "YOU"}</span><p>${escapeHTML(message.text)}</p>${message.page ? `<button type="button" class="help-chat-page-link" data-help-chat-page="${escapeHTML(message.page)}">${escapeHTML(message.pageLabel)}</button>` : ""}</div>`).join("");
  const suggestionKeys = helpChatHistory.at(-1)?.followUps || ["start", "budget", "emergency", "assets", "payday", "reports"];
  root.querySelector("[data-help-chat-suggestions]").innerHTML = suggestionKeys.map(id => {
    const topic = scriptedHelpTopics.find(item => item.id === id);
    return topic ? `<button type="button" data-help-chat-question="${topic.id}">${escapeHTML(topic.question)}</button>` : "";
  }).join("");
  messages.scrollTop = messages.scrollHeight;
}

function answerHelpQuestion(question, topicId) {
  const normalizedQuestion = question.toLowerCase().trim();
  const isGreeting = /^(hi|hello|hey|good morning|good afternoon|good evening|howdy)[!.\s]*$/.test(normalizedQuestion);
  const isThanks = /^(thanks|thank you|many thanks|appreciate it)[!.\s]*$/.test(normalizedQuestion);
  const topic = scriptedHelpTopics.find(item => item.id === topicId)
    || (isGreeting ? scriptedHelpTopics.find(item => item.id === "greeting") : null)
    || (isThanks ? { answer: "You’re welcome! Is there anything else I can help you with?", followUps: ["budget", "emergency", "goals", "assets", "payday", "reports"] } : null)
    || scriptedHelpTopics.find(item => item.keywords.some(keyword => normalizedQuestion.includes(keyword)));
  helpChatHistory.push({ role: "user", text: question });
  if (topic) {
    helpChatHistory.push({ role: "assistant", text: topic.answer, page: topic.page, pageLabel: topic.pageLabel, followUps: topic.followUps });
  } else {
    helpChatHistory.push({ role: "assistant", text: "I’m sorry, I couldn’t find an answer to that. I can help with Quick Overview, Recent Activity, phone navigation, accent colors, Privacy Shield, budgeting, goals, assets, payday, or downloads. Could you try asking in a different way?", followUps: ["quick-overview", "recent-activity", "mobile-navigation", "privacy-shield", "accent", "budget"] });
  }
  if (helpChatHistory.length > 18) helpChatHistory.splice(1, 2);
  renderHelpChat();
}

document.addEventListener("click", event => {
  const toggle = event.target.closest("[data-help-chat-toggle]");
  if (toggle) {
    helpChatOpen = !helpChatOpen;
    renderHelpChat();
    if (helpChatOpen) document.querySelector("#help-chat-input")?.focus();
    return;
  }
  if (event.target.closest("[data-help-chat-close]")) {
    helpChatOpen = false;
    renderHelpChat();
    document.querySelector("[data-help-chat-toggle]")?.focus();
    return;
  }
  const questionButton = event.target.closest("[data-help-chat-question]");
  if (questionButton) {
    const topic = scriptedHelpTopics.find(item => item.id === questionButton.dataset.helpChatQuestion);
    if (topic) answerHelpQuestion(topic.question, topic.id);
    return;
  }
  const pageButton = event.target.closest("[data-help-chat-page]");
  if (pageButton) {
    navigateToAction(...pageButton.dataset.helpChatPage.split(":"));
    helpChatOpen = false;
    renderHelpChat();
  }
});

document.addEventListener("submit", event => {
  const form = event.target.closest("[data-help-chat-form]");
  if (!form) return;
  event.preventDefault();
  const input = form.elements.question;
  const question = input.value.trim();
  if (!question) return;
  input.value = "";
  answerHelpQuestion(question);
  input.focus();
});
renderHelpChat();

// ---------------------------------------------------------------------------
// Guided app tour: a light spotlight over the live app (replaces the old blocking cards).
// ---------------------------------------------------------------------------
var appTourStorageKey = "netraos-app-tour-seen-v1";
var appTourSteps = [
  { page: "Dashboard", targets: [".networth-card"], title: "Your net worth", text: "Everything you own minus everything you owe. It updates as you add accounts and debts." },
  { page: "Dashboard", targets: [".dashboard-shortcuts"], title: "Quick adds", text: "Four shortcuts to add an asset, a debt, income or an expense in a couple of taps." },
  { page: "Dashboard", targets: ["[data-networth-privacy]"], title: "Hide your amounts", text: "Tap this to hide every amount when someone else can see your screen." },
  { page: "Inventory", targets: [".inventory-page .isc-row", ".desktop-sidebar-nav [data-page='Inventory']", ".mobile-tab[data-page='Inventory']"], title: "Accounts and debts", text: "Assets are what you own: bank, M-Pesa, cash, savings. Liabilities are what you owe, like loans." },
  { page: "Inventory", targets: [".inventory-page .isc-add"], title: "Add one here", text: "Tap the + to add an asset or a liability. Tap an item in the list below to open it." },
  { page: "Power-Up", targets: [".power-page .isc-row", ".desktop-sidebar-nav [data-page='Power-Up']", ".mobile-tab[data-page='Power-Up']"], title: "Your monthly plan", text: "Income on the left, budget on the right. Together they show what you can save each month." },
  { page: "Power-Up", targets: [".power-fab-row:not([hidden])", ".power-page .isc-add"], title: "The + button", text: "Tap + and it turns into ×. Four buttons appear: banknote for income, wallet for a budget, receipt for spending, arrows to move money. Pick one, or tap × to close.", onEnter() { setPowerFab(true); } },
  { page: "Power-Up", targets: [".power-page .cashflow-forecast"], title: "Income calendar", text: "Your payday is marked every month. Add money you are expecting, like a dividend, and we will warn you before the month starts." },
  { page: "Quests", targets: [".quests-page .quest-heading-add", ".desktop-sidebar-nav [data-page='Quests']", ".mobile-tab[data-page='Quests']"], title: "Savings goals", text: "Tap Add quest to set a target, like an emergency fund. Tap a goal to open it, then use Update to top it up." },
  { page: "Stats", targets: [".stats-page .stats-mobile-tabs", ".stats-page"], title: "Stats", text: "See where your money goes. Switch between cash flow, savings and net worth, and open More insights for details." },
  { page: "Achievements", targets: ["#page-content"], title: "Achievements", text: "Badges you earn as you save and stick to your plan. More are on the way." },
  { page: "Contact", targets: ["#page-content"], title: "Contact", text: "Need a hand or have an idea? Reach us from here." },
  { page: "Settings", targets: [".settings-page .settings-menu-card", ".settings-page .settings-panel", ".settings-page"], title: "Settings", text: "Change the look, set your payday, protect the app with a PIN and replay this tour any time." },
  { page: "Dashboard", targets: ["[data-onboarding]:not([hidden])", "[data-dashboard-next-action]"], title: "Start here", text: "These steps set up your dashboard, and each button opens the right form." }
];
var appTourState = null;
var appTourPending = false;
var cookieBannerPendingAfterTour = false;
var workspacePinPendingAfterTour = false;
var autoLockNudgePendingAfterTour = false;
var appTourAccountId = "local";

function appTourSeen() {
  try { return appStorage.getItem(appTourStorageKey + ":" + appTourAccountId) === "true"; } catch { return false; }
}

function markAppTourSeen(profile) {
  appTourAccountId = String(profile?.email || profile?.username || profile?.name || "local").toLowerCase();
  try { appStorage.setItem(appTourStorageKey + ":" + appTourAccountId, "true"); } catch { /* The completed setup still suppresses its duplicate tour for this session. */ }
}

// enterApp() can run for a restored session before this block is reached at the bottom of the
// script, so these declarations use var (hoisted) and nothing here reads them until the timer fires.
function maybeStartAppTour(profile, restoredSession) {
  if (!String(profile?.username || "").trim()) return;
  appTourAccountId = String(profile?.email || profile?.username || profile?.name || "local").toLowerCase();
  if (appTourSeen()) return;
  appTourPending = true;
  window.setTimeout(() => startAppTour(), 1200);
}

function completeTourSequence() {
  if (workspacePinPendingAfterTour) {
    workspacePinPendingAfterTour = false;
    lockWorkspace({ onLaunch: true });
    if (appShell.hidden) return;
  }
  if (autoLockNudgePendingAfterTour) {
    autoLockNudgePendingAfterTour = false;
    scheduleAutoLockNudge({ force: true });
  }
  if (cookieBannerPendingAfterTour) {
    cookieBannerPendingAfterTour = false;
    window.setTimeout(showCookieBanner, 0);
  }
}

function appTourTarget(step) {
  for (const selector of step.targets) {
    for (const element of document.querySelectorAll(selector)) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 4 && rect.height > 4 && !element.closest("[inert], [hidden]")) return element;
    }
  }
  return null;
}

// New accounts see six short steps; Settings can replay the full tour.
const firstTourTitles = ["Start here", "Your net worth", "Hide your amounts", "Accounts and debts", "Your monthly plan", "Savings goals"];
function startAppTour({ force = false, full = false } = {}) {
  if (appTourState || appShell.hidden) return;
  if (!force && (appTourSeen() || document.querySelector("dialog[open]"))) {
    appTourPending = false;
    completeTourSequence();
    return;
  }
  appTourPending = false;
  const shield = document.createElement("div");
  shield.className = "tour-shield";
  const spot = document.createElement("div");
  spot.className = "tour-spot";
  spot.setAttribute("aria-hidden", "true");
  const tip = document.createElement("div");
  tip.className = "tour-tip";
  tip.setAttribute("role", "dialog");
  tip.setAttribute("aria-labelledby", "tour-title");
  tip.innerHTML = '<h2 id="tour-title"></h2><p data-tour-text aria-live="polite"></p><div class="tour-foot"><span class="tour-count" data-tour-count></span><button class="tour-btn" type="button" data-tour-skip>Skip</button><button class="tour-btn" type="button" data-tour-back>Back</button><button class="tour-btn tour-btn-primary" type="button" data-tour-next>Next</button></div>';
  document.body.append(shield, spot, tip);
  const steps = full ? appTourSteps : firstTourTitles.map(title => appTourSteps.find(step => step.title === title));
  appTourState = { index: 0, steps, shield, spot, tip, opener: document.activeElement };
  const go = delta => {
    const next = appTourState.index + delta;
    if (next >= steps.length) endAppTour(true);
    else if (next >= 0) showAppTourStep(next);
  };
  tip.querySelector("[data-tour-next]").addEventListener("click", () => go(1));
  tip.querySelector("[data-tour-back]").addEventListener("click", () => go(-1));
  tip.querySelector("[data-tour-skip]").addEventListener("click", () => endAppTour(true));
  appTourState.onKey = event => {
    if (event.key === "Escape") { event.preventDefault(); endAppTour(true); }
    else if (event.key === "ArrowRight") { event.preventDefault(); go(1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); go(-1); }
    else if (event.key === "Tab") {
      const buttons = [...tip.querySelectorAll("button:not([disabled])")];
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      else if (!tip.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
    }
  };
  appTourState.onMove = () => positionAppTour();
  document.addEventListener("keydown", appTourState.onKey, true);
  window.addEventListener("resize", appTourState.onMove);
  window.addEventListener("scroll", appTourState.onMove, true);
  showAppTourStep(0);
}

function showAppTourStep(index) {
  const state = appTourState;
  if (!state) return;
  state.index = index;
  const step = state.steps[index];
  setPowerFab(false);
  if (crumb.textContent !== step.page) showPage(step.page);
  state.tip.querySelector("#tour-title").textContent = step.title;
  state.tip.querySelector("[data-tour-text]").textContent = step.text;
  state.tip.querySelector("[data-tour-count]").textContent = (index + 1) + " of " + state.steps.length;
  state.tip.querySelector("[data-tour-back]").disabled = index === 0;
  state.tip.querySelector("[data-tour-next]").textContent = index === state.steps.length - 1 ? "Done" : "Next";
  window.setTimeout(() => {
    if (appTourState !== state) return;
    if (step.onEnter) step.onEnter();
    const target = appTourTarget(step);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    positionAppTour();
    window.setTimeout(positionAppTour, 350);
    state.tip.querySelector("[data-tour-next]").focus({ preventScroll: true });
  }, 140);
}

function positionAppTour() {
  const state = appTourState;
  if (!state) return;
  const { spot, tip } = state;
  const target = appTourTarget(state.steps[state.index]);
  const vw = window.innerWidth, vh = window.innerHeight, pad = 8, gap = 14;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  spot.classList.toggle("is-empty", !target);
  if (!target) {
    Object.assign(spot.style, { left: vw / 2 + "px", top: vh / 2 + "px", width: "0px", height: "0px" });
    tip.style.left = clamp((vw - tw) / 2, 8, vw) + "px";
    tip.style.top = clamp((vh - th) / 2, 8, vh) + "px";
    return;
  }
  const rect = target.getBoundingClientRect();
  Object.assign(spot.style, { left: rect.left - pad + "px", top: rect.top - pad + "px", width: rect.width + pad * 2 + "px", height: rect.height + pad * 2 + "px" });
  const phone = window.matchMedia("(max-width: 880px)").matches;
  const options = phone
    ? [[(vw - tw) / 2, vh - th - 88], [(vw - tw) / 2, 12]]
    : [[rect.left, rect.bottom + gap + pad], [rect.left, rect.top - th - gap - pad], [rect.right + gap + pad, rect.top], [rect.left - tw - gap - pad, rect.top]];
  const clear = ([x, y]) => x >= 8 && y >= 8 && x + tw <= vw - 8 && y + th <= vh - 8
    && (x + tw < rect.left - pad || x > rect.right + pad || y + th < rect.top - pad || y > rect.bottom + pad);
  const pick = options.find(clear) || options[0];
  tip.style.left = clamp(pick[0], 8, vw - tw - 8) + "px";
  tip.style.top = clamp(pick[1], 8, vh - th - 8) + "px";
}

function endAppTour(markSeen) {
  const state = appTourState;
  if (!state) return;
  setPowerFab(false);
  // Go home while the tour still owns the address, so it leaves no extra Back step.
  if (crumb.textContent !== "Dashboard") showPage("Dashboard");
  appTourState = null;
  document.removeEventListener("keydown", state.onKey, true);
  window.removeEventListener("resize", state.onMove);
  window.removeEventListener("scroll", state.onMove, true);
  state.shield.remove(); state.spot.remove(); state.tip.remove();
  if (markSeen) { try { appStorage.setItem(appTourStorageKey + ":" + appTourAccountId, "true"); } catch { /* Tour may repeat if storage is unavailable. */ } }
  state.opener?.focus?.({ preventScroll: true });
  completeTourSequence();
}
