const dataUrl = "./cards.json";
const familyNames = new Map([
  ["major", "Major Arcana"],
  ["Wands", "Wands"],
  ["Cups", "Cups"],
  ["Swords", "Swords"],
  ["Pentacles", "Pentacles"]
]);
const familyOrder = [...familyNames.keys()];
const majorOrder = [
  "fool", "magician", "high priestess", "empress", "emperor", "hierophant", "lovers", "chariot",
  "strength", "hermit", "wheel of fortune", "justice", "hanged man", "death", "temperance", "devil",
  "tower", "star", "moon", "sun", "judgement", "world"
];
const rankOrder = new Map([
  ["ace", 1], ["two", 2], ["three", 3], ["four", 4], ["five", 5], ["six", 6], ["seven", 7],
  ["eight", 8], ["nine", 9], ["ten", 10], ["page", 11], ["knight", 12], ["queen", 13], ["king", 14]
]);
const romanNumerals = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];

let cards = [];
let history = [];
let loadError = "";
let loadRequest = 0;

const statusPanel = document.getElementById("data-status");
const statusText = document.getElementById("data-status-text");
const retryButton = document.getElementById("retry-load");
const lookupForm = document.getElementById("lookup-form");
const familySelect = document.getElementById("family-select");
const cardSelect = document.getElementById("card-select");
const orientationChoice = document.getElementById("orientation-choice");
const revealButton = document.getElementById("reveal-button");
const formMessage = document.getElementById("form-message");
const resultPanel = document.getElementById("result-panel");
const resultFamily = document.getElementById("result-family");
const resultHeading = document.getElementById("result-heading");
const resultOrientation = document.getElementById("result-orientation");
const resultMeaning = document.getElementById("result-meaning");
const sourceDetails = document.getElementById("source-details");
const sourceDescription = document.getElementById("source-description");
const historyList = document.getElementById("history-list");
const historyEmpty = document.getElementById("history-empty");
const clearHistoryButton = document.getElementById("clear-history");
const searchField = document.getElementById("card-search");
const libraryFamily = document.getElementById("library-family");
const libraryCount = document.getElementById("library-count");
const libraryGrid = document.getElementById("library-grid");
const libraryEmpty = document.getElementById("library-empty");

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function normalizeSuite(value) {
  const normalized = value.trim().toLowerCase();
  if (normalized === "major") return "major";
  const family = [...familyNames.keys()].find(key => key.toLowerCase() === normalized && key !== "major");
  return family || "";
}

function cleanText(value) {
  return value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}

function parseInterpretation(value) {
  const marker = /\bReversed\s*:/i.exec(value);
  if (!marker) {
    return {
      upright: value.trim() || "No upright interpretation is available for this card.",
      reversed: "No reversed interpretation is available for this card."
    };
  }
  return {
    upright: value.slice(0, marker.index).trim() || "No upright interpretation is available for this card.",
    reversed: value.slice(marker.index + marker[0].length).trim() || "No reversed interpretation is available for this card."
  };
}

function normalizeCard(card, index) {
  if (!card || typeof card !== "object" || Array.isArray(card)) return null;
  const requiredFields = ["name", "suite", "image", "description", "interpretation"];
  if (requiredFields.some(field => typeof card[field] !== "string")) return null;
  const family = normalizeSuite(card.suite);
  if (!family || !card.name.trim()) return null;
  const meanings = parseInterpretation(card.interpretation);
  return {
    index,
    name: card.name.trim(),
    family,
    familyName: familyNames.get(family),
    description: cleanText(card.description),
    upright: meanings.upright,
    reversed: meanings.reversed
  };
}

function setStatus(message, state = "ready", canRetry = false) {
  statusText.textContent = message;
  statusPanel.classList.toggle("is-error", state === "error");
  statusPanel.classList.toggle("is-ready", state === "ready");
  retryButton.hidden = !canRetry;
}

function compareCards(first, second) {
  const familyDifference = familyOrder.indexOf(first.family) - familyOrder.indexOf(second.family);
  if (familyDifference) return familyDifference;
  if (first.family === "major") {
    return majorOrder.indexOf(first.name.toLowerCase().replace(/^the\s+/, "")) - majorOrder.indexOf(second.name.toLowerCase().replace(/^the\s+/, ""));
  }
  const firstRank = rankOrder.get(first.name.split(" ")[0].toLowerCase()) || 99;
  const secondRank = rankOrder.get(second.name.split(" ")[0].toLowerCase()) || 99;
  return firstRank - secondRank || first.name.localeCompare(second.name);
}

function familyCards(family) {
  return cards.filter(card => card.family === family).sort(compareCards);
}

