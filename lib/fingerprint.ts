/** Huella liviana del navegador (no identifica a la persona; solo sirve para marcar posibles repetidos). */
export async function browserFingerprint(): Promise<string | undefined> {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    let canvasData = "";
    try {
      const c = document.createElement("canvas");
      c.width = 220;
      c.height = 40;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.textBaseline = "top";
        ctx.font = "16px Arial";
        ctx.fillStyle = "#1d6b3b";
        ctx.fillRect(0, 0, 220, 40);
        ctx.fillStyle = "#ff7a1a";
        ctx.fillText("Es Fresh ñ 🍊 3080", 4, 10);
        canvasData = c.toDataURL();
      }
    } catch {}
    const parts = [
      nav.userAgent,
      nav.language,
      (nav.languages || []).join(","),
      nav.platform,
      screen.width + "x" + screen.height + "x" + screen.colorDepth,
      window.devicePixelRatio,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      nav.hardwareConcurrency,
      nav.deviceMemory ?? "",
      nav.maxTouchPoints,
      canvasData,
    ].join("|");
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts));
    return Array.from(new Uint8Array(buf))
      .slice(0, 16)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return undefined;
  }
}

export function getOrCreateDeviceLs(): string | undefined {
  try {
    let id = localStorage.getItem("esf_dev_ls");
    if (!id || !/^[a-f0-9-]{36}$/.test(id)) {
      id = crypto.randomUUID();
      localStorage.setItem("esf_dev_ls", id);
    }
    return id;
  } catch {
    return undefined;
  }
}
