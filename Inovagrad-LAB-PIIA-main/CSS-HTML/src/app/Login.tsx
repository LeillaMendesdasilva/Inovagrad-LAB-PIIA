import { useEffect, useState } from "react";
import { ChevronDown, GraduationCap, Hash, Lock, User, Users } from "lucide-react";
import { api, ApiError, RA_REGEX, type Usuario } from "../lib/api";
import { Brand } from "./components/Brand";

type Perfil = "aluno" | "professor";

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-input-background pl-11 pr-4 text-sm outline-none transition placeholder:text-muted-foreground/40 focus:border-accent/60 focus:ring-2 focus:ring-accent/10";

function Campo({ id, label, icon: Icon, children }: { id: string; label: string; icon: typeof Hash; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-bold">{label}</label>
      <div className="relative">
        <Icon size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
        {children}
      </div>
    </div>
  );
}

export function LoginPage({ onLogin }: { onLogin: (u: Usuario) => void }) {
  const [perfil, setPerfil] = useState<Perfil>("aluno");
  const [ra, setRa] = useState("");
  const [equipe, setEquipe] = useState("");
  const [equipes, setEquipes] = useState<string[]>([]);
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api
      .equipes()
      .then((d) => setEquipes(d.equipes))
      .catch(() => setErro("Não foi possível carregar as equipes. O servidor está rodando?"));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");

    if (perfil === "aluno") {
      if (!RA_REGEX.test(ra)) {
        setErro('RA inválido. Use a letra "a" seguida de 7 números (ex.: a1234567).');
        return;
      }
      if (!equipe) {
        setErro("Selecione a sua equipe.");
        return;
      }
    } else if (!login.trim() || !senha) {
      setErro("Preencha login e senha.");
      return;
    }

    setEnviando(true);
    try {
      const { usuario } =
        perfil === "aluno" ? await api.loginAluno(ra, equipe) : await api.loginProfessor(login.trim(), senha);
      onLogin(usuario);
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : "Erro de conexão com o servidor.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-background px-4 py-10 text-foreground">
      <div className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-accent/10 blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-primary/15 blur-[110px]" />

      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center"><Brand /></div>

        <div className="rounded-[28px] border border-border bg-card p-6 sm:p-8">
          <h1 className="font-display text-4xl font-bold leading-tight">Bem-vindo de volta</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {perfil === "aluno" ? "Informe seu RA e sua equipe para acessar os estudos." : "Acesso do professor."}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-border bg-input-background p-1" role="tablist">
            {(["aluno", "professor"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={perfil === p}
                onClick={() => { setPerfil(p); setErro(""); }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
                  perfil === p ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p === "aluno" ? <Users size={15} /> : <GraduationCap size={15} />}
                {p === "aluno" ? "Aluno" : "Professor"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            {perfil === "aluno" ? (
              <>
                <Campo id="ra" label="RA — Registro Acadêmico" icon={Hash}>
                  <input
                    id="ra"
                    autoComplete="username"
                    value={ra}
                    maxLength={8}
                    onChange={(e) => { setRa(e.target.value.toLowerCase().replace(/[^a0-9]/g, "").slice(0, 8)); setErro(""); }}
                    placeholder="Ex.: a1234567"
                    className={`${inputClass} font-mono tracking-widest`}
                  />
                </Campo>
                <Campo id="equipe" label="Equipe" icon={Users}>
                  <select
                    id="equipe"
                    value={equipe}
                    onChange={(e) => { setEquipe(e.target.value); setErro(""); }}
                    className={`${inputClass} appearance-none pr-10`}
                  >
                    <option value="" disabled>Selecione sua equipe</option>
                    {equipes.map((eq) => <option key={eq} value={eq}>Equipe {eq}</option>)}
                  </select>
                  <ChevronDown size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                </Campo>
                <p className="rounded-xl border border-border bg-background/40 px-4 py-3 text-xs leading-5 text-muted-foreground">
                  Seu RA é a letra <strong className="text-foreground">a</strong> seguida dos 7 números da sua matrícula.
                </p>
              </>
            ) : (
              <>
                <Campo id="login" label="Login" icon={User}>
                  <input id="login" autoComplete="username" value={login} onChange={(e) => { setLogin(e.target.value); setErro(""); }} placeholder="Seu usuário" className={inputClass} />
                </Campo>
                <Campo id="senha" label="Senha" icon={Lock}>
                  <input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => { setSenha(e.target.value); setErro(""); }} placeholder="Sua senha" className={inputClass} />
                </Campo>
              </>
            )}

            {erro && <p role="alert" className="text-xs font-semibold text-destructive">{erro}</p>}

            <button
              type="submit"
              disabled={enviando}
              className="h-12 w-full rounded-xl bg-accent text-sm font-bold text-accent-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {enviando ? "Entrando…" : "Acessar plataforma"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Não tem acesso? O cadastro é feito pelo responsável pela turma.
          </p>
        </div>
      </div>
    </main>
  );
}
