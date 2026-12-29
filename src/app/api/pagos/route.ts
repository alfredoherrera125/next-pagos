import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "../../auth";
export type Entry = { id: number; date: string; concept: string; amount: number; category: string; receipt?: string; allocations?: Record<string, number> };
export type Data = { obligations: Record<string, number>; entries: Entry[] };
const dataPath = path.join(process.cwd(), "data", "pagos.json");
const seed: Data = { obligations: { "Pago Tarjeta Bolivariana": 561.24, "Letras del carro Volkswagen": 7551.36, "Avance de Tarjeta Volkswagen": 202.5, "Papeles AMT Volkswagen": 283.82, Nissan: 11000 }, entries: [
  { id: 1, date: "2026-03-02", concept: "T1", amount: 100, category: "Pago Tarjeta Bolivariana" }, { id: 2, date: "2026-04-14", concept: "T2", amount: 100, category: "Pago Tarjeta Bolivariana" }, { id: 3, date: "2026-05-05", concept: "T3, TC1", amount: 300, category: "Pago Tarjeta Bolivariana", allocations: { "Pago Tarjeta Bolivariana": 100, "Avance de Tarjeta Volkswagen": 200 } },
  { id: 11, date: "2026-05-05", concept: "TC1", amount: 100, category: "Avance de Tarjeta Volkswagen" }, { id: 20, date: "2026-06-04", concept: "P1", amount: 200, category: "Letras del carro Volkswagen" }, { id: 21, date: "2026-08-01", concept: "P2", amount: 200, category: "Letras del carro Volkswagen" }, { id: 22, date: "2026-09-01", concept: "P3", amount: 200, category: "Letras del carro Volkswagen" }, { id: 23, date: "2026-10-01", concept: "P4", amount: 200, category: "Letras del carro Volkswagen" }, { id: 24, date: "2026-11-02", concept: "P5", amount: 200, category: "Letras del carro Volkswagen" }, { id: 25, date: "2026-12-01", concept: "P6", amount: 200, category: "Letras del carro Volkswagen" },  { id: 30, date: "2026-12-14", concept: "Pago 1", amount: 6500, category: "Nissan" }, { id: 31, date: "2026-12-29", concept: "P7", amount: 50, category: "Nissan" }, { id: 20, date: "2026-06-04", concept: "P1", amount: 200, category: "Letras del carro Volkswagen" }, { id: 21, date: "2026-08-01", concept: "P2", amount: 200, category: "Letras del carro Volkswagen" }, { id: 22, date: "2026-09-01", concept: "P3", amount: 200, category: "Letras del carro Volkswagen" }, { id: 23, date: "2026-10-01", concept: "P4", amount: 200, category: "Letras del carro Volkswagen" }, { id: 24, date: "2026-11-02", concept: "P5", amount: 200, category: "Letras del carro Volkswagen" }, { id: 25, date: "2026-12-01", concept: "P6", amount: 200, category: "Letras del carro Volkswagen" },  { id: 30, date: "2026-12-14", concept: "Pago 1", amount: 6500, category: "Nissan" }, { id: 31, date: "2026-12-29", concept: "P7", amount: 50, category: "Nissan" }, { id: 12, date: "2026-05-05", concept: "TC2", amount: 100, category: "Avance de Tarjeta Volkswagen" },
] };
async function readData(): Promise<Data> {
  let raw: string;
  try { raw = await fs.readFile(dataPath, "utf8"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    await fs.mkdir(path.dirname(dataPath), { recursive: true });
    await fs.writeFile(dataPath, `${JSON.stringify(seed, null, 2)}\n`, { flag: "wx" }).catch(() => undefined);
    raw = await fs.readFile(dataPath, "utf8");
  }
  const data = JSON.parse(raw.replace(/^\uFEFF/, "")) as Data;
  if (!data || typeof data.obligations !== "object" || !Array.isArray(data.entries)) throw new Error("El JSON de pagos debe tener obligations y entries.");
  return data;
}
export async function GET() {
  try { return NextResponse.json(await readData(), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { console.error("No se pudo leer data/pagos.json:", error); return NextResponse.json({ error: "No se pudo leer data/pagos.json. Revisa que tenga JSON válido y las propiedades obligations y entries." }, { status: 500 }); }
}
export async function POST(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const body = await request.json().catch(() => null) as Partial<Entry> | null;
  if (!body || typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date) || typeof body.concept !== "string" || typeof body.category !== "string" || typeof body.amount !== "number" || !Number.isFinite(body.amount) || body.amount <= 0) return NextResponse.json({ error: "Revisa la fecha, concepto, rubro y monto." }, { status: 400 });
  try {
    const data = await readData();
    if (!(body.category in data.obligations)) return NextResponse.json({ error: "Rubro inválido." }, { status: 400 });
    const allocations = body.allocations && typeof body.allocations === "object" ? body.allocations as Record<string, number> : undefined;
    if (allocations && Object.entries(allocations).some(([name, value]) => !(name in data.obligations) || typeof value !== "number" || !Number.isFinite(value) || value < 0)) return NextResponse.json({ error: "La distribución contiene un rubro o monto inválido." }, { status: 400 });
    if (allocations && Math.round(Object.values(allocations).reduce((sum, value) => sum + value, 0) * 100) !== Math.round(body.amount * 100)) return NextResponse.json({ error: "La distribución debe sumar el valor total del depósito." }, { status: 400 });
    const entry: Entry = { id: Date.now(), date: body.date, concept: body.concept.slice(0, 80), category: body.category, amount: Math.round(body.amount * 100) / 100, receipt: typeof body.receipt === "string" ? body.receipt.slice(0, 80) : "", ...(allocations ? { allocations } : {}) };
    if (!allocations && entry.concept === "P7" && entry.category === "Letras del carro Volkswagen" && entry.amount === 250) entry.allocations = { "Letras del carro Volkswagen": 200, Nissan: 50 };
    if (!allocations && entry.concept === "T3, TC1" && entry.category === "Pago Tarjeta Bolivariana" && entry.amount === 300) entry.allocations = { "Pago Tarjeta Bolivariana": 100, "Avance de Tarjeta Volkswagen": 200 };    data.entries.push(entry);    await fs.writeFile(dataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) { console.error("No se pudo guardar data/pagos.json:", error); return NextResponse.json({ error: "No se pudo guardar el depósito. Revisa data/pagos.json." }, { status: 500 }); }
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
    await fs.writeFile(dataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    return NextResponse.json({ entry });
  } catch (error) { console.error("No se pudo editar el comprobante:", error); return NextResponse.json({ error: "No se pudo actualizar el comprobante." }, { status: 500 }); }
}

