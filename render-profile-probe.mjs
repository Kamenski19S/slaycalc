import { createServer } from "node:http";

const profileUrl = "https://slaylands.top/api/profile/116382972/view";
const port = Number(process.env.PORT ?? 10000);

async function probe(fetchProfile = fetch) {
  try {
    const response = await fetchProfile(profileUrl, {
      method: "POST",
      headers: { Accept: "*/*" },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    let profileJson = false;
    if (response.ok && response.headers.get("content-type")?.includes("json")) {
      const data = await response.json().catch(() => null);
      profileJson = Boolean(data?.user && data?.character?.combat);
    } else {
      await response.body?.cancel();
    }

    return {
      status: "complete",
      upstreamStatus: response.status,
      profileJson,
    };
  } catch (error) {
    return {
      status: "request_failed",
      reason: error.name === "TimeoutError" ? "timeout" : "network",
      profileJson: false,
    };
  }
}

let result = { status: "checking" };
let started = false;

createServer((request, response) => {
  if (request.method !== "GET" || request.url !== "/") {
    response.writeHead(404).end();
    return;
  }
  if (!started) {
    started = true;
    probe().then(value => {
      result = value;
      console.log(JSON.stringify(result));
    });
  }

  response.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(result));
}).listen(port, "0.0.0.0", () => console.log("SlayCalc probe ready"));
