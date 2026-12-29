"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Data, Entry } from "../api/pagos/route";

const money = (value: number) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(value);
export default function RegisterForm({ authenticated }: { authenticated: boolean }) {
  const [admin, setAdmin] = useState(authenticated);
  const [data, setData] = useState<Data>({ obligations: {}, entries: [] });
  const [credentials, setCredentials] = useState({ username: "", password: "" });
  const [form, setForm] = useState({ date: "", concept: "", amount: "", receipt: "" });
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [receiptDraft, setReceiptDraft] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/pagos", { cache: "no-store" }).then(async response => { const json = await response.json(); if (!response.ok) throw new Error(json.error); setData(json); }).catch(caught => setError(caught instanceof Error ? caught.message : "No se pudieron cargar los rubros.")); }, []);
  const total = Number(form.amount) || 0;
  const allocated = Object.values(allocations).reduce((sum, value) => sum + (Number(value) || 0), 0);
  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try { const response = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(credentials) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setAdmin(true); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo iniciar sesión."); }
    finally { setBusy(false); }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    const split = Object.fromEntries(Object.entries(allocations).map(([name, value]) => [name, Number(value) || 0]).filter(([, value]) => Number(value) > 0));
    if (Math.round(allocated * 100) !== Math.round(total * 100)) { setError("La distribución debe sumar exactamente el valor del depósito."); return; }
    setBusy(true);
    try { const response = await fetch("/api/pagos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: form.date, concept: form.concept, category: Object.keys(split)[0], amount: total, receipt: form.receipt, allocations: split }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setData(current => ({ ...current, entries: [...current.entries, result.entry as Entry] })); setNotice("Depósito guardado y distribuido correctamente."); setForm(current => ({ ...current, concept: "", amount: "", receipt: "" })); setAllocations({}); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo guardar el depósito."); }
    finally { setBusy(false); }
  }
  async function saveReceipt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (editingId === null) return; setBusy(true); setError(""); setNotice("");
    try { const response = await fetch("/api/pagos", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editingId, receipt: receiptDraft }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setData(current => ({ ...current, entries: current.entries.map(entry => entry.id === editingId ? result.entry as Entry : entry) })); setEditingId(null); setReceiptDraft(""); setNotice("Número de comprobante actualizado."); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo actualizar el comprobante."); }
    finally { setBusy(false); }
  }  async function logout() { await fetch("/api/logout", { method: "POST" }); setAdmin(false); }
  return <main className="register-page"><header className="register-header"><Link href="/" className="back-link">← Volver al dashboard</Link>{admin && <button className="quiet-button" onClick={logout}>Cerrar sesión</button>}</header><section className="register-card"><span className="eyebrow">{admin ? "REGISTRO PRIVADO" : "ACCESO ADMINISTRADOR"}</span><h1>{admin ? "Registrar depósito" : "Iniciar sesión"}</h1><p className="register-intro">{admin ? "Ingresa el comprobante y distribuye el monto entre los rubros correspondientes." : "Esta pantalla es solo para registrar depósitos."}</p>{!admin ? <form className="register-form" onSubmit={login}><label>Usuario<input autoComplete="username" value={credentials.username} onChange={event => setCredentials({ ...credentials, username: event.target.value })} required /></label><label>Contraseña<input type="password" autoComplete="current-password" value={credentials.password} onChange={event => setCredentials({ ...credentials, password: event.target.value })} required /></label><button disabled={busy}>{busy ? "Validando…" : "Entrar"}</button></form> : <form className="register-form" onSubmit={submit}><div className="register-fields"><label>Referencia<input placeholder="P1, T1, Pago 1…" value={form.concept} onChange={event => setForm({ ...form, concept: event.target.value })} required /></label><label>Fecha del depósito<input type="date" value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} required /></label><label>Valor total (USD)<input type="number" min="0.01" step="0.01" value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} required /></label><label>N.º de comprobante<input placeholder="Número o referencia" value={form.receipt} onChange={event => setForm({ ...form, receipt: event.target.value })} /></label></div><div className="allocation-heading"><div><h2>Distribución del depósito</h2><p>Asigna el valor completo entre uno o varios rubros.</p></div><strong>{money(allocated)} <span>de {money(total)}</span></strong></div><div className="allocation-list">{Object.entries(data.obligations).map(([name]) => <label key={name}><span>{name}</span><input aria-label={`Monto asignado a ${name}`} type="number" min="0" step="0.01" placeholder="0,00" value={allocations[name] ?? ""} onChange={event => setAllocations({ ...allocations, [name]: event.target.value })} /></label>)}</div><button disabled={busy || !data.entries.length && !Object.keys(data.obligations).length}>{busy ? "Guardando…" : "Guardar depósito"}</button></form>}{admin && <section className="register-history"><div className="allocation-heading"><div><h2>Depósitos registrados</h2><p>Selecciona un depósito para completar o corregir el comprobante.</p></div><strong>{data.entries.length} <span>registros</span></strong></div><div className="table-scroll"><table><thead><tr><th>Referencia</th><th>Fecha</th><th>Valor</th><th>Distribución</th><th>N.º comprobante</th><th></th></tr></thead><tbody>{[...data.entries].sort((a, b) => a.date.localeCompare(b.date)).map(entry => <tr key={entry.id}><td>{entry.concept}</td><td>{new Date(`${entry.date}T12:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "numeric", year: "numeric" })}</td><td>{money(entry.amount)}</td><td>{entry.allocations ? Object.entries(entry.allocations).map(([name, value]) => `${name}: ${money(value)}`).join(" · ") : entry.category}</td><td>{editingId === entry.id ? <form className="receipt-edit" onSubmit={saveReceipt}><input aria-label="Número de comprobante" value={receiptDraft} onChange={event => setReceiptDraft(event.target.value)} autoFocus /><button disabled={busy}>Guardar</button></form> : entry.receipt || "—"}</td><td>{editingId !== entry.id && <button className="details-link" type="button" onClick={() => { setEditingId(entry.id); setReceiptDraft(entry.receipt ?? ""); }}>Editar</button>}</td></tr>)}</tbody></table></div></section>}{error && <p className="error-message" role="alert">{error}</p>}{notice && <p className="success-message" role="status">{notice}</p>}</section></main>;
}






