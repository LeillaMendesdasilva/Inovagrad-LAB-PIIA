// EconoGraph — telas do Figma Make (visão geral, questionário, revisão e
// resultado) ligadas à API: login real, estudos salvos no banco e
// compartilhados pela equipe, professor com acesso somente leitura.
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, ArrowLeft, ArrowRight, Building2, Check, CheckCircle2,
  ChevronRight, CircleDollarSign, ClipboardCheck, Download, FileCheck2, HelpCircle,
  LayoutDashboard, LogOut, Menu, Pencil, PieChart, Printer, RotateCcw, Sparkles,
  Target, TrendingUp, User, GraduationCap, Users, X,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart as RePieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api, ApiError, type EquipeResumo, type Estudo, type Usuario } from "../lib/api";
import { Brand } from "./components/Brand";
import { LoginPage } from "./Login";
import { TutorPage } from "./Tutor";
import {
  calculate, diagnostico, emptyStudy, formatarData, money, normalizeStudy, type StudyData,
} from "./estudo";

type Screen = "home" | "wizard" | "result" | "tutor";
type Status = "rascunho" | "concluido";
type Meta = { id: number | null; versao: number; status: Status };
type SaveState =
  | { tipo: "idle" }
  | { tipo: "salvando" }
  | { tipo: "salvo"; em: Date }
  | { tipo: "erro"; msg: string }
  | { tipo: "conflito"; msg: string };

const steps = [
  { title: "Identificação", subtitle: "Sobre o projeto", icon: Building2 },
  { title: "Investimento", subtitle: "Recursos necessários", icon: CircleDollarSign },
  { title: "Operação", subtitle: "Receitas e custos", icon: TrendingUp },
  { title: "Critérios", subtitle: "Premissas da análise", icon: Target },
  { title: "Revisão", subtitle: "Confira as respostas", icon: ClipboardCheck },
];

function mensagemErro(err: unknown) {
  return err instanceof ApiError ? err.message : "Erro de conexão com o servidor.";
}

