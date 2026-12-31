// Node port of src/texgen/server.py: editor API + static web UI.

import { createHash } from "node:crypto";
import {
  createServer, type IncomingMessage, type ServerResponse,
} from "node:http";
import {
  existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import {
  renderAll, renderTexture, type Manifest, type Rendered,
} from "../web/src/engine/index";
import * as json5edit from "../web/src/json5edit";
import schema from "./schema.json";
import { renderedFramePng } from "./png";
import {
  PKG_ROOT, canonical, loadPalette, palettePathFor, stripNulls,
} from "./common";
import { parseManifest } from "../web/src/engine/index";

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

class Project {
  path: string;
  text = "";
  manifest!: Manifest;
  table!: any;
  palettePath: string;
  goldenPath: string;
  rendered: Record<string, Rendered> = {};
  previews: Record<string, Rendered> = {};
  dirty = false;
  mtime = 0;
  hash = "";

  constructor(path: string) {
    this.path = resolve(path);
    this.palettePath = resolve(dirname(this.path), "missing.256");
    this.goldenPath = this.path.replace(/\.json5?$/, "") + ".golden.json";
    this.reload();
  }

  private hashOf(text: string): string {
    return createHash("sha256").update(text).digest("hex").slice(0, 16);
  }

  private fileMtime(): number {
    return statSync(this.path).mtimeMs;
  }

  private reloadOrThrow(renderNow: boolean): void {
    try {
      this.reload(renderNow);
    } catch (error: any) {
      throw new HttpError(422, String(error?.message ?? error));
    }
  }

  reload(renderNow = true): void {
    this.text = readFileSync(this.path, "utf8");
    this.mtime = this.fileMtime();
    this.manifest = parseManifest(this.text);
    this.table = loadPalette(this.manifest, this.path);
    this.palettePath = palettePathFor(this.manifest, this.path);
    this.previews = {};
    this.hash = this.hashOf(this.text);
    if (renderNow) {
      this.rendered = renderAll(this.manifest, this.table);
      this.dirty = false;
    } else {
      this.rendered = {};
      this.dirty = true;
    }
  }

  saveText(text: string): void {
    const manifest = parseManifest(text);
    const table = loadPalette(manifest, this.path);
    const temp = join(dirname(this.path),
      `.${this.path.split(sep).pop()}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`);
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(temp, text);
    renameSync(temp, this.path);
    this.text = text;
    this.mtime = this.fileMtime();
    this.manifest = manifest;
    this.table = table;
    this.palettePath = palettePathFor(manifest, this.path);
    this.rendered = {};
    this.previews = {};
    this.dirty = true;
    this.hash = this.hashOf(text);
  }

  frame(name: string, frame: number): { texture: Rendered; indices: Uint8Array } {
    if (this.dirty) {
      this.rendered = renderAll(this.manifest, this.table);
      this.dirty = false;
    }
    let texture = this.rendered[name];
    if (!texture) {
      const spec = this.manifest.textures?.[name];
      if (spec && (spec as any).virtual) {
        if (!this.previews[name]) {
          this.previews[name] = renderTexture(spec, this.table, this.manifest);
        }
        texture = this.previews[name];
      }
    }
    if (!texture) throw new HttpError(404, `no texture '${name}'`);
    if (!Number.isInteger(frame) || frame < 0 || frame >= texture.frames.length) {
      throw new HttpError(404, `${name} has ${texture.frames.length} frames`);
    }
    return { texture, indices: texture.frames[frame] };
  }
}

function normalisedTexture(name: string, texture: any, canvas: any): any {
  if (!texture || typeof texture !== "object" || Array.isArray(texture)) return texture;
  const out: Record<string, any> = { ...texture };
  out.name = name;
  out.frames = typeof out.frames === "number" ? Math.max(1, out.frames) : 1;
  const cw = canvas && typeof canvas === "object" ? (canvas.width ?? 64) : 64;
  const ch = canvas && typeof canvas === "object" ? (canvas.height ?? 64) : 64;
  if (out.width === undefined || out.width === null) out.width = cw;
  if (out.height === undefined || out.height === null) out.height = ch;
  return out;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

function send(res: ServerResponse, status: number, body: string | Buffer,
              headers: Record<string, string> = {}): void {
  res.writeHead(status, headers);
  res.end(body);
}

function sendJson(res: ServerResponse, value: any, status = 200,
                  headers: Record<string, string> = {}): void {
  send(res, status, JSON.stringify(value),
       { "Content-Type": "application/json", ...headers });
}

function sendError(res: ServerResponse, status: number, detail: string): void {
  sendJson(res, { detail }, status);
}

function safeJoin(root: string, requestPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  const base = resolve(root);
  const target = resolve(base, "." + (decoded.startsWith("/") ? decoded : "/" + decoded));
  if (target !== base && !target.startsWith(base + sep)) return null;
  return target;
}

function serveStatic(res: ServerResponse, root: string, requestPath: string,
                     fallbackIndex = false): boolean {
  if (!existsSync(root)) return false;
  let target = safeJoin(root, requestPath);
  if (!target) return false;
  if (existsSync(target) && statSync(target).isDirectory()) {
    target = join(target, "index.html");
  }
  if (!existsSync(target) && fallbackIndex && !extname(requestPath)) {
    target = join(root, requestPath, "index.html");
  }
  if (!existsSync(target) || !statSync(target).isFile()) return false;
  send(res, 200, readFileSync(target), {
    "Content-Type": MIME[extname(target).toLowerCase()] ?? "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  return true;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", chunk => chunks.push(chunk));
    req.on("end", () => resolveBody(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function docsMarkdownFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".md")) out.push(full);
    }
  };
  if (existsSync(dir)) walk(dir);
  return out.sort();
}

export function serve(manifestPath: string, host = "127.0.0.1", port = 8765): void {
  const project = new Project(manifestPath);
  const webDist = join(PKG_ROOT, "web", "dist");
  const bookDir = join(PKG_ROOT, "docs", "book");
  const docsSrc = join(PKG_ROOT, "docs", "src");

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return sendError(res, 400, "bad path");
    }
    const method = req.method ?? "GET";

    if (method === "GET" && pathname === "/api/manifest") {
      if (existsSync(project.path) && project.fileMtime() !== project.mtime) {
        project.reloadOrThrow(true);
      }
      return sendJson(res, {
        path: project.path,
        text: project.text,
        hash: project.hash,
        value: stripNulls(project.manifest),
      });
    }

    if (method === "POST" && pathname === "/api/save") {
      let body: any;
      try {
        body = JSON.parse(await readBody(req));
      } catch {
        return sendError(res, 400, "expected a JSON body");
      }
      const text = body && typeof body === "object" ? body.text : undefined;
      if (typeof text !== "string") return sendError(res, 400, "text is required");
      const texture = body.texture;
      if (texture !== undefined && texture !== null && typeof texture !== "string") {
        return sendError(res, 400, "texture must be a string");
      }
      const baseHash = body.base_hash;
      const baseTexture = body.base_texture;
      if (typeof baseHash === "string") {
        if (existsSync(project.path) && project.fileMtime() !== project.mtime) {
          project.reloadOrThrow(false);
        }
        if (baseHash !== project.hash) {
          if (texture && baseTexture && typeof baseTexture === "object") {
            let disk: json5edit.Parsed;
            try {
              disk = json5edit.parse(project.text);
            } catch (error: any) {
              return sendError(res, 422, String(error?.message ?? error));
            }
            const diskTextures = disk.value && typeof disk.value === "object"
              ? (disk.value.textures ?? {}) : {};
            const current = diskTextures && typeof diskTextures === "object"
              ? diskTextures[texture] : undefined;
            const canvas = disk.value && typeof disk.value === "object"
              ? (disk.value.canvas ?? {}) : {};
            if (current === undefined || current === null
                || canonical(normalisedTexture(texture, current, canvas))
                  !== canonical(normalisedTexture(texture, baseTexture, canvas))) {
              return sendError(res, 409,
                `texture '${texture}' changed on disk since it was loaded`);
            }
          } else {
            return sendError(res, 409, "manifest changed on disk since it was loaded");
          }
        }
      }
      let targetText = text;
      if (texture) {
        let local: json5edit.Parsed;
        let disk: json5edit.Parsed;
        try {
          local = json5edit.parse(text);
          disk = json5edit.parse(project.text);
        } catch (error: any) {
          return sendError(res, 422, String(error?.message ?? error));
        }
        const localSpan = local.spans.get(json5edit.pathKey(["textures", texture]));
        if (!localSpan) {
          return sendError(res, 422, `no texture '${texture}' in submitted manifest`);
        }
        const diskSpan = disk.spans.get(json5edit.pathKey(["textures", texture]));
        if (diskSpan) {
          targetText = project.text.slice(0, diskSpan[0])
            + text.slice(localSpan[0], localSpan[1])
            + project.text.slice(diskSpan[1]);
        } else {
          const value = local.value.textures[texture];
          targetText = json5edit.insertKey(project.text, ["textures"], texture, value);
        }
      }
      try {
        project.saveText(targetText);
      } catch (error: any) {
        return sendError(res, 422, String(error?.message ?? error));
      }
      const result: Record<string, any> = {
        ok: true, path: project.path, hash: project.hash, text: project.text,
      };
      if (texture) result.texture = texture;
      return sendJson(res, result);
    }

    if (method === "GET" && pathname === "/api/palette.bin") {
      if (!existsSync(project.palettePath)) {
        return sendError(res, 404, `palette not found: ${project.palettePath}`);
      }
      return send(res, 200, readFileSync(project.palettePath), {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-store",
      });
    }

    if (method === "GET" && pathname === "/api/golden") {
      if (!existsSync(project.goldenPath)) {
        return sendError(res, 404, `no golden file at ${project.goldenPath}`);
      }
      return send(res, 200, readFileSync(project.goldenPath, "utf8"), {
        "Content-Type": "application/json",
      });
    }

    if (method === "GET" && pathname === "/api/palette") {
      const colours = [];
      for (let i = 0; i < 256; i++) colours.push(project.table.toRgb(i));
      return sendJson(res, { bits: project.table.bits, colours });
    }

    if (method === "GET" && pathname === "/api/schema") {
      return sendJson(res, schema);
    }

    if (method === "GET" && pathname === "/api/textures") {
      const textures = Object.entries(project.manifest.textures ?? {}).map(
        ([name, texture]: [string, any]) => ({
          name,
          width: texture.width,
          height: texture.height,
          frames: texture.frames,
          alpha_index: texture.alpha_index ?? null,
          virtual: Boolean(texture.virtual),
        }));
      return sendJson(res, { hash: project.hash, textures });
    }

    const renderMatch = method === "GET"
      ? pathname.match(/^\/api\/render\/([^/]+)\/(\d+)\.(png|idx|json)$/) : null;
    if (renderMatch) {
      const name = renderMatch[1];
      const frame = Number(renderMatch[2]);
      const kind = renderMatch[3];
      const metadata = url.searchParams.get("metadata") !== "false";
      const { texture, indices } = project.frame(name, frame);
      if (kind === "idx") {
        return send(res, 200, Buffer.from(indices), {
          "Content-Type": "application/octet-stream",
          "X-Manifest-Hash": project.hash,
          "X-Width": String(texture.width),
          "X-Height": String(texture.height),
          "X-Frames": String(texture.frames.length),
          "X-Alpha-Index": texture.alphaIndex === null ? "-1" : String(texture.alphaIndex),
          "Access-Control-Expose-Headers": "*",
        });
      }
      const png = renderedFramePng(texture, frame, project.table);
      if (kind === "png") {
        return send(res, 200, png, {
          "Content-Type": "image/png",
          "X-Manifest-Hash": project.hash,
        });
      }
      return sendJson(res, {
        name,
        frame,
        frames: texture.frames.length,
        width: texture.width,
        height: texture.height,
        alpha_index: texture.alphaIndex,
        png: png.toString("base64"),
        indices: Buffer.from(indices).toString("base64"),
        manifest_hash: project.hash,
      });
    }

    if (method === "GET" && pathname === "/llms.txt") {
      const path = join(docsSrc, "llms.txt");
      if (existsSync(path)) {
        return send(res, 200, readFileSync(path, "utf8"),
                    { "Content-Type": "text/plain; charset=utf-8" });
      }
      return sendError(res, 404, "no llms.txt");
    }

    if (method === "GET" && pathname === "/llms-full.txt") {
      if (!existsSync(docsSrc)) return sendError(res, 404, "no docs source");
      const order = ["ai.md", "index.md", "SUMMARY.md"]
        .map(name => join(docsSrc, name));
      const seen = new Set(order.filter(path => existsSync(path)));
      const rest = docsMarkdownFiles(docsSrc).filter(path => !seen.has(path));
      const parts = ["# classic-param-texgen — full documentation\n"];
      for (const path of [...order, ...rest]) {
        if (!existsSync(path)) continue;
        parts.push(`\n\n<!-- ${path.slice(docsSrc.length + 1)} -->\n\n`);
        parts.push(readFileSync(path, "utf8"));
      }
      return send(res, 200, parts.join(""),
                  { "Content-Type": "text/plain; charset=utf-8" });
    }

    if (method === "GET" && pathname.startsWith("/markdown/")) {
      if (serveStatic(res, docsSrc, pathname.slice("/markdown".length))) return;
      return sendError(res, 404, "not found");
    }

    if (method === "GET" && pathname.startsWith("/book/")) {
      if (serveStatic(res, bookDir, pathname.slice("/book".length))) return;
      return sendError(res, 404, "not found");
    }

    if (method === "GET") {
      const rel = pathname === "/" ? "/index.html" : pathname;
      if (serveStatic(res, webDist, rel)) return;
      if (pathname === "/") {
        return send(res, 200,
          "<h1>classic-param-texgen</h1>"
          + "<p>API is up. Build <code>web/</code> for the editor, or use "
          + "the endpoints directly:</p><ul>"
          + "<li><a href='/api/manifest'>/api/manifest</a></li>"
          + "<li><a href='/api/textures'>/api/textures</a></li>"
          + "<li><a href='/api/schema'>/api/schema</a></li></ul>",
          { "Content-Type": "text/html; charset=utf-8" });
      }
    }
    return sendError(res, 404, "not found");
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error: any) => {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) console.error(error);
      if (!res.headersSent) sendError(res, status, String(error?.message ?? error));
      else res.end();
    });
  });
  server.listen(port, host, () => {
    console.log(`classic-param-texgen editor: http://${host}:${port}/`);
  });
}
