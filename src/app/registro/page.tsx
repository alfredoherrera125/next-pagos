import { Suspense } from "react";
import { isAdmin } from "../auth";
import RegisterForm from "./register-form";

async function SessionRegister() {
  return <RegisterForm authenticated={await isAdmin()} />;
}

export default function RegisterPage() {
  return <Suspense fallback={<main className="register-page"><section className="register-card"><p>Cargando acceso privado…</p></section></main>}><SessionRegister /></Suspense>;
}
