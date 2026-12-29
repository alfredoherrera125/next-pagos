import { promises as fs } from "node:fs";
import path from "node:path";
import { get, put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "../../auth";
import initialData from "./initial-data.json";

export type Entry = { id: number; date: string; concept: string; amount: number; category: string; receipt?: string; allocations?: Record<string, number> };
export type Data = { obligations: Record<string, number>; entries: Entry[] };
const localDataPath = path.join(process.cwd(), "data", "pagos.json");
const blobPathname = "pagos/pagos.json";
const seed = initialData as Data;

function usesBlobStorage() {
  return process.env.VERCEL === "1" || Boolean(process.env.BLOB_STORE_ID && (process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL_OIDC_TOKEN));
}
function validateData(value: unknown): Data {
  const data = value as Data;
  if (!data || typeof data.obligations !== "object" || !Array.isArray(data.entries)) throw new Error("El JSON de pagos debe tener obligations y entries.");
  return data;
}
async function readBlobData(): Promise<Data> {
  if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Conecta un Vercel Blob privado al proyecto para habilitar el almacenamiento persistente.");
  const blob = await get(blobPathname, { access: "private", useCache: false });
  if (blob) return validateData(JSON.parse(await new Response(blob.stream).text()));
  try {
    await put(blobPathname, JSON.stringify(seed, null, 2), { access: "private", allowOverwrite: false, contentType: "application/json" });
    return seed;
  } catch (error) {
    const createdByAnotherRequest = await get(blobPathname, { access: "private", useCache: false });
    if (createdByAnotherRequest) return validateData(JSON.parse(await new Response(createdByAnotherRequest.stream).text()));
    throw error;
  }
}
async function readLocalData(): Promise<Data> {
  try { return validateData(JSON.parse((await fs.readFile(localDataPath, "utf8")).replace(/^\uFEFF/, ""))); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    await fs.mkdir(path.dirname(localDataPath), { recursive: true });
    await fs.writeFile(localDataPath, `${JSON.stringify(seed, null, 2)}\n`, { flag: "wx" }).catch(() => undefined);
    return validateData(JSON.parse((await fs.readFile(localDataPath, "utf8")).replace(/^\uFEFF/, "")));
  }
}
async function readData(): Promise<Data> {
  return usesBlobStorage() ? readBlobData() : readLocalData();
}
async function saveData(data: Data) {
  if (usesBlobStorage()) {
    if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Conecta un Vercel Blob privado al proyecto para habilitar el almacenamiento persistente.");
    await put(blobPathname, JSON.stringify(data, null, 2), { access: "private", allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60 });
    return;
  }
  await fs.mkdir(path.dirname(localDataPath), { recursive: true });
  await fs.writeFile(localDataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

export async function GET() {
  const blobNotConnected = process.env.VERCEL === "1" && !process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN;
  if (blobNotConnected) {
    return NextResponse.json(seed, { headers: { "Cache-Control": "no-store", "X-Pagos-Storage": "not-connected" } });
  }
  try { return NextResponse.json(await readData(), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) {
    console.error("No se pudo leer el almacenamiento de pagos:", error);
    const message = error instanceof Error ? error.message : "No se pudo leer el almacenamiento de pagos.";
    return NextResponse.json({ error: message }, { status: message.startsWith("Conecta un Vercel Blob") ? 503 : 500 });
  }
}
export async function POST(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const body = await request.json().catch(() => null) as Partial<Entry> | null;
  if (!body || typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date) || typeof body.concept !== "string" || typeof body.category !== "string" || typeof body.amount !== "number" || !Number.isFinite(body.amount) || body.amount <= 0) return NextResponse.json({ error: "Revisa la fecha, referencia, rubro y monto." }, { status: 400 });
  try {
    const data = await readData();
    if (!(body.category in data.obligations)) return NextResponse.json({ error: "Rubro inválido." }, { status: 400 });
    const allocations = body.allocations && typeof body.allocations === "object" ? body.allocations as Record<string, number> : undefined;
    if (allocations && Object.entries(allocations).some(([name, value]) => !(name in data.obligations) || typeof value !== "number" || !Number.isFinite(value) || value < 0)) return NextResponse.json({ error: "La distribución contiene un rubro o monto inválido." }, { status: 400 });
    if (allocations && Math.round(Object.values(allocations).reduce((sum, value) => sum + value, 0) * 100) !== Math.round(body.amount * 100)) return NextResponse.json({ error: "La distribución debe sumar el valor total del depósito." }, { status: 400 });
    const entry: Entry = { id: Date.now(), date: body.date, concept: body.concept.slice(0, 80), category: body.category, amount: Math.round(body.amount * 100) / 100, receipt: typeof body.receipt === "string" ? body.receipt.slice(0, 80) : "", ...(allocations ? { allocations } : {}) };
    if (!allocations && entry.concept === "P7" && entry.category === "Letras del carro Volkswagen" && entry.amount === 250) entry.allocations = { "Letras del carro Volkswagen": 200, Nissan: 50 };
    if (!allocations && entry.concept === "T3, TC1" && entry.category === "Pago Tarjeta Bolivariana" && entry.amount === 300) entry.allocations = { "Pago Tarjeta Bolivariana": 100, "Avance de Tarjeta Volkswagen": 200 };
    data.entries.push(entry);
    await saveData(data);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    console.error("No se pudo guardar data/pagos.json:", error);
    const message = error instanceof Error ? error.message : "No se pudo guardar el depósito.";
    return NextResponse.json({ error: message }, { status: message.startsWith("Conecta un Vercel Blob") ? 503 : 500 });
  }
}
export async function PATCH(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const body = await request.json().catch(() => null) as { id?: number; receipt?: string } | null;
  if (!body || typeof body.id !== "number" || typeof body.receipt !== "string") return NextResponse.json({ error: "Comprobante inválido." }, { status: 400 });
  try {
    const data = await readData();
    const entry = data.entries.find(item => item.id === body.id);
    if (!entry) return NextResponse.json({ error: "No se encontró el depósito." }, { status: 404 });
    entry.receipt = body.receipt.slice(0, 80);
    await saveData(data);
    return NextResponse.json({ entry });
  } catch (error) {
    console.error("No se pudo editar el comprobante:", error);
    const message = error instanceof Error ? error.message : "No se pudo actualizar el comprobante.";
    return NextResponse.json({ error: message }, { status: message.startsWith("Conecta un Vercel Blob") ? 503 : 500 });
  }
}
