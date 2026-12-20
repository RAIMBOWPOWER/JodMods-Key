exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: "Method not allowed" };

  let payload = {};
  try { payload = JSON.parse(event.body || "{}"); } catch {}

  const code = String(payload.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const deviceId = String(payload.deviceId || "").trim().replace(/[^A-Za-z0-9_-]/g, "");
  if (!code || !deviceId) {
    return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: "Code and deviceId required" }) };
  }

  const db = process.env.FIREBASE_DB_URL || "https://online-login-jod-default-rtdb.firebaseio.com";
  const secret = process.env.FIREBASE_DB_SECRET ? `?auth=${process.env.FIREBASE_DB_SECRET}` : "";

  const codeUrl = `${db}/verify_codes/${code}.json${secret}`;
  const res = await fetch(codeUrl);
  const rec = await res.json().catch(() => null);

  if (!rec || rec.used === true) {
    return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: "Invalid or already used code" }) };
  }

  await fetch(codeUrl, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ used: true, usedBy: deviceId, usedAt: Date.now() })
  });

  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const suffix = Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  const key = `JOD-MODS-12H-${suffix}`;
  const now = Date.now();
  const hours = Number(process.env.KEY_HOURS || 12) || 12;

  await Promise.all([
    fetch(`${db}/keys/${key}.json${secret}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "active",
        duration: { value: hours, unit: "hours" },
        deviceLimit: 1,
        devices: {},
        activated: false,
        startedAt: 0,
        expiresAt: 0,
        createdAt: now
      })
    }),
    fetch(`${db}/getkey_claims/${deviceId}.json${secret}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId,
        key,
        lastClaimAt: now,
        nextAt: now + hours * 3600 * 1000
      })
    })
  ]);

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({ ok: true, key, nextAt: now + hours * 3600 * 1000 })
  };
};