function identityLabel(card) {
  if (card.family === "major") {
    const majorIndex = majorOrder.indexOf(card.name.toLowerCase().replace(/^the\s+/, ""));
    const numeral = majorIndex >= 0 ? romanNumerals[majorIndex] : "";
    return numeral ? `${numeral} · ${card.name}` : card.name;
  }
  const rank = card.name.split(" ")[0];
  return rankOrder.has(rank.toLowerCase()) ? `${rank} · ${card.name}` : card.name;
}

function selectedOrientation() {
  return lookupForm.querySelector('input[name="orientation"]:checked')?.value || "upright";
}

function setOrientation(orientation) {
  const radio = lookupForm.querySelector(`input[name="orientation"][value="${orientation}"]`);
  if (radio) radio.checked = true;
}

function updateCardChoices(selectFirst = false) {
  const options = familyCards(familySelect.value);
  cardSelect.replaceChildren();
  if (!options.length) {
    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = cards.length ? "No cards in this family" : "No cards available";
    cardSelect.append(emptyOption);
    cardSelect.disabled = true;
  } else {
    const promptOption = document.createElement("option");
    promptOption.value = "";
    promptOption.textContent = "Choose a number or figure…";
    cardSelect.append(promptOption);
    options.forEach(card => {
      const option = document.createElement("option");
      option.value = String(card.index);
      option.textContent = identityLabel(card);
      cardSelect.append(option);
    });
    cardSelect.disabled = false;
    if (selectFirst) cardSelect.value = String(options[0].index);
  }
  const hasFamilyCards = options.length > 0;
  orientationChoice.disabled = !hasFamilyCards;
  revealButton.disabled = !hasFamilyCards || !cardSelect.value;
}

function renderLibrary() {
  if (loadError) {
    libraryCount.textContent = "Deck unavailable";
    libraryEmpty.textContent = "The deck could not be loaded. Use “Try again” above to reconnect.";
    libraryEmpty.hidden = false;
    libraryGrid.replaceChildren();
    return;
  }
  if (!cards.length) {
    libraryCount.textContent = "No cards in the deck";
    libraryEmpty.textContent = "No cards are available in the supplied deck.";
    libraryEmpty.hidden = false;
    libraryGrid.replaceChildren();
    return;
  }
  const query = searchField.value.trim().toLowerCase();
  const family = libraryFamily.value;
  const filtered = cards.filter(card => {
    const matchesFamily = family === "all" || card.family === family;
    const searchable = `${card.name} ${card.familyName} ${card.description} ${card.upright} ${card.reversed}`.toLowerCase();
    return matchesFamily && searchable.includes(query);
  }).sort(compareCards);

  libraryCount.textContent = `${filtered.length} ${filtered.length === 1 ? "card" : "cards"} in the deck`;
  if (!filtered.length) {
    libraryEmpty.textContent = "No cards match that search. Try another word or family.";
    libraryEmpty.hidden = false;
    libraryGrid.replaceChildren();
    return;
  }
  libraryEmpty.hidden = true;
  libraryGrid.innerHTML = filtered.map(card => `
    <button class="library-card" type="button" data-card-index="${card.index}" aria-label="Look up ${escapeHTML(card.name)}, ${escapeHTML(card.familyName)}, ${selectedOrientation()}">
      <span class="library-sigil" aria-hidden="true">${card.family === "major" ? romanNumerals[majorOrder.indexOf(card.name.toLowerCase().replace(/^the\s+/, ""))] || "✧" : escapeHTML(card.name.charAt(0))}</span>
      <span><strong>${escapeHTML(card.name)}</strong><small>${escapeHTML(card.familyName)}</small></span>
    </button>`).join("");
}

function renderHistory() {
  historyEmpty.hidden = history.length > 0;
  clearHistoryButton.disabled = history.length === 0;
  historyList.innerHTML = history.map(entry => {
    const card = cards[entry.cardIndex];
    return `
      <li class="history-item">
        <button class="history-button" type="button" data-history-index="${entry.cardIndex}" data-orientation="${entry.orientation}" aria-label="Revisit ${escapeHTML(card.name)}, ${entry.orientation}">
          <span class="history-sigil" aria-hidden="true">${card.family === "major" ? romanNumerals[majorOrder.indexOf(card.name.toLowerCase().replace(/^the\s+/, ""))] || "✧" : escapeHTML(card.name.charAt(0))}</span>
          <span class="history-copy"><strong>${escapeHTML(card.name)}</strong><small>${escapeHTML(card.familyName)} · ${entry.orientation}</small></span>
        </button>
      </li>`;
  }).join("");
}

function recordLookup(cardIndex, orientation) {
  const exists = history.some(entry => entry.cardIndex === cardIndex && entry.orientation === orientation);
  if (!exists) {
    history.unshift({ cardIndex, orientation });
    renderHistory();
  }
}

