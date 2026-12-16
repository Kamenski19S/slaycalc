"use strict";

const slayLanguage = (() => {
  const storageKey = "slaycalc.language";
  const attributes = ["aria-label", "aria-description", "placeholder", "title", "alt"];
  const excluded = '[translate="no"], script, style, select[data-compact-enhanced]';
  const textOriginals = new WeakMap();
  const attributeOriginals = new WeakMap();
  const normalize = value => value.trim().replace(/\s+/g, " ");
  const dictionaries = {
    en: slayEnglishStrings,
    lt: typeof slayLithuanianStrings === "undefined" ? slayEnglishStrings : slayLithuanianStrings,
  };
  const fragmentSources = new Map();
  const shortFragments = new Set(["до", "из", "на", "за", "по", "кд", "но"]);
  for (const source of Object.keys(slayEnglishStrings)) {
    const key = source.toLowerCase();
    if ((key.length >= 3 || shortFragments.has(key)) && !fragmentSources.has(key)) fragmentSources.set(key, source);
  }
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const alternatives = [...fragmentSources.keys()].sort((a, b) => b.length - a.length)
    .map(key => escape(key).replaceAll(" ", "\\s+")).join("|");
  const fragmentPattern = new RegExp("(?<![\\p{L}])(?:" + alternatives + ")(?![\\p{L}])", "giu");
  const numberPattern = /\d{1,3}(?:[\u00a0\u202f]\d{3})+(?:,\d+)?|\d+,\d+/g;

  let language = "ru";
  try {
    const remembered = localStorage.getItem(storageKey);
    if (Object.hasOwn(dictionaries, remembered)) language = remembered;
  } catch {
    // Keep the in-memory selection when storage is unavailable.
  }

  function translate(source) {
    const messages = dictionaries[language];
    if (!messages) return source;
    const message = normalize(source);
    const exact = Object.hasOwn(messages, message) ? messages[message] : undefined;
    if (exact !== undefined) {
      return source.replace(/\S(?:[\s\S]*\S)?/, () => exact);
    }

    let result = source;
    if (/[А-Яа-яЁё]/.test(result)) {
      result = result.replace(fragmentPattern, match => {
        const key = normalize(match);
        const exact = Object.hasOwn(messages, key);
        const translation = messages[exact ? key : fragmentSources.get(key.toLowerCase())] ?? match;
        return key === key.toLowerCase() && !exact
          ? translation.charAt(0).toLowerCase() + translation.slice(1)
          : translation;
      });
      result = result.replace(/(\d)\s*(тыс\.|млн\.?|млрд\.?|трлн\.?)(?![А-Яа-яЁё])/giu,
        (_, digit, unit) => digit + (language === "lt"
          ? ({ тыс: " tūkst.", млн: " mln.", млрд: " mlrd.", трлн: " trln." })
          : ({ тыс: "K", млн: "M", млрд: "B", трлн: "T" }))[unit.toLowerCase().replace(".", "")]);
      result = result.replace(/(\d)\s+с(?=$|[^\p{L}])/gu, "$1 s");
    }
    if (language === "lt") return result.replaceAll("«", "„").replaceAll("»", "“");
    return result.replace(numberPattern, match => match.replace(",", ".").replace(/[\u00a0\u202f]/g, ","))
      .replaceAll("«", "“").replaceAll("»", "”");
  }

  function sourceValue(current, previous) {
    return previous && previous.translated === current ? previous.original : current;
  }

  function translateText(node) {
    const parent = node.parentElement;
    if (!parent || parent.closest(excluded)) return;

    const source = sourceValue(node.data, textOriginals.get(node));
    const display = translate(source);
    if (display !== node.data) {
      // Native options without an explicit value use their visible text as the value.
      if (parent instanceof HTMLOptionElement && !parent.hasAttribute("value")) parent.value = parent.value;
      node.data = display;
    }
    if (display !== source) textOriginals.set(node, { original: source, translated: display });
    else textOriginals.delete(node);
  }

  function originalAttribute(element, name) {
    return sourceValue(element.getAttribute(name), attributeOriginals.get(element)?.get(name));
  }

  function translateAttribute(element, name) {
    if (element.closest(excluded)) return;
    const source = originalAttribute(element, name);
    if (source === null) {
      attributeOriginals.get(element)?.delete(name);
      return;
    }
    const display = translate(source);
    if (display !== element.getAttribute(name)) element.setAttribute(name, display);
    let originals = attributeOriginals.get(element);
    if (display !== source) {
      if (!originals) attributeOriginals.set(element, originals = new Map());
      originals.set(name, { original: source, translated: display });
    } else {
      originals?.delete(name);
    }
  }

  function originalText(element) {
    return [...element.childNodes].map(node => node.nodeType === Node.TEXT_NODE
      ? sourceValue(node.data, textOriginals.get(node))
      : originalText(node)).join("");
  }

  function translateTree(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      translateText(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(excluded)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.nodeType === Node.ELEMENT_NODE && node.matches(excluded)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    for (let node = root; node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) translateText(node);
      else for (const attribute of attributes) {
        if (node.hasAttribute(attribute)) translateAttribute(node, attribute);
      }
    }
  }

  const buttons = [...document.querySelectorAll("[data-language]")];
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "attributes") translateAttribute(record.target, record.attributeName);
      else if (record.type === "characterData") translateText(record.target);
      else for (const added of record.addedNodes) translateTree(added);
    }
  });

  function displayLanguage() {
    document.documentElement.lang = language;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.language === language));
    translateTree(document.documentElement);
  }

  for (const button of buttons) button.addEventListener("click", () => {
    if (language === button.dataset.language) return;
    language = button.dataset.language;
    try {
      localStorage.setItem(storageKey, language);
    } catch {
      // Switching still works for the current page.
    }
    displayLanguage();
  });

  document.addEventListener("DOMContentLoaded", () => {
    displayLanguage();
    observer.observe(document.documentElement, {
      subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes,
    });
  });

  return {
    originalAttribute,
    originalText,
    translate,
  };
})();
