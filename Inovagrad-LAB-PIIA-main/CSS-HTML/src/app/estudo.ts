// Modelo de dados do questionário do EconoGraph e os cálculos financeiros.
// O objeto StudyData inteiro é salvo na coluna `dados` (JSONB) da tabela `estudos`.

export type StudyData = {
  projectName: string;
  company: string;
  segment: string;
  city: string;
  startDate: string;
  projectType: string;
  investment: number;
  horizon: number;
  funding: string;
  investmentItems: string[];
  monthlyRevenue: number;
  fixedCosts: number;
  variableRate: number;
  employees: number;
  seasonality: string;
  discountRate: number;
  taxRate: number;
  annualGrowth: number;
  priorities: string[];
  acceptsTerms: boolean;
};

// Novo estudo começa em branco (o Figma usava um exemplo fictício preenchido).
export const emptyStudy: StudyData = {
  projectName: "",
  company: "",
  segment: "Comércio e distribuição",
  city: "",
  startDate: "",
  projectType: "",
  investment: 0,
  horizon: 5,
  funding: "",
  investmentItems: [],
  monthlyRevenue: 0,
  fixedCosts: 0,
  variableRate: 0,
  employees: 0,
  seasonality: "",
  discountRate: 0,
  taxRate: 0,
  annualGrowth: 0,
  priorities: [],
  acceptsTerms: false,
};

// Garante que dados vindos do banco tenham todos os campos (estudos antigos
// ou incompletos recebem os valores padrão).
export function normalizeStudy(dados: unknown): StudyData {
  const parcial = dados && typeof dados === "object" ? (dados as Partial<StudyData>) : {};
  return { ...emptyStudy, ...parcial };
}

export function money(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

export function formatarData(iso: string) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00` : iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR");
}

export type Calculo = ReturnType<typeof calculate>;

// Mesmas fórmulas do protótipo do Figma. Única mudança: payback passa a ser
// Infinity (não recupera) quando o caixa é zero ou negativo, em vez de 0.
export function calculate(data: StudyData) {
  const revenue = data.monthlyRevenue * 12;
  const variable = (revenue * data.variableRate) / 100;
  const fixed = data.fixedCosts * 12;
  const ebitda = revenue - variable - fixed;
  const tax = (revenue * data.taxRate) / 100;
  const cash = ebitda - tax;
  const flows = Array.from({ length: data.horizon }, (_, i) => cash * Math.pow(1 + data.annualGrowth / 100, i));
  const npv = flows.reduce((a, f, i) => a + f / Math.pow(1 + data.discountRate / 100, i + 1), -data.investment);
  const payback = cash > 0 ? (data.investment / cash) * 12 : Infinity;
  const roi = data.investment > 0 ? (cash / data.investment) * 100 : 0;
  return { revenue, variable, fixed, ebitda, tax, cash, flows, npv, payback, roi, margin: revenue ? (ebitda / revenue) * 100 : 0 };
}

// No Figma o diagnóstico era um texto fixo ("viabilidade positiva").
// Aqui ele depende dos números calculados.
export function diagnostico(data: StudyData, c: Calculo) {
  const recupera = Number.isFinite(c.payback) && c.payback <= data.horizon * 12;
  const acimaTma = c.roi > data.discountRate;

  if (c.npv > 0 && recupera) {
    return {
      positivo: true,
      titulo: "O projeto apresenta viabilidade econômica positiva.",
      texto:
        (acimaTma
          ? "O retorno anual supera a taxa mínima de atratividade e o investimento é recuperado dentro do horizonte analisado. "
          : "O VPL é positivo e o investimento é recuperado dentro do horizonte, embora o ROI anual esteja abaixo da taxa mínima de atratividade. ") +
        `O principal ponto de atenção é acompanhar a realização da receita mensal de ${money(data.monthlyRevenue)}.`,
    };
  }

  const motivos: string[] = [];
  if (c.cash <= 0) motivos.push("a operação não gera caixa positivo com as receitas e custos informados");
  else if (!recupera) motivos.push(`o investimento não é recuperado dentro de ${data.horizon} anos`);
  if (c.npv <= 0) motivos.push("o Valor Presente Líquido é negativo na taxa de desconto escolhida");

  return {
    positivo: false,
    titulo: "O projeto não apresenta viabilidade econômica com as premissas atuais.",
    texto: `Pontos críticos: ${motivos.join("; ")}. Revise receitas, custos ou o valor do investimento.`,
  };
}