function showCard(cardIndex, orientation, shouldRecord = true) {
  const card = cards[cardIndex];
  if (!card) return;
  resultFamily.textContent = card.familyName;
  resultHeading.textContent = card.name;
  resultOrientation.textContent = orientation === "reversed" ? "Reversed" : "Upright";
  resultMeaning.textContent = card[orientation];
  sourceDescription.textContent = card.description || "No source description is available for this card.";
  sourceDetails.hidden = false;
  sourceDetails.open = false;
  resultPanel.classList.remove("is-empty", "has-result");
  void resultPanel.offsetWidth;
  resultPanel.classList.add("has-result");
  if (shouldRecord) recordLookup(cardIndex, orientation);
  document.getElementById("reading").scrollIntoView({ behavior: "smooth", block: "center" });
}

function selectCardInForm(cardIndex, orientation) {
  const card = cards[cardIndex];
  if (!card) return;
  familySelect.value = card.family;
  updateCardChoices();
  cardSelect.value = String(cardIndex);
  setOrientation(orientation);
  revealButton.disabled = false;
}

function setControlsLoaded() {
  const hasCards = cards.length > 0;
  familySelect.disabled = !hasCards;
  searchField.disabled = !hasCards;
  libraryFamily.disabled = !hasCards;
  if (hasCards) {
    updateCardChoices();
  } else {
    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = "No cards available in the deck";
    cardSelect.replaceChildren(emptyOption);
    cardSelect.disabled = true;
    orientationChoice.disabled = true;
    revealButton.disabled = true;
  }
}

async function loadCards() {
  const request = ++loadRequest;
  loadError = "";
  retryButton.hidden = true;
  setStatus("Connecting to the tarot deck…", "loading");
  libraryCount.textContent = "Loading cards…";
  libraryEmpty.hidden = true;
  familySelect.disabled = true;
  cardSelect.disabled = true;
  orientationChoice.disabled = true;
  revealButton.disabled = true;
  searchField.disabled = true;
  libraryFamily.disabled = true;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(dataUrl, { signal: controller.signal });
    if (!response.ok) throw new Error("network");
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error("invalid");
    }
    if (!data || typeof data !== "object" || !Array.isArray(data.tarot)) throw new Error("invalid");
    const normalized = data.tarot.map(normalizeCard);
    if (normalized.some(card => !card)) throw new Error("invalid");
    if (request !== loadRequest) return;
    cards = normalized;
    loadError = "";
    setControlsLoaded();
    if (cards.length) {
      setStatus(`${cards.length} cards ready to explore.`, "ready");
    } else {
      setStatus("The supplied deck contains no cards.", "empty");
    }
    renderLibrary();
    renderHistory();
  } catch (error) {
    if (request !== loadRequest) return;
    loadError = error.message === "invalid"
      ? "The supplied tarot data has an unexpected format."
      : error.name === "AbortError"
        ? "The tarot deck took too long to respond."
        : "The tarot deck could not be reached.";
    setControlsLoaded();
    setStatus(loadError, "error", true);
    libraryCount.textContent = "Deck unavailable";
    libraryEmpty.textContent = `${loadError} Use “Try again” above to reconnect.`;
    libraryEmpty.hidden = false;
    libraryGrid.replaceChildren();
  } finally {
    window.clearTimeout(timeout);
  }
}

familySelect.addEventListener("change", () => {
  formMessage.textContent = "";
  updateCardChoices();
});
cardSelect.addEventListener("change", () => {
  revealButton.disabled = cardSelect.value === "" || !cards.length;
  formMessage.textContent = "";
});
lookupForm.addEventListener("submit", event => {
  event.preventDefault();
  const cardIndex = Number(cardSelect.value);
  if (!Number.isInteger(cardIndex) || !cards[cardIndex]) {
    formMessage.textContent = "Choose a card from the selected family first.";
    cardSelect.focus();
    return;
  }
  showCard(cardIndex, selectedOrientation());
});
searchField.addEventListener("input", renderLibrary);
libraryFamily.addEventListener("change", renderLibrary);
libraryGrid.addEventListener("click", event => {
  const button = event.target.closest("[data-card-index]");
  if (!button) return;
  const cardIndex = Number(button.dataset.cardIndex);
  const orientation = selectedOrientation();
  selectCardInForm(cardIndex, orientation);
  showCard(cardIndex, orientation);
});
historyList.addEventListener("click", event => {
  const button = event.target.closest("[data-history-index]");
  if (!button) return;
  const cardIndex = Number(button.dataset.historyIndex);
  const orientation = button.dataset.orientation;
  selectCardInForm(cardIndex, orientation);
  showCard(cardIndex, orientation, false);
});
clearHistoryButton.addEventListener("click", () => {
  history = [];
  renderHistory();
});
retryButton.addEventListener("click", loadCards);

setControlsLoaded();
renderHistory();
loadCards();
