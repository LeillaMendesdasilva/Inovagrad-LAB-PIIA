// Aba "Tutor IA": chat com o tutor socrático (POST /api/ask).
import { useEffect, useRef, useState } from "react";
import { BarChart2, Bot, FileText, Send, Sparkles, TrendingUp, User } from "lucide-react";
import { api, ApiError } from "../lib/api";

type Message = { id: number; role: "user" | "assistant"; text: string; isTyping?: boolean; isError?: boolean };

const TAMANHO_MAX_PERGUNTA = 4000;

const BOAS_VINDAS =
  "Olá! Sou o tutor do EconoGraph. Faça sua pergunta sobre VPL, TIR, payback, fluxo de caixa ou o seu projeto: " +
  "vou te orientar a chegar na resposta, passo a passo.";

const suggestions = [
  { icon: TrendingUp, text: "O que é TIR e como calcular?" },
  { icon: BarChart2, text: "Como interpretar o VPL negativo?" },
  { icon: FileText, text: "Como montar um fluxo de caixa projetado?" },
  { icon: Sparkles, text: "Qual a diferença entre payback simples e descontado?" },
];

let msgId = 0;

function Bubble({ msg }: { msg: Message }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${isUser ? "bg-primary/30 text-sky-300" : "bg-accent/15 text-accent"}`}>
        {isUser ? <User size={15} /> : <Bot size={15} />}
      </div>
      <div
        className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
          isUser ? "rounded-tr-sm bg-primary/25" : `rounded-tl-sm border border-border bg-background/40 ${msg.isError ? "text-destructive" : ""}`
        }`}
      >
        {msg.isTyping ? (
          <span className="flex h-5 items-center gap-1" aria-label="Pensando">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-accent" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </span>
        ) : (
          msg.text
        )}
      </div>
    </div>
  );
}

export function TutorPage({ onSessaoExpirada }: { onSessaoExpirada: () => void }) {
  const [messages, setMessages] = useState<Message[]>([{ id: ++msgId, role: "assistant", text: BOAS_VINDAS }]);
  const [input, setInput] = useState("");
  const [enviando, setEnviando] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Conversas anteriores (a API devolve da mais recente para a mais antiga).
  useEffect(() => {
    let ativo = true;
    api
      .historico()
      .then(({ conversas }) => {
        if (!ativo || !conversas.length) return;
        const anteriores: Message[] = [];
        for (const c of [...conversas].reverse()) {
          anteriores.push({ id: ++msgId, role: "user", text: c.pergunta });
          if (c.resposta) anteriores.push({ id: ++msgId, role: "assistant", text: c.resposta });
        }
        setMessages((prev) => [prev[0], ...anteriores, ...prev.slice(1)]);
      })
      .catch(() => { /* histórico é opcional */ });
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend() {
    const text = input.trim();
    if (!text || enviando) return;

    const typingId = ++msgId;
    setMessages((prev) => [...prev, { id: ++msgId, role: "user", text }, { id: typingId, role: "assistant", text: "", isTyping: true }]);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setEnviando(true);

    try {
      const { resposta } = await api.perguntar(text);
      setMessages((prev) => prev.map((m) => (m.id === typingId ? { ...m, isTyping: false, text: resposta } : m)));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessaoExpirada();
        return;
      }
      const texto = err instanceof ApiError ? err.message : "Erro de conexão com o servidor.";
      setMessages((prev) => prev.map((m) => (m.id === typingId ? { ...m, isTyping: false, isError: true, text: texto } : m)));
    } finally {
      setEnviando(false);
      textareaRef.current?.focus();
    }
  }

  return (
    <main className="mx-auto flex h-[calc(100vh-4rem)] max-w-4xl flex-col px-4 py-6 sm:px-6">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {messages.length === 1 && (
            <div className="mb-6 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent/10 text-accent"><Sparkles size={24} /></span>
              <h1 className="mt-4 font-display text-3xl font-bold">Tutor de viabilidade econômica</h1>
              <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
                O tutor orienta o raciocínio em vez de entregar a resposta pronta.
              </p>
              <div className="mt-6 grid gap-3 text-left sm:grid-cols-2">
                {suggestions.map(({ icon: Icon, text }) => (
                  <button
                    key={text}
                    onClick={() => { setInput(text); textareaRef.current?.focus(); }}
                    className="flex items-center gap-3 rounded-xl border border-border bg-input-background p-4 text-sm text-muted-foreground transition hover:border-accent/40 hover:text-foreground"
                  >
                    <Icon size={16} className="shrink-0 text-accent" /> {text}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => <Bubble key={m.id} msg={m} />)}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-border p-4">
          <div className="flex items-end gap-3 rounded-xl border border-border bg-input-background px-4 py-3 focus-within:border-accent/50">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              maxLength={TAMANHO_MAX_PERGUNTA}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
              }}
              placeholder="Faça uma pergunta sobre análise econômica…"
              aria-label="Sua pergunta"
              className="max-h-40 flex-1 resize-none bg-transparent text-sm leading-6 outline-none placeholder:text-muted-foreground/50"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || enviando}
              aria-label="Enviar pergunta"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
            >
              {enviando ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-foreground/30 border-t-accent-foreground" /> : <Send size={16} />}
            </button>
          </div>
          <p className="mt-2 text-center text-[10px] text-muted-foreground/60">Enter para enviar · Shift+Enter para nova linha</p>
        </div>
      </div>
    </main>
  );
}