// ── Topo ─────────────────────────────────────────────────────────────────────
function Topbar({
  usuario, screen, irPara, novoEstudo, sair,
}: {
  usuario: Usuario; screen: Screen; irPara: (s: Screen) => void; novoEstudo: () => void; sair: () => void;
}) {
  const [open, setOpen] = useState(false);
  const professor = usuario.perfil === "professor";
  const itens: { label: string; ativo: boolean; acao: () => void }[] = [
    { label: "Visão geral", ativo: screen === "home", acao: () => irPara("home") },
    ...(professor ? [] : [{ label: "Novo estudo", ativo: screen === "wizard", acao: novoEstudo }]),
    { label: "Tutor IA", ativo: screen === "tutor", acao: () => irPara("tutor") },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-xl print:hidden">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center px-4 sm:px-6">
        <button onClick={() => irPara("home")} aria-label="Ir para a visão geral"><Brand /></button>
        <nav className="ml-12 hidden items-center gap-1 md:flex">
          {itens.map((it) => (
            <button key={it.label} onClick={it.acao} className={`rounded-lg px-3 py-2 text-xs font-bold ${it.ativo ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {it.label}
            </button>
          ))}
          {screen === "result" && <span className="rounded-lg bg-secondary px-3 py-2 text-xs font-bold">Resultado</span>}
        </nav>
        <div className="ml-auto hidden items-center gap-3 sm:flex">
          <div className="text-right">
            <p className="text-xs font-bold">{professor ? usuario.login : `RA ${usuario.ra}`}</p>
            <p className="text-[10px] text-muted-foreground">{professor ? "Professor" : `Equipe ${usuario.equipe}`}</p>
          </div>
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-secondary text-accent">
            {professor ? <GraduationCap size={16} /> : <User size={16} />}
          </div>
          <button onClick={sair} className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold text-muted-foreground hover:text-destructive">
            <LogOut size={15} /> Sair
          </button>
        </div>
        <button onClick={() => setOpen(!open)} aria-label="Menu" className="ml-auto grid h-10 w-10 place-items-center rounded-xl bg-secondary sm:ml-4 md:hidden">
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && (
        <nav className="grid gap-2 border-t border-border p-4 md:hidden">
          {itens.map((it) => (
            <button key={it.label} onClick={() => { it.acao(); setOpen(false); }} className={`rounded-xl px-4 py-3 text-left text-sm font-bold ${it.ativo ? "bg-secondary" : ""}`}>
              {it.label}
            </button>
          ))}
          <button onClick={sair} className="rounded-xl px-4 py-3 text-left text-sm font-bold text-destructive">Sair</button>
        </nav>
      )}
    </header>
  );
}

// ── Visão geral ──────────────────────────────────────────────────────────────
function Home({
  usuario, estudos, carregando, erro, equipes, start, abrir, recarregar,
}: {
  usuario: Usuario; estudos: Estudo<StudyData>[]; carregando: boolean; erro: string; equipes: EquipeResumo[];
  start: () => void; abrir: (e: Estudo<StudyData>) => void; recarregar: () => void;
}) {
  const professor = usuario.perfil === "professor";
  const ultimo = estudos.find((e) => e.status === "concluido");

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12">
      <section className="relative overflow-hidden rounded-[28px] border border-border bg-card px-6 py-10 sm:px-10 lg:grid lg:grid-cols-[1.15fr_.85fr] lg:px-14 lg:py-14">
        <div className="pointer-events-none absolute right-0 top-0 h-80 w-80 rounded-full bg-accent/10 blur-[90px]" />
        <div className="relative max-w-2xl">
          <div className="mb-5 flex w-fit items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.15em] text-accent">
            <Sparkles size={12} /> {professor ? "Painel do professor" : "Sem planilhas, sem fórmulas manuais"}
          </div>
          <h1 className="font-display text-5xl font-bold leading-[.95] sm:text-6xl">
            {professor ? "Acompanhe os estudos das equipes." : "Sua análise começa com boas perguntas."}
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground">
            {professor
              ? "Veja os estudos de todas as equipes, o andamento de cada uma e os resultados gerados. O acesso do professor é somente leitura."
              : "Responda a um questionário guiado. O EconoGraph organiza as informações, calcula os indicadores e entrega um diagnóstico econômico completo. Os estudos ficam salvos e são compartilhados com a sua equipe."}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {!professor && (
              <button onClick={start} className="flex items-center gap-2 rounded-xl bg-accent px-5 py-3.5 text-sm font-bold text-accent-foreground transition hover:-translate-y-0.5 hover:brightness-110">
                Iniciar novo estudo <ArrowRight size={17} />
              </button>
            )}
            <button
              onClick={() => ultimo && abrir(ultimo)}
              disabled={!ultimo}
              title={ultimo ? undefined : "Nenhum estudo concluído ainda"}
              className="flex items-center gap-2 rounded-xl border border-border bg-secondary px-5 py-3.5 text-sm font-bold hover:border-accent/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <LayoutDashboard size={17} /> Ver último resultado
            </button>
          </div>
        </div>
        <div className="relative mt-10 grid content-center gap-3 lg:mt-0 lg:pl-12">
          {[["01", "Responda", "Perguntas simples, organizadas em etapas."], ["02", "Revise", "Confira e altere qualquer informação."], ["03", "Gere", "Receba indicadores e diagnóstico automaticamente."]].map(([n, t, d]) => (
            <div key={n} className="grid grid-cols-[42px_1fr] gap-4 rounded-2xl border border-border bg-background/40 p-4">
              <span className="font-mono text-xs text-accent">{n}</span>
              <div><p className="font-bold">{t}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{d}</p></div>
            </div>
          ))}
        </div>
      </section>

      {professor ? (
        <section className="mt-10">
          <p className="font-mono text-[10px] uppercase tracking-[.18em] text-accent">Equipes</p>
          <h2 className="mt-2 font-display text-3xl font-bold">Andamento por equipe</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {equipes.map((eq) => (
              <div key={eq.id} className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-bold">Equipe {eq.nome}</h3>
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/10 text-accent"><Users size={16} /></span>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  {[["Alunos", eq.alunos], ["Estudos", eq.estudos], ["Concluídos", eq.concluidos]].map(([a, b]) => (
                    <div key={a} className="rounded-xl bg-background/40 py-2">
                      <dt className="text-[9px] uppercase tracking-wider text-muted-foreground">{a}</dt>
                      <dd className="mt-1 font-mono text-lg font-bold">{b}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-[10px] text-muted-foreground">
                  {eq.ultima_atividade ? `Última atividade em ${formatarData(eq.ultima_atividade)}` : "Sem atividade"}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="mt-6 grid gap-4 md:grid-cols-3">
          <InfoCard icon={ClipboardCheck} title="Questionário guiado" text="Perguntas organizadas em etapas, com revisão antes de gerar o resultado." />
          <InfoCard icon={PieChart} title="Cálculo automático" text="VPL, ROI, payback, margens e fluxo de caixa sem fórmulas manuais." />
          <InfoCard icon={FileCheck2} title="Resultado exportável" text="Relatório organizado para revisar, apresentar e compartilhar." />
        </section>
      )}

      <section className="mt-10">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[.18em] text-accent">{professor ? "Todos os estudos" : `Estudos da equipe ${usuario.equipe}`}</p>
            <h2 className="mt-2 font-display text-3xl font-bold">{professor ? "Estudos das equipes" : "Continue de onde parou"}</h2>
          </div>
          <button onClick={recarregar} className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground"><RotateCcw size={13} /> Atualizar</button>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          {carregando ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">Carregando estudos…</p>
          ) : erro ? (
            <p className="px-5 py-8 text-center text-sm text-destructive">{erro}</p>
          ) : estudos.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              {professor ? "Nenhuma equipe criou estudos ainda." : "Sua equipe ainda não tem estudos. Clique em “Iniciar novo estudo”."}
            </p>
          ) : (
            estudos.map((e) => <EstudoRow key={e.id} estudo={e} professor={professor} abrir={abrir} />)
          )}
        </div>
      </section>
    </main>
  );
}

function EstudoRow({ estudo, professor, abrir }: { estudo: Estudo<StudyData>; professor: boolean; abrir: (e: Estudo<StudyData>) => void }) {
  const dados = normalizeStudy(estudo.dados);
  const concluido = estudo.status === "concluido";
  const c = concluido ? calculate(dados) : null;
  const positivo = c ? diagnostico(dados, c).positivo : false;
  const detalhes = [dados.company, professor && estudo.equipe ? `Equipe ${estudo.equipe}` : "", `Atualizado em ${formatarData(estudo.atualizado_em)}${estudo.atualizado_por_login ? ` por ${estudo.atualizado_por_login}` : ""}`].filter(Boolean).join(" · ");

  return (
    <div className="grid gap-3 border-b border-border px-5 py-5 last:border-0 sm:grid-cols-[1.3fr_.7fr_.6fr_auto] sm:items-center">
      <div><p className="font-bold">{estudo.titulo}</p><p className="mt-1 text-xs text-muted-foreground">{detalhes}</p></div>
      <div>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Viabilidade</p>
        {concluido
          ? <p className={`mt-1 text-sm font-bold ${positivo ? "text-accent" : "text-amber-400"}`}>{positivo ? "Positiva" : "Negativa"}</p>
          : <p className="mt-1 text-sm font-bold text-muted-foreground">Rascunho · etapa {estudo.etapa + 1}/5</p>}
      </div>
      <div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">VPL</p><p className="mt-1 font-mono text-sm">{c ? money(c.npv) : "—"}</p></div>
      <button onClick={() => abrir(estudo)} aria-label={`Abrir ${estudo.titulo}`} className="grid h-10 w-10 place-items-center rounded-xl bg-secondary hover:bg-accent hover:text-accent-foreground"><ChevronRight size={17} /></button>
    </div>
  );
}

function InfoCard({ icon: Icon, title, text }: { icon: typeof ClipboardCheck; title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent"><Icon size={18} /></div>
      <h3 className="mt-4 font-bold">{title}</h3>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{text}</p>
    </div>
  );
}

// ── Componentes do questionário ──────────────────────────────────────────────
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 flex items-center gap-2 text-sm font-bold">{label}{hint && <span title={hint} className="text-muted-foreground"><HelpCircle size={13} /></span>}</span>
      {children}
    </label>
  );
}
const inputClass = "h-12 w-full rounded-xl border border-border bg-input-background px-4 text-sm outline-none transition placeholder:text-muted-foreground/40 focus:border-accent/60 focus:ring-2 focus:ring-accent/10";

function Choice({ active, title, text, onClick }: { active: boolean; title: string; text?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-20 w-full items-start gap-3 rounded-xl border p-4 text-left transition ${active ? "border-accent bg-accent/[.07]" : "border-border bg-input-background hover:border-muted-foreground/50"}`}>
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${active ? "border-accent bg-accent text-accent-foreground" : "border-muted-foreground"}`}>{active && <Check size={12} />}</span>
      <span><strong className="block text-sm">{title}</strong>{text && <small className="mt-1 block leading-5 text-muted-foreground">{text}</small>}</span>
    </button>
  );
}

function CheckOption({ active, label, toggle }: { active: boolean; label: string; toggle: () => void }) {
  return (
    <button type="button" onClick={toggle} className={`flex items-center gap-3 rounded-xl border p-3 text-left text-sm transition ${active ? "border-accent/50 bg-accent/[.06]" : "border-border bg-input-background"}`}>
      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${active ? "border-accent bg-accent text-accent-foreground" : "border-muted-foreground"}`}>{active && <Check size={12} />}</span>{label}
    </button>
  );
}

function MoneyInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="relative">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
      <input type="number" min="0" className={`${inputClass} pl-11 font-mono`} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function PercentInput({ value, onChange, step }: { value: number; onChange: (v: number) => void; step?: string }) {
  return (
    <div className="relative">
      <input type="number" step={step} className={`${inputClass} pr-10 font-mono`} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const base = "font-mono text-[10px] uppercase tracking-wider";
  switch (state.tipo) {
    case "salvando": return <span className={`${base} text-muted-foreground`}>Salvando…</span>;
    case "salvo": return <span className={`${base} text-accent`}>Salvo às {state.em.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>;
    case "erro":
    case "conflito": return <span className={`${base} text-destructive`}>Não salvo</span>;
    default: return <span className={`${base} text-muted-foreground`}>Salvo ao avançar cada etapa</span>;
  }
}

// ── Questionário ─────────────────────────────────────────────────────────────
function Wizard({
  data, setData, initialStep, saveState, salvar, finalizar, sair, recarregar,
}: {
  data: StudyData;
  setData: React.Dispatch<React.SetStateAction<StudyData>>;
  initialStep: number;
  saveState: SaveState;
  salvar: (etapa: number) => Promise<boolean>;
  finalizar: () => Promise<void>;
  sair: () => void;
  recarregar: () => void;
}) {
  const [step, setStep] = useState(initialStep);
  const [erroEtapa, setErroEtapa] = useState("");
  const progress = ((step + 1) / steps.length) * 100;
  const ocupado = saveState.tipo === "salvando";
  const set = <K extends keyof StudyData>(key: K, value: StudyData[K]) => setData((d) => ({ ...d, [key]: value }));
  const toggle = (key: "investmentItems" | "priorities", value: string) =>
    setData((d) => ({ ...d, [key]: d[key].includes(value) ? d[key].filter((x) => x !== value) : [...d[key], value] }));

  function irPara(n: number) {
    setErroEtapa("");
    setStep(n);
    window.scrollTo(0, 0);
  }

  async function next() {
    if (step === 0 && !data.projectName.trim()) {
      setErroEtapa("Informe o nome do projeto para continuar.");
      return;
    }
    if (step === 4) {
      await finalizar();
      return;
    }
    // Salva ao avançar: assim a equipe toda vê o rascunho atualizado.
    if (await salvar(step + 1)) irPara(step + 1);
  }

  async function salvarESair() {
    if (!data.projectName.trim()) return sair(); // nada para salvar ainda
    if (await salvar(step)) sair();
  }

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 flex items-center justify-between">
        <button onClick={salvarESair} disabled={ocupado} className="flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground disabled:opacity-40"><X size={15} /> Salvar e sair</button>
        <SaveIndicator state={saveState} />
      </div>

      {(saveState.tipo === "erro" || saveState.tipo === "conflito") && (
        <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm">
          <AlertTriangle size={16} className="text-destructive" />
          <span className="flex-1">{saveState.msg}</span>
          {saveState.tipo === "conflito" && (
            <button onClick={recarregar} className="flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-xs font-bold"><RotateCcw size={13} /> Carregar a versão mais recente</button>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[270px_1fr]">
        <aside className="h-fit rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-28">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted-foreground">Progresso do estudo</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${progress}%` }} /></div>
          <p className="mt-2 font-mono text-xs text-accent">{Math.round(progress)}% concluído</p>
          <nav className="mt-6 space-y-1">
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <button key={s.title} onClick={() => i <= step && irPara(i)} disabled={i > step} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${i === step ? "bg-secondary text-foreground" : i < step ? "text-secondary-foreground hover:bg-secondary/50" : "cursor-not-allowed text-muted-foreground/40"}`}>
                  <span className={`grid h-8 w-8 place-items-center rounded-lg ${i < step ? "bg-accent text-accent-foreground" : i === step ? "bg-primary text-white" : "bg-background"}`}>{i < step ? <Check size={14} /> : <Icon size={14} />}</span>
                  <span><strong className="block text-xs">{s.title}</strong><small className="mt-0.5 block text-[10px] text-muted-foreground">{s.subtitle}</small></span>
                </button>
              );
            })}
          </nav>
        </aside>

        <section className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="border-b border-border px-5 py-5 sm:px-8">
            <div className="flex items-center gap-3"><span className="font-mono text-[10px] text-accent">0{step + 1} / 05</span><span className="h-px w-8 bg-border" /><span className="text-[10px] font-bold uppercase tracking-[.15em] text-muted-foreground">{steps[step].subtitle}</span></div>
            <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">{["Conte-nos sobre o projeto", "Qual investimento será necessário?", "Como a operação vai funcionar?", "Defina os critérios da análise", "Revise antes de gerar"][step]}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{step === 4 ? "Confira as informações. Você pode voltar a qualquer seção para fazer ajustes." : "Essas informações serão usadas para montar e calcular seu estudo automaticamente."}</p>
          </div>

          <div className="min-h-[480px] p-5 sm:p-8">
            {step === 0 && (
              <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
                <div className="sm:col-span-2"><Field label="Nome do projeto"><input className={inputClass} value={data.projectName} maxLength={160} onChange={(e) => { set("projectName", e.target.value); setErroEtapa(""); }} placeholder="Ex.: Nova unidade comercial" /></Field></div>
                <Field label="Empresa ou organização"><input className={inputClass} value={data.company} onChange={(e) => set("company", e.target.value)} /></Field>
                <Field label="Segmento"><select className={inputClass} value={data.segment} onChange={(e) => set("segment", e.target.value)}><option>Comércio e distribuição</option><option>Serviços</option><option>Indústria</option><option>Tecnologia</option><option>Alimentação</option></select></Field>
                <Field label="Cidade / Estado"><input className={inputClass} value={data.city} onChange={(e) => set("city", e.target.value)} /></Field>
                <Field label="Data prevista de início"><input type="date" className={inputClass} value={data.startDate} onChange={(e) => set("startDate", e.target.value)} /></Field>
                <div className="sm:col-span-2"><Field label="Qual é o tipo do projeto?"><div className="grid gap-3 sm:grid-cols-3">{["Novo negócio", "Expansão de operação", "Substituição de ativo"].map((x) => <Choice key={x} title={x} active={data.projectType === x} onClick={() => set("projectType", x)} />)}</div></Field></div>
              </div>
            )}
            {step === 1 && (
              <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
                <Field label="Investimento inicial" hint="Total necessário antes do início da operação"><MoneyInput value={data.investment} onChange={(v) => set("investment", v)} /></Field>
                <Field label="Horizonte da análise"><select className={inputClass} value={data.horizon} onChange={(e) => set("horizon", Number(e.target.value))}>{[3, 4, 5, 6, 8, 10].map((x) => <option key={x} value={x}>{x} anos</option>)}</select></Field>
                <div className="sm:col-span-2"><Field label="Como o projeto será financiado?"><div className="grid gap-3 sm:grid-cols-3">{["Capital próprio", "Financiamento", "Recursos mistos"].map((x) => <Choice key={x} title={x} active={data.funding === x} onClick={() => set("funding", x)} />)}</div></Field></div>
                <div className="sm:col-span-2"><Field label="O que está incluído no investimento?" hint="Selecione todas as alternativas aplicáveis"><div className="grid gap-3 sm:grid-cols-2">{["Equipamentos", "Reforma e infraestrutura", "Tecnologia e sistemas", "Estoque inicial", "Licenças e regularização", "Capital de giro inicial"].map((x) => <CheckOption key={x} label={x} active={data.investmentItems.includes(x)} toggle={() => toggle("investmentItems", x)} />)}</div></Field></div>
              </div>
            )}
            {step === 2 && (
              <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
                <Field label="Receita mensal estimada"><MoneyInput value={data.monthlyRevenue} onChange={(v) => set("monthlyRevenue", v)} /></Field>
                <Field label="Custos fixos mensais"><MoneyInput value={data.fixedCosts} onChange={(v) => set("fixedCosts", v)} /></Field>
                <Field label="Custos variáveis sobre a receita"><PercentInput value={data.variableRate} onChange={(v) => set("variableRate", v)} /></Field>
                <Field label="Pessoas na operação"><input type="number" min="0" className={`${inputClass} font-mono`} value={data.employees} onChange={(e) => set("employees", Number(e.target.value))} /></Field>
                <div className="sm:col-span-2"><Field label="Existe sazonalidade nas vendas?"><div className="grid gap-3 sm:grid-cols-3">{[["Baixa", "Variação menor que 10%"], ["Moderada", "Variação entre 10% e 25%"], ["Alta", "Variação acima de 25%"]].map(([a, b]) => <Choice key={a} title={a} text={b} active={data.seasonality === a} onClick={() => set("seasonality", a)} />)}</div></Field></div>
              </div>
            )}
            {step === 3 && (
              <div className="grid max-w-3xl gap-6 sm:grid-cols-3">
                <Field label="Taxa de desconto anual" hint="Taxa mínima de atratividade"><PercentInput value={data.discountRate} onChange={(v) => set("discountRate", v)} /></Field>
                <Field label="Impostos sobre receita"><PercentInput step="0.1" value={data.taxRate} onChange={(v) => set("taxRate", v)} /></Field>
                <Field label="Crescimento anual"><PercentInput value={data.annualGrowth} onChange={(v) => set("annualGrowth", v)} /></Field>
                <div className="sm:col-span-3"><Field label="O que é mais importante nesta análise?"><div className="grid gap-3 sm:grid-cols-2">{["Retorno do investimento", "Geração de caixa", "Prazo de recuperação", "Redução de riscos"].map((x) => <CheckOption key={x} label={x} active={data.priorities.includes(x)} toggle={() => toggle("priorities", x)} />)}</div></Field></div>
                <div className="sm:col-span-3"><CheckOption label="Confirmo que as informações representam as melhores estimativas disponíveis." active={data.acceptsTerms} toggle={() => set("acceptsTerms", !data.acceptsTerms)} /></div>
              </div>
            )}
            {step === 4 && <Review data={data} edit={irPara} />}
            {erroEtapa && <p role="alert" className="mt-6 text-sm font-semibold text-destructive">{erroEtapa}</p>}
          </div>

          <footer className="flex items-center justify-between border-t border-border px-5 py-5 sm:px-8">
            <button onClick={() => (step > 0 ? irPara(step - 1) : salvarESair())} disabled={ocupado} className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40"><ArrowLeft size={16} />{step === 0 ? "Cancelar" : "Voltar"}</button>
            <div className="hidden items-center gap-2 sm:flex">{steps.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? "w-7 bg-accent" : i < step ? "w-2 bg-accent/50" : "w-2 bg-secondary"}`} />)}</div>
            <button disabled={ocupado || (step >= 3 && !data.acceptsTerms)} onClick={next} className="flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-bold text-accent-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40">
              {ocupado ? "Salvando…" : step === 4 ? "Gerar resultado" : "Avançar"}{step === 4 ? <Sparkles size={16} /> : <ArrowRight size={16} />}
            </button>
          </footer>
        </section>
      </div>
    </main>
  );
}

function Review({ data, edit }: { data: StudyData; edit: (n: number) => void }) {
  const sections = [
    ["Identificação", 0, [["Projeto", data.projectName], ["Empresa", data.company], ["Segmento", data.segment], ["Início", formatarData(data.startDate)]]],
    ["Investimento", 1, [["Valor", money(data.investment)], ["Horizonte", `${data.horizon} anos`], ["Origem", data.funding], ["Itens", data.investmentItems.join(", ")]]],
    ["Operação", 2, [["Receita mensal", money(data.monthlyRevenue)], ["Custos fixos", money(data.fixedCosts)], ["Custos variáveis", `${data.variableRate}%`], ["Sazonalidade", data.seasonality]]],
    ["Critérios", 3, [["Taxa de desconto", `${data.discountRate}% a.a.`], ["Impostos", `${data.taxRate}%`], ["Crescimento", `${data.annualGrowth}% a.a.`], ["Prioridades", data.priorities.join(", ")]]],
  ] as [string, number, string[][]][];
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {sections.map(([title, n, rows]) => (
        <article key={title} className="rounded-2xl border border-border bg-background/35 p-5">
          <div className="mb-4 flex items-center justify-between"><h3 className="font-display text-xl font-bold">{title}</h3><button onClick={() => edit(n)} className="flex items-center gap-1.5 text-xs font-bold text-accent"><Pencil size={13} /> Editar</button></div>
          <dl className="space-y-3">{rows.map(([a, b]) => <div key={a} className="grid grid-cols-[110px_1fr] gap-3 border-t border-border pt-3 text-xs"><dt className="text-muted-foreground">{a}</dt><dd className="font-semibold leading-5">{b || "Não informado"}</dd></div>)}</dl>
        </article>
      ))}
    </div>
  );
}

// ── Resultado ────────────────────────────────────────────────────────────────
function Result({ data, meta, equipe, podeEditar, edit }: { data: StudyData; meta: Meta; equipe?: string | null; podeEditar: boolean; edit: () => void }) {
  const c = useMemo(() => calculate(data), [data]);
  const diag = diagnostico(data, c);
  const chart = c.flows.map((f, i) => ({ year: `Ano ${i + 1}`, fluxo: Math.round(f), acumulado: Math.round(-data.investment + c.flows.slice(0, i + 1).reduce((a, b) => a + b, 0)) }));
  const pie = [
    { name: "Custos fixos", value: c.fixed, color: "#1d6fa8" },
    { name: "Custos variáveis", value: c.variable, color: "#38bdf8" },
    { name: "Impostos", value: c.tax, color: "#f59e0b" },
    { name: "Caixa livre", value: Math.max(c.cash, 0), color: "#22c55e" },
  ];
  const paybackTexto = Number.isFinite(c.payback) ? `${c.payback.toFixed(1)} meses` : "Não recupera";
  const diffTma = c.roi - data.discountRate;

  function exportCsv() {
    const rows = [["Indicador", "Valor"], ["Projeto", data.projectName], ["Receita anual", c.revenue.toFixed(2)], ["EBITDA", c.ebitda.toFixed(2)], ["Margem EBITDA", `${c.margin.toFixed(1)}%`], ["Fluxo de caixa anual", c.cash.toFixed(2)], ["VPL", c.npv.toFixed(2)], ["ROI", `${c.roi.toFixed(1)}%`], ["Payback", paybackTexto]];
    const csv = "﻿" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "econograph-resultado.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div>
          {meta.status === "concluido"
            ? <div className="flex w-fit items-center gap-2 rounded-full bg-accent/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-accent"><CheckCircle2 size={13} /> Análise gerada com sucesso</div>
            : <div className="flex w-fit items-center gap-2 rounded-full bg-amber-400/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-amber-400"><AlertTriangle size={13} /> Rascunho — questionário ainda não concluído</div>}
          <h1 className="mt-4 font-display text-4xl font-bold sm:text-5xl">{data.projectName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{[data.company, data.segment, `horizonte de ${data.horizon} anos`, equipe ? `Equipe ${equipe}` : ""].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {podeEditar && <button onClick={edit} className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-bold"><Pencil size={15} /> Editar respostas</button>}
          <button onClick={exportCsv} className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-bold"><Download size={15} /> CSV</button>
          <button onClick={() => window.print()} className="flex items-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-accent-foreground"><Printer size={15} /> Exportar PDF</button>
        </div>
      </div>

      <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ResultCard label="Valor Presente Líquido" value={money(c.npv)} note={c.npv > 0 ? "Projeto gera valor" : "Revisar premissas"} good={c.npv > 0} />
        <ResultCard label="ROI anual" value={`${c.roi.toFixed(1)}%`} note={`${diffTma >= 0 ? "+" : ""}${diffTma.toFixed(1)} p.p. em relação à TMA`} good={diffTma > 0} />
        <ResultCard label="Payback estimado" value={paybackTexto} note={`Horizonte de ${data.horizon * 12} meses`} good={c.payback <= data.horizon * 12} />
        <ResultCard label="Margem EBITDA" value={`${c.margin.toFixed(1)}%`} note={c.margin > 15 ? "Margem saudável" : "Margem pressionada"} good={c.margin > 15} />
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_.6fr]">
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-start justify-between"><div><h2 className="font-display text-2xl font-bold">Fluxo de caixa projetado</h2><p className="mt-1 text-xs text-muted-foreground">Geração anual e saldo acumulado após o investimento</p></div><span className="font-mono text-xs text-accent">{data.annualGrowth}% a.a.</span></div>
          <div className="mt-6 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart}>
                <defs><linearGradient id="flow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22c55e" stopOpacity={0.35} /><stop offset="1" stopColor="#22c55e" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid stroke="#223a52" vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="year" stroke="#6b8aaa" fontSize={10} />
                <YAxis stroke="#6b8aaa" fontSize={10} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip contentStyle={{ background: "#0d2039", border: "1px solid #24415d", borderRadius: 12 }} formatter={(v) => money(Number(v))} />
                <Area type="monotone" dataKey="acumulado" name="Saldo acumulado" stroke="#22c55e" strokeWidth={2.5} fill="url(#flow)" />
                <Area type="monotone" dataKey="fluxo" name="Fluxo do ano" stroke="#38bdf8" strokeWidth={1.5} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <h2 className="font-display text-2xl font-bold">Composição anual</h2>
          <p className="mt-1 text-xs text-muted-foreground">Destino da receita projetada</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <RePieChart>
                <Pie data={pie} dataKey="value" innerRadius={58} outerRadius={82} paddingAngle={3}>{pie.map((x) => <Cell key={x.name} fill={x.color} />)}</Pie>
                <Tooltip contentStyle={{ background: "#0d2039", border: "1px solid #24415d", borderRadius: 12 }} formatter={(v) => money(Number(v))} />
              </RePieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-3">{pie.map((x) => <div key={x.name} className="flex items-center gap-2 text-[10px] text-muted-foreground"><i className="h-2 w-2 rounded-full" style={{ background: x.color }} />{x.name}</div>)}</div>
        </div>
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-[1fr_.7fr]">
        <div className={`rounded-2xl border p-6 ${diag.positivo ? "border-accent/20 bg-accent/[.04]" : "border-amber-400/25 bg-amber-400/[.04]"}`}>
          <div className="flex gap-4">
            <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${diag.positivo ? "bg-accent/10 text-accent" : "bg-amber-400/10 text-amber-400"}`}>{diag.positivo ? <Sparkles size={20} /> : <AlertTriangle size={20} />}</div>
            <div>
              <p className={`text-[10px] font-bold uppercase tracking-[.15em] ${diag.positivo ? "text-accent" : "text-amber-400"}`}>Diagnóstico automático</p>
              <h2 className="mt-2 font-display text-2xl font-bold">{diag.titulo}</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{diag.texto}</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6">
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-muted-foreground">Resumo operacional anual</p>
          <dl className="mt-4 space-y-3">{[["Receita", money(c.revenue)], ["Custos totais", money(c.fixed + c.variable)], ["EBITDA", money(c.ebitda)], ["Caixa líquido", money(c.cash)]].map(([a, b]) => <div key={a} className="flex justify-between border-b border-border pb-3 text-sm last:border-0"><dt className="text-muted-foreground">{a}</dt><dd className="font-mono font-bold">{b}</dd></div>)}</dl>
        </div>
      </section>
    </main>
  );
}

function ResultCard({ label, value, note, good }: { label: string; value: string; note: string; good: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-5">
      <i className={`absolute right-0 top-0 h-16 w-16 rounded-bl-full ${good ? "bg-accent/5" : "bg-amber-400/5"}`} />
      <p className="text-[10px] font-bold uppercase tracking-[.13em] text-muted-foreground">{label}</p>
      <p className="mt-3 font-mono text-2xl font-bold">{value}</p>
      <p className={`mt-2 text-xs font-bold ${good ? "text-accent" : "text-amber-400"}`}>{note}</p>
    </div>
  );
}

// ── Área logada ──────────────────────────────────────────────────────────────
function Shell({ usuario, onLogout }: { usuario: Usuario; onLogout: () => void }) {
  const professor = usuario.perfil === "professor";
  const [screen, setScreen] = useState<Screen>("home");

  const [estudos, setEstudos] = useState<Estudo<StudyData>[]>([]);
  const [equipes, setEquipes] = useState<EquipeResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroLista, setErroLista] = useState("");

  // Estudo aberto no momento
  const [data, setData] = useState<StudyData>(emptyStudy);
  const [meta, setMeta] = useState<Meta>({ id: null, versao: 1, status: "rascunho" });
  const [equipeAtual, setEquipeAtual] = useState<string | null>(null);
  const [wizardStep, setWizardStep] = useState(0);
  const [wizardKey, setWizardKey] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>({ tipo: "idle" });

  function sessaoExpirou(err: unknown) {
    if (err instanceof ApiError && err.status === 401) {
      onLogout();
      return true;
    }
    return false;
  }

  async function carregarLista() {
    setCarregando(true);
    setErroLista("");
    try {
      const { estudos } = await api.listarEstudos<StudyData>();
      setEstudos(estudos);
      if (professor) setEquipes((await api.equipesProfessor()).equipes);
    } catch (err) {
      if (!sessaoExpirou(err)) setErroLista(mensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    if (screen === "home") void carregarLista();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  function irPara(s: Screen) {
    setScreen(s);
    window.scrollTo(0, 0);
  }

  function abrirWizard(etapa: number) {
    setWizardStep(etapa);
    setWizardKey((k) => k + 1); // reinicia o questionário na etapa pedida
    setSaveState({ tipo: "idle" });
    irPara("wizard");
  }

  function novoEstudo() {
    setData(emptyStudy);
    setMeta({ id: null, versao: 1, status: "rascunho" });
    setEquipeAtual(usuario.equipe);
    abrirWizard(0);
  }

  function abrir(e: Estudo<StudyData>) {
    setData(normalizeStudy(e.dados));
    setMeta({ id: e.id, versao: e.versao, status: e.status });
    setEquipeAtual(e.equipe ?? null);
    if (e.status === "concluido" || professor) irPara("result");
    else abrirWizard(e.etapa);
  }

  // Cria o estudo na primeira vez e atualiza nas seguintes. A `versao`
  // impede que um integrante sobrescreva sem querer o que outro salvou.
  async function salvar(etapa: number, status: Status = meta.status): Promise<boolean> {
    setSaveState({ tipo: "salvando" });
    try {
      const input = { titulo: data.projectName.trim(), dados: data, etapa, status };
      const { estudo } = meta.id
        ? await api.atualizarEstudo<StudyData>(meta.id, { ...input, versao: meta.versao })
        : await api.criarEstudo<StudyData>(input);
      setMeta({ id: estudo.id, versao: estudo.versao, status: estudo.status });
      setSaveState({ tipo: "salvo", em: new Date() });
      return true;
    } catch (err) {
      if (sessaoExpirou(err)) return false;
      if (err instanceof ApiError && err.status === 409) setSaveState({ tipo: "conflito", msg: err.message });
      else setSaveState({ tipo: "erro", msg: `Não foi possível salvar: ${mensagemErro(err)}` });
      return false;
    }
  }

  async function finalizar() {
    if (await salvar(4, "concluido")) irPara("result");
  }

  // Depois de um conflito (409): descarta as alterações locais e carrega a
  // versão que outro integrante salvou.
  async function recarregarEstudo() {
    if (!meta.id) return;
    try {
      const { estudo } = await api.buscarEstudo<StudyData>(meta.id);
      setData(normalizeStudy(estudo.dados));
      setMeta({ id: estudo.id, versao: estudo.versao, status: estudo.status });
      setSaveState({ tipo: "idle" });
    } catch (err) {
      if (!sessaoExpirou(err)) setSaveState({ tipo: "erro", msg: mensagemErro(err) });
    }
  }

  async function sair() {
    try { await api.logout(); } catch { /* volta para o login mesmo assim */ }
    onLogout();
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Topbar usuario={usuario} screen={screen} irPara={irPara} novoEstudo={novoEstudo} sair={sair} />
      {screen === "home" && <Home usuario={usuario} estudos={estudos} carregando={carregando} erro={erroLista} equipes={equipes} start={novoEstudo} abrir={abrir} recarregar={carregarLista} />}
      {screen === "wizard" && !professor && (
        <Wizard key={wizardKey} data={data} setData={setData} initialStep={wizardStep} saveState={saveState} salvar={salvar} finalizar={finalizar} sair={() => irPara("home")} recarregar={recarregarEstudo} />
      )}
      {screen === "result" && <Result data={data} meta={meta} equipe={professor ? equipeAtual : null} podeEditar={!professor} edit={() => abrirWizard(4)} />}
      {screen === "tutor" && <TutorPage onSessaoExpirada={onLogout} />}
    </div>
  );
}

// ── Raiz ─────────────────────────────────────────────────────────────────────
// Ao abrir, pergunta ao servidor se já existe sessão (GET /api/me).
export default function App() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    api.me()
      .then(({ usuario }) => setUsuario(usuario))
      .catch(() => setUsuario(null))
      .finally(() => setCarregando(false));
  }, []);

  if (carregando) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-accent/30 border-t-accent" />
      </div>
    );
  }

  return usuario
    ? <Shell key={usuario.id} usuario={usuario} onLogout={() => setUsuario(null)} />
    : <LoginPage onLogin={setUsuario} />;
}
