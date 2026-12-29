"use client";
import { useEffect, useMemo, useState } from "react";
import type { Entry, Data } from "./api/pagos/route";

const money = (n: number) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(n);
const empty: Data = { obligations: {}, entries: [] };
const concepts = ["T1", "T2", "T3, TC1", ...Array.from({ length: 7 }, (_, i) => `P${i + 1}`)];
const defaultCategory = (concept: string) => concept.startsWith("TC") ? "Avance de Tarjeta Volkswagen" : concept.startsWith("P") ? "Letras del carro Volkswagen" : concept === "T3, TC1" ? "Tarjeta" : "Pago Tarjeta Bolivariana";
const paymentLabel = (entry: Entry, category: string) => entry.concept === "T3, TC1" && entry.allocations?.[category] !== undefined
  ? category === "Pago Tarjeta Bolivariana" ? "T3" : category === "Avance de Tarjeta Volkswagen" ? "TC1" : entry.concept
  : entry.concept;

export default function Dashboard({ isAdmin, mode = "view" }: { isAdmin: boolean; mode?: "view" | "register" }) {
  const [data, setData] = useState<Data>(empty);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState({ date: "", concept: "P1", amount: "", category: "Letras del carro Volkswagen", receipt: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [showCardPayments, setShowCardPayments] = useState(false);
  const [showCarAdvancePayments, setShowCarAdvancePayments] = useState(false);
  const [showAmtDetails, setShowAmtDetails] = useState(false);
  const [showCarLetters, setShowCarLetters] = useState(false);
  const [showNissanPayments, setShowNissanPayments] = useState(false);
  const [login, setLogin] = useState({ username: "", password: "" });
  const [admin, setAdmin] = useState(isAdmin);
  useEffect(() => {
    fetch("/api/pagos", { cache: "no-store" })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "No se pudieron cargar los pagos.");
        setData(result as Data);
        if (response.headers.get("X-Pagos-Storage") === "not-connected") setError("Vercel Blob aún no está conectado. Se muestran los datos iniciales; los cambios no se guardarán hasta conectar el almacenamiento.");
      })
      .catch(caught => setError(caught instanceof Error ? caught.message : "No se pudieron cargar los pagos."))
      .finally(() => setLoaded(true));
  }, []);
  const obligationNames = Object.keys(data.obligations);
  const committed = obligationNames.reduce((sum, name) => sum + data.obligations[name], 0);
  const paidByCategory = new Map(obligationNames.map(name => [name, data.entries.reduce((sum, entry) => sum + (entry.allocations?.[name] ?? (entry.category === name ? entry.amount : 0)), 0)]));  const deposited = data.entries.reduce((sum, entry) => sum + entry.amount, 0);
  const remaining = committed - deposited;
  const sortedEntries = useMemo(() => [...data.entries].sort((a, b) => a.date.localeCompare(b.date)), [data.entries]);

  async function addEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const response = await fetch("/api/pagos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, amount: Number(form.amount) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "No se pudo guardar.");
      setData(current => ({ ...current, entries: [...current.entries, result.entry as Entry] }));
      setForm(current => ({ ...current, amount: "" }));
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Error al guardar."); }
    finally { setBusy(false); }
  }
  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const response = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(login) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setAdmin(true); setShowLogin(false); setLogin({ username: "", password: "" });
    } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo iniciar sesión."); }
    finally { setBusy(false); }
  }
  async function signOut() { await fetch("/api/logout", { method: "POST" }); setAdmin(false); setShowLogin(false); }
  if (!loaded) return <main className="dashboard"><p>Cargando resumen…</p></main>;

  return <main className="dashboard">
    <header className="topbar"><div><span className="eyebrow">CONTROL PERSONAL</span><h1>Pagos y depósitos</h1><p>Resumen de lo pendiente y cada movimiento registrado.</p></div><div className="header-actions"><span className="period">PLAN 2026—2029</span>{mode === "register" && admin && <button className="quiet-button" onClick={signOut}>Cerrar sesión</button>}{mode === "register" && !admin && <button className="quiet-button" onClick={() => { setError(""); setShowLogin(value => !value); }}>{showLogin ? "Cancelar" : "Iniciar sesión"}</button>}</div></header>
    {mode === "register" && showLogin && !admin && <section className="panel login-panel"><form onSubmit={signIn}><label>Usuario<input autoComplete="username" value={login.username} onChange={event => setLogin({ ...login, username: event.target.value })} required /></label><label>Contraseña<input type="password" autoComplete="current-password" value={login.password} onChange={event => setLogin({ ...login, password: event.target.value })} required /></label><button disabled={busy}>{busy ? "Validando…" : "Iniciar sesión"}</button></form></section>}
    {error && <p className="error-message" role="alert">{error}</p>}
    <section className="summary" aria-label="Resumen de saldos"><article className="metric"><span>Total comprometido</span><strong>{money(committed)}</strong><small>{obligationNames.length} rubros registrados</small></article><article className="metric paid"><span>Depósitos registrados</span><strong>{money(deposited)}</strong><small>{data.entries.length} movimientos</small></article><article className="metric balance"><span>Saldo por cubrir</span><strong>{money(remaining)}</strong><small>Comprometido menos depósitos</small></article></section>
    <div className={`workspace ${mode === "view" ? "workspace-readonly" : ""}`}>
      <section className="panel obligations"><div className="panel-title"><div><span className="eyebrow">DISTRIBUCIÓN</span><h2>Rubros por pagar</h2></div><span className="count">{String(obligationNames.length).padStart(2, "0")} RUBROS</span></div>
        {obligationNames.map((name, index) => {
          const amount = data.obligations[name];
          const paid = paidByCategory.get(name) ?? 0;
          const balance = Math.max(0, amount - paid);
          const payments = data.entries.filter(entry => entry.category === name || (entry.allocations?.[name] ?? 0) > 0).sort((a, b) => a.date.localeCompare(b.date));          const isCard = name === "Pago Tarjeta Bolivariana";
          const isNissan = name === "Nissan";
          const isCarAdvance = name === "Avance de Tarjeta Volkswagen";
          const isAmt = name === "Papeles AMT Volkswagen";
          const isCarLetters = name === "Letras del carro Volkswagen";
          const monthlyLetters = Array.from({ length: 36 }, (_, index) => { const month = 5 + index; const year = 2026 + Math.floor((month - 1) / 12); const monthIndex = (month - 1) % 12; return { name: `Letra ${index + 1}`, date: `${year}-${String(monthIndex + 1).padStart(2, "0")}-05`, amount: 209.76 }; });
          const depositsByConcept = new Map(payments.filter(payment => /^P[1-7]$/.test(payment.concept)).map(payment => [payment.concept, payment]));
          const amtItems = [{ name: "AMT", amount: 46.56 }, { name: "Cambio de dominio", amount: 29 }, { name: "Matriculación", amount: 110.42 }, { name: "Transferencia de dominio", amount: 97.84 }];
          return <div className={`obligation ${isCard ? "obligation-card" : ""}`} key={name}>
            <div className="obligation-head"><div><span className={`dot dot-${index % 5}`} />{name}</div><strong>{money(amount)}</strong></div>
            {isCard ? <>
              <div className="card-summary"><span>Saldo pendiente</span><strong>{money(balance)}</strong><button type="button" className="details-link" aria-expanded={showCardPayments} onClick={() => setShowCardPayments(value => !value)}>{showCardPayments ? "Ocultar abonos" : `Ver abonos (${payments.length})`}</button></div>
              {showCardPayments && <div className="card-breakdown">{payments.map(payment => <div className="card-payment" key={payment.id}><span>{paymentLabel(payment, name)}</span><strong>{money(payment.allocations?.[name] ?? payment.amount)}</strong><time>{new Date(`${payment.date}T12:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "numeric", year: "numeric" })}</time></div>)}</div>}
              <div className="progress"><span style={{ width: `${amount > 0 ? Math.min(100, (paid / amount) * 100) : 0}%` }} /></div><div className="obligation-foot"><span>Abonado al saldo {money(paid)} de {money(amount)}</span><span>{amount > 0 ? Math.min(100, Math.round((paid / amount) * 100)) : 0}%</span></div>
            </> : isCarAdvance ? <><div className="card-summary"><span>Saldo pendiente</span><strong>{money(balance)}</strong><button type="button" className="details-link" aria-expanded={showCarAdvancePayments} onClick={() => setShowCarAdvancePayments(value => !value)}>{showCarAdvancePayments ? "Ocultar abonos" : `Ver abonos (${payments.length})`}</button></div>{showCarAdvancePayments && <div className="card-breakdown">{payments.map(payment => <div className="card-payment" key={payment.id}><span>{paymentLabel(payment, name)}</span><strong>{money(payment.allocations?.[name] ?? payment.amount)}</strong><time>{new Date(`${payment.date}T12:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "numeric", year: "numeric" })}</time></div>)}</div>}<div className="progress"><span style={{ width: `${amount > 0 ? Math.min(100, (paid / amount) * 100) : 0}%` }} /></div><div className="obligation-foot"><span>Abonado {money(paid)} de {money(amount)}</span><span>{amount > 0 ? Math.min(100, Math.round((paid / amount) * 100)) : 0}%</span></div></> : isAmt ? <><div className="card-summary"><span>Pendiente de pago</span><strong>{money(balance)}</strong><button type="button" className="details-link" aria-expanded={showAmtDetails} onClick={() => setShowAmtDetails(value => !value)}>{showAmtDetails ? "Ocultar rubros" : "Ver rubros (4)"}</button></div>{showAmtDetails && <div className="card-breakdown">{amtItems.map(item => <div className="card-payment" key={item.name}><span>{item.name}</span><strong>{money(item.amount)}</strong><span /></div>)}</div>}<div className="progress"><span style={{ width: `${amount > 0 ? Math.min(100, (paid / amount) * 100) : 0}%` }} /></div><div className="obligation-foot"><span>Sin abonos registrados</span><span>{money(amount)}</span></div></> : isNissan ? <><div className="card-summary"><span>Saldo actual</span><strong>{money(balance)}</strong><button type="button" className="details-link" aria-expanded={showNissanPayments} onClick={() => setShowNissanPayments(value => !value)}>{showNissanPayments ? "Ocultar pagos" : "Ver pagos (2)"}</button></div>{showNissanPayments && <div className="card-breakdown">{data.entries.filter(payment => payment.category === name || (payment.allocations?.[name] ?? 0) > 0).filter(payment => payment.concept === "Pago 1" || payment.concept === "P7").map(payment => <div className="card-payment" key={`${payment.id}-${name}`}><span>{payment.concept}</span><strong>{money(payment.allocations?.[name] ?? payment.amount)}</strong><time>{new Date(`${payment.date}T12:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "numeric", year: "numeric" })}</time></div>)}</div>}<div className="progress"><span style={{ width: `${amount > 0 ? Math.min(100, (paid / amount) * 100) : 0}%` }} /></div><div className="obligation-foot"><span>Deuda total {money(amount)}</span><span>Saldo {money(balance)}</span></div></> : isCarLetters ? <><div className="card-summary"><span>Saldo general pendiente</span><strong>{money(balance)}</strong><button type="button" className="details-link" aria-expanded={showCarLetters} onClick={() => setShowCarLetters(value => !value)}>{showCarLetters ? "Ocultar letras" : "Ver las 36 letras"}</button></div>{showCarLetters && <div className="letters-list"><div className="letter-table-wrap"><table className="letter-table"><thead><tr><th>Letra</th><th>Vence</th><th>Referencia</th><th className="amount">Depósito</th><th>Fecha depósito</th><th className="amount">Valor letra</th><th className="amount">Saldo</th></tr></thead><tbody>{monthlyLetters.map((letter, index) => { const reference = depositsByConcept.get(`P${index + 1}`); const deposit = reference?.allocations?.[name] ?? reference?.amount ?? 0; const paid = Math.min(letter.amount, deposit); const due = letter.amount - paid; return <tr className={paid > 0 ? "letter-paid" : ""} key={letter.name}><td>{letter.name}</td><td>{new Date(`${letter.date}T12:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "numeric", year: "numeric" })}</td><td>{reference?.concept ?? "—"}</td><td className="amount">{reference ? money(reference.amount) : "—"}</td><td>{reference ? new Date(`${reference.date}T12:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "numeric", year: "numeric" }) : "—"}</td><td className="amount">{money(letter.amount)}</td><td className="amount letter-due">{money(due)}</td></tr>; })}</tbody></table></div></div>}<div className="progress"><span style={{ width: `${amount > 0 ? Math.min(100, (paid / amount) * 100) : 0}%` }} /></div><div className="obligation-foot"><span>36 letras · 7 referencias</span><span>Restante {money(balance)}</span></div></> : <><div className="progress"><span style={{ width: `${amount > 0 ? Math.min(100, (paid / amount) * 100) : 0}%` }} /></div><div className="obligation-foot"><span>Abonado {money(paid)}</span><span>Restante {money(balance)}</span></div></>}
          </div>;
        })}
      </section>
      {mode === "register" && admin ? <section className="panel add-panel"><div className="panel-title"><div><span className="eyebrow">ACCESO PRIVADO</span><h2>Registrar depósito</h2></div><span className="plus">+</span></div><form onSubmit={addEntry}><label>Concepto<select value={form.concept} onChange={event => setForm({ ...form, concept: event.target.value, category: defaultCategory(event.target.value) })}>{concepts.map(concept => <option key={concept}>{concept}</option>)}</select></label><label>Rubro<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}>{obligationNames.map(name => <option key={name}>{name}</option>)}</select></label><label>Fecha<input type="date" value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} required /></label><label>Monto (USD)<input type="number" min="0.01" step="0.01" placeholder="0,00" value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} required /></label><button type="submit" disabled={busy}>{busy ? "Guardando…" : "Agregar depósito"}<span>↗</span></button></form><p className="form-note">El depósito se guarda en el archivo JSON del servidor.</p></section> : mode === "register" ? <section className="panel private-note"><div className="private-icon" aria-hidden="true">＋</div><div><span className="eyebrow">ADMINISTRACIÓN</span><h2>Acceso de registro</h2><p>Inicia sesión para registrar depósitos.</p></div><button type="button" className="private-login-button" onClick={() => { setError(""); setShowLogin(true); }}>Iniciar sesión <span>↗</span></button></section> : null}
    </div>
    <section className="panel ledger"><div className="panel-title"><div><span className="eyebrow">HISTORIAL</span><h2>Depósitos registrados</h2></div><span className="count">{data.entries.length} MOVIMIENTOS</span></div><div className="table-scroll"><table><thead><tr><th>Referencia</th><th>Depósito</th><th>Fecha</th><th>Rubro asignado</th><th>N.º comprobante</th></tr></thead><tbody>{sortedEntries.map(entry => <tr key={entry.id}><td><span className="concept">{entry.concept}</span></td><td className="positive">{money(entry.amount)}</td><td>{new Date(`${entry.date}T12:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "numeric", year: "numeric" })}</td><td>{entry.allocations ? Object.entries(entry.allocations).map(([category, amount]) => `${category}: ${money(amount)}`).join(" · ") : entry.category}</td><td>{entry.receipt || "—"}</td></tr>)}</tbody></table></div></section>
    <footer>Resumen de pagos <span>·</span> Valores expresados en dólares estadounidenses</footer>
  </main>;
}

















































