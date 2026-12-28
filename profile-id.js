"use strict";

// Keep identifiers as strings, including numeric ones beyond the safe integer range.
const slayProfileId = (() => {
  const pattern = /^(?:[1-9]\d{0,19}|u_[0-9a-fA-F]{32})$/;
  const isValid = value => typeof value === "string" && pattern.test(value);

  function normalize(value) {
    if (typeof value !== "string") return "";
    let id = value.trim();
    if (isValid(id)) return id;
    if (id.startsWith("info_")) id = id.slice(5);
    else {
      try {
        const url = new URL(id);
        if (url.protocol !== "https:" || url.host !== "t.me" || url.username || url.password ||
            !/^\/SlayLandsBot\/play\/?$/i.test(url.pathname)) return "";
        const starts = url.searchParams.getAll("startapp");
        if (starts.length !== 1 || !starts[0].startsWith("info_")) return "";
        id = starts[0].slice(5);
      } catch {
        return "";
      }
    }
    return isValid(id) ? id : "";
  }

  return { isValid, normalize };
})();

if (typeof module !== "undefined" && module.exports) module.exports = slayProfileId;
