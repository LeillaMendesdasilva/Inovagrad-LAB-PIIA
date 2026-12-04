// Cliente da API do EconoGraph para o frontend React.
// Pressupõe frontend e API na mesma origem (/api). Em desenvolvimento,
// o proxy do vite.config.ts encaminha /api para http://localhost:3000.

export type Usuario = {
  id: number;
  login: string;
  ra: string | null;
  perfil: "aluno" | "professor";
  equipeId: number | null;
  equipe: string | null;
};

export type Estudo<T = Record<string, unknown>> = {
  id: number;
  equipe_id: number;
  titulo: string;
  dados: T;
  etapa: number;
  status: "rascunho" | "concluido";
  versao: number;
  criado_em: string;
  atualizado_em: string;
  equipe?: string;
  atualizado_por_login?: string;
};

export type EquipeResumo = {
  id: number;
  nome: string;
  alunos: number;
  estudos: number;
  concluidos: number;
  ultima_atividade: string | null;
};

// RA: letra "a" seguida de 7 números (mesma regra do servidor e do banco).
export const RA_REGEX = /^a\d{7}$/;

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      data?.erro || "Não foi possível concluir a solicitação.",
      response.status,
    );
  }

  return data as T;
}

type EstudoInput<T> = {
  titulo: string;
  dados: T;
  etapa: number;
  status: "rascunho" | "concluido";
};

export const api = {
  equipes() {
    return request<{ equipes: string[] }>("/equipes");
  },

  loginAluno(ra: string, equipe: string) {
    return request<{ usuario: Usuario }>("/login", {
      method: "POST",
      body: JSON.stringify({ ra: ra.trim().toLowerCase(), equipe }),
    });
  },

  loginProfessor(login: string, senha: string) {
    return request<{ usuario: Usuario }>("/login", {
      method: "POST",
      body: JSON.stringify({ login, senha }),
    });
  },

  me() {
    return request<{ usuario: Usuario }>("/me");
  },

  logout() {
    return request<{ mensagem: string }>("/logout", { method: "POST" });
  },

  listarEstudos<T>() {
    return request<{ estudos: Estudo<T>[] }>("/estudos");
  },

  buscarEstudo<T>(id: number) {
    return request<{ estudo: Estudo<T> }>(`/estudos/${id}`);
  },

  criarEstudo<T>(input: EstudoInput<T>) {
    return request<{ estudo: Estudo<T> }>("/estudos", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  // Em caso de 409, outro integrante salvou antes: recarregue o estudo.
  atualizarEstudo<T>(id: number, input: EstudoInput<T> & { versao: number }) {
    return request<{ estudo: Estudo<T> }>(`/estudos/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },

  equipesProfessor() {
    return request<{ equipes: EquipeResumo[] }>("/professor/equipes");
  },

  // Tutor de IA (máx. 4000 caracteres por pergunta, 10 perguntas por minuto)
  perguntar(pergunta: string) {
    return request<{ resposta: string }>("/ask", {
      method: "POST",
      body: JSON.stringify({ pergunta }),
    });
  },

  // Últimas 50 conversas do usuário, da mais recente para a mais antiga
  historico() {
    return request<{ conversas: Conversa[] }>("/historico");
  },
};

export type Conversa = {
  id: number;
  pergunta: string;
  resposta: string | null;
  criado_em: string;
};
