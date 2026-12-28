import { createServer } from "node:http";

const siteOrigin = "https://kamenski19s.github.io";
const port = Number(process.env.PORT ?? 10000);

function numericFields(value) {
  return Object.fromEntries(
    Object.entries(value ?? {}).filter(([, field]) => Number.isFinite(field) || typeof field === "boolean"),
  );
}

function publicInventory(items) {
  if (!Array.isArray(items)) return undefined;
  const attributes = ["stats", "percentStats", "superiorModifiers"];
  return items.slice(0, 500).filter(item => typeof item?.itemType === "string").map(item => ({
    itemType: item.itemType.slice(0, 35),
    equipped: item.equipped === true,
    equippedSlot: typeof item.equippedSlot === "string" ? item.equippedSlot.slice(0, 25) : undefined,
    tier: Number.isFinite(item.tier) ? item.tier : undefined,
    enhancementLevel: Number.isFinite(item.enhancementLevel) ? item.enhancementLevel : undefined,
    ...Object.fromEntries(attributes.map(key => [key, (Array.isArray(item[key]) ? item[key].slice(0, 40) : [])
      .filter(stat => typeof stat?.type === "string" && Number.isFinite(stat.value))
      .map(stat => ({ type: stat.type.slice(0, 40), value: stat.value }))])),
  }));
}

function publicProfile(data) {
  const character = data?.character;
  const combat = numericFields(character?.combat);
  if (!Object.values(combat).some(Number.isFinite)) return null;

  return {
    user: {
      firstName: typeof data.user?.firstName === "string" ? data.user.firstName : undefined,
    },
    character: {
      level: Number.isFinite(character.level) ? character.level : undefined,
      currentWave: Number.isFinite(character.currentWave) ? character.currentWave : undefined,
      maxWave: Number.isFinite(character.maxWave) ? character.maxWave : undefined,
      combat,
      baseStats: numericFields(character.baseStats),
      inventory: publicInventory(character.inventory),
      magic: Array.isArray(character.magic) ? character.magic
        .filter(spell => typeof spell?.id === "string")
        .map(spell => ({
          id: spell.id,
          level: Number.isFinite(spell.level) ? spell.level : undefined,
          mastery: Array.isArray(spell.mastery) && spell.mastery.length === 6 &&
            spell.mastery.every((rank, index) => Number.isInteger(rank) && rank >= 0 && rank <= (index % 2 ? 1 : 2))
            ? spell.mastery : undefined,
          evolution: ["e1", "e2", "e3"].includes(spell.evolution) ? spell.evolution : undefined,
          ...Object.fromEntries(Object.entries(spell).filter(([key, value]) =>
            (key === "slot" || key.endsWith("Slot")) && Number.isInteger(value) && value > 0)),
        })) : [],
    },
  };
}

function send(response, status, data, origin) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (origin === siteOrigin) headers["Access-Control-Allow-Origin"] = siteOrigin;
  response.writeHead(status, headers).end(JSON.stringify(data));
}

createServer(async (request, response) => {
  const origin = request.headers.origin;
  const reply = (status, data) => send(response, status, data, origin);
  if (origin && origin !== siteOrigin) return reply(403, { error: "origin_not_allowed" });
  if (request.method !== "GET") return reply(405, { error: "method_not_allowed" });
  if (request.url === "/") return reply(200, { status: "ready" });
  const match = /^\/profile\/([1-9]\d{0,19}|u_[0-9a-fA-F]{32})$/.exec(request.url);
  if (!match) return reply(404, { error: "route_not_found" });

  try {
    const upstream = await fetch("https://slaylands.top/api/profile/" + match[1] + "/view", {
      method: "POST",
      headers: { Accept: "*/*" },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      const status = [401, 403, 404, 429].includes(upstream.status) ? upstream.status : 502;
      return reply(status, { error: "slaylands_response" });
    }
    const data = publicProfile(await upstream.json());
    if (!data) return reply(502, { error: "invalid_profile" });
    reply(200, data);
  } catch (error) {
    reply(error.name === "TimeoutError" ? 504 : 502, { error: "slaylands_unavailable" });
  }
}).listen(port, "0.0.0.0", () => console.log("SlayCalc profile service ready"));
