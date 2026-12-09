import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { obterResumo } from "@/features/dashboard/api";
import { listarRegistros } from "@/features/herd/api";
import { cotacaoDeReferencia } from "@/features/market/api";
import { alterarPagamento } from "@/features/costs/api";
import { renderRoute } from "@/test/renderRoute";

const base = "/fazenda/baixada";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-20T09:00:00"));
});
afterEach(() => {
  vi.useRealTimers();
});

async function abrirResumo() {
  const view = renderRoute(`${base}/resumo`);
  await screen.findByRole("heading", { level: 1, name: "Bom dia, João." });
  return view;
}

describe("Resumo da propriedade: dados da API (RF30)", () => {
  it("busca o resumo e os registros da propriedade ativa", async () => {
    await abrirResumo();

    expect(obterResumo).toHaveBeenCalledWith("baixada");
    expect(listarRegistros).toHaveBeenCalledWith("baixada");
    expect(screen.getByText("Sexta-feira, 20 de novembro")).toBeInTheDocument();
  });

  it("mostra cabeças em estoque, custo acumulado, custos do mês e margem", async () => {
    await abrirResumo();
    const indicadores = screen.getByRole("region", { name: "Indicadores principais" });

    expect(indicadores).toHaveTextContent("Cabeças em estoque54");
    expect(indicadores).toHaveTextContent("em 3 lotes e animais com saldo");
    expect(indicadores).toHaveTextContent("Custo acumuladoR$ 122.372,48");
    expect(indicadores).toHaveTextContent("Custos do mêsR$ 2.184,70");
    expect(indicadores).toHaveTextContent("lançados em novembro · 1 lançamento");
    expect(indicadores).toHaveTextContent("Margem líquida das vendas+R$ 61.608,57");
    // RN23: há lote que vendeu e ainda tem saldo.
    expect(within(indicadores).getByText("parcial")).toBeInTheDocument();
  });

  it("sem vendas, a margem fica vazia", async () => {
    vi.mocked(obterResumo).mockResolvedValueOnce({
      ...(await vi.mocked(obterResumo).getMockImplementation()!("baixada")),
      margem_liquida: null,
      margem_parcial: false,
    });
    await abrirResumo();

    expect(screen.getByRole("region", { name: "Indicadores principais" })).toHaveTextContent(
      "Margem líquida das vendas—sem vendas ainda",
    );
  });

  it("lotes por status levam ao Rebanho já filtrado", async () => {
    const { user, router, pathname } = await abrirResumo();

    for (const status of ["Em produção", "Pronto para venda", "Parcialmente vendido", "Vendido", "Encerrado"]) {
      expect(
        screen.getByRole("link", { name: `1 registro em ${status}. Ver no Rebanho` }),
      ).toBeInTheDocument();
    }

    await user.click(
      screen.getByRole("link", { name: "1 registro em Parcialmente vendido. Ver no Rebanho" }),
    );

    expect(pathname()).toBe(`${base}/rebanho`);
    expect(new URLSearchParams(router.state.location.search).get("status")).toBe(
      "Parcialmente vendido",
    );
  });

  it("custo por categoria vem do resumo, sem a aquisição", async () => {
    await abrirResumo();

    const donut = screen.getByRole("img", { name: /em custos confirmados, por categoria/ });
    const painel = donut.closest("section")!;
    const [categoria] = (await vi.mocked(obterResumo).mock.results[0].value).custos_por_categoria;
    expect(painel).toHaveTextContent(categoria.categoria);
    expect(painel).not.toHaveTextContent("Aquisição");
  });

  it("sem lotes, convida a cadastrar o primeiro", async () => {
    vi.mocked(listarRegistros).mockResolvedValueOnce([]);
    const { user, pathname } = renderRoute(`${base}/resumo`);

    await user.click(await screen.findByRole("button", { name: "Cadastrar lote" }));

    expect(pathname()).toBe(`${base}/rebanho/novo`);
  });

  it("falha ao carregar mostra o erro e tenta de novo", async () => {
    vi.mocked(obterResumo).mockRejectedValueOnce(new Error("rede"));
    const { user } = renderRoute(`${base}/resumo`);

    await user.click(await screen.findByRole("button", { name: /tentar de novo/i }));

    expect(await screen.findByRole("heading", { level: 1, name: "Bom dia, João." })).toBeInTheDocument();
    expect(obterResumo).toHaveBeenCalledTimes(2);
  });

  it("a saudação acompanha a hora", async () => {
    vi.setSystemTime(new Date("2026-11-20T19:30:00"));
    renderRoute(`${base}/resumo`);

    expect(await screen.findByRole("heading", { level: 1, name: "Boa noite, João." })).toBeInTheDocument();
  });
});

describe("Resumo: cotação de referência (pacote 8)", () => {
  it("mostra a cotação e o aviso de desatualizada", async () => {
    await abrirResumo();

    expect(screen.getByText("Pode estar desatualizada")).toBeInTheDocument();
    expect(screen.getByText(/registrada em 06\/11, há 14 dias · Escritório local/)).toBeInTheDocument();
  });

  it("cada lote diz, em frase, se vender hoje cobre o custo (RN28)", async () => {
    await abrirResumo();

    const safra = await screen.findByRole("link", { name: /^Lote Safra 24/ });
    expect(safra).toHaveTextContent("Vender hoje cobre o custo");
    expect(safra).toHaveTextContent(/Sobram R\$ [\d.,]+ por arroba acima do equilíbrio de R\$ [\d.,]+/);
  });

  it("lote com cotação abaixo do equilíbrio aparece em Hoje na fazenda", async () => {
    await abrirResumo();

    const hoje = screen.getByRole("region", { name: "Hoje na fazenda" });
    const aviso = within(hoje).getByText(/^Vender hoje dá prejuízo em \d+ lotes?$/).closest("li")!;
    expect(within(aviso).getByRole("link", { name: "Ver os lotes" })).toHaveAttribute("href", "#seus-lotes");
    const lotes = screen.getByRole("region", { name: "Seus lotes" });
    const comPrejuizo = within(lotes)
      .getAllByRole("link")
      .filter((link) => link.textContent?.includes("Vender hoje dá prejuízo"));
    expect(comPrejuizo.length).toBeGreaterThan(0);
    expect(comPrejuizo[0]).toHaveTextContent(/O (lote|animal) precisa de R\$ [\d.,]+ por arroba; a cotação está R\$ [\d.,]+ abaixo\./);
    // O nome do lote com prejuízo aparece no aviso.
    expect(aviso).toHaveTextContent(comPrejuizo[0].textContent!.split(/\d+ cabeça/)[0]);
  });

  it("sem cotação, não há comparativo e o cartão convida a registrar", async () => {
    vi.mocked(cotacaoDeReferencia).mockResolvedValueOnce({
      praca: "Minas Gerais",
      cotacao: null,
      dias: null,
      desatualizada: false,
    });
    await abrirResumo();

    expect(await screen.findByText(/Nenhuma cotação de Minas Gerais registrada/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Lote Safra 24/ })).toHaveTextContent(
      "Registre a cotação para comparar com o preço de hoje.",
    );
    const hoje = screen.getByRole("region", { name: "Hoje na fazenda" });
    expect(within(hoje).getByText("Registre a cotação da arroba")).toBeInTheDocument();
    expect(within(hoje).getByRole("link", { name: "Registrar cotação" })).toHaveAttribute(
      "href",
      `${base}/mercado?acao=registrar`,
    );
  });
});

describe("Resumo: partes de outros pacotes ficam ocultas", () => {
  it("sem evolução mensal; o atalho do simulador (A10) aparece", async () => {
    await abrirResumo();

    expect(screen.queryByRole("heading", { name: "Evolução do custo mensal" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /simular venda/i })).toHaveAttribute("href", `${base}/vendas?aba=simulador`);
  });

  it("“Como calculamos” explica o custo por cabeça com o exemplo de 10 animais", async () => {
    const { user } = await abrirResumo();

    await user.click(screen.getByRole("button", { name: "Como calculamos a margem" }));

    const ajuda = await screen.findByRole("dialog", { name: "Como calculamos" });
    expect(ajuda).toHaveTextContent("Um lote de 10 cabeças gastou R$ 5.000,00");
    expect(ajuda).toHaveTextContent("R$ 600,00 por cabeça");
  });
});

describe("Resumo: gastos previstos (A6: RF14, RN11)", () => {
  it("avisa o previsto que chegou à data e lista os dos próximos 30 dias", async () => {
    const { user } = await abrirResumo();

    const aviso = screen.getByText("Tem gasto previsto esperando você").closest("li")!;
    expect(aviso).toHaveTextContent("Confira se aconteceu e informe o valor final.");
    const previstos = screen.getByRole("heading", { name: "Gastos previstos" }).closest("section")!;
    expect(previstos).toHaveTextContent("15/12Manutenção do curralSanidade · Lote Bezerros SulR$ 850,00");
    expect(previstos).not.toHaveTextContent("Ração mensal");
    expect(within(previstos).getByText("Total previsto").parentElement).toHaveTextContent("R$ 850,00");

    await user.click(within(aviso as HTMLElement).getByRole("link", { name: /revisar gastos previstos/i }));
    expect(await screen.findByRole("tab", { name: /a confirmar/i })).toHaveAttribute("aria-selected", "true");
  });

  it("sem previsto a confirmar, o aviso não aparece", async () => {
    const resumo = await vi.mocked(obterResumo).getMockImplementation()!("baixada");
    vi.mocked(obterResumo).mockResolvedValueOnce({ ...resumo, previstos: [] });
    await abrirResumo();

    expect(screen.queryByText(/esperando você/)).not.toBeInTheDocument();
    expect(screen.getByText("Nenhum gasto previsto para os próximos 30 dias.")).toBeInTheDocument();
  });
});

describe("Resumo: próximos vencimentos (A2: RF15, RN13)", () => {
  it("lista os a pagar dentro dos dias de aviso, com o vencido em destaque", async () => {
    await abrirResumo();
    const vencimentos = screen.getByRole("region", { name: "Hoje na fazenda" });

    expect(vencimentos).toHaveTextContent("Contas que vencem em até 7 dias");
    expect(vencimentos).toHaveTextContent("Vacina contra clostridiose · Lote Safra 24");
    expect(vencimentos).toHaveTextContent("Vencida em 18/11, há 2 dias · R$ 786,45");
    expect(vencimentos).toHaveTextContent("Vence em 25/11 · R$ 2.150,00");
  });

  it("marcar como pago grava na API com a data de hoje e recarrega o Resumo", async () => {
    const { user } = await abrirResumo();
    const vencimentos = screen.getByRole("region", { name: "Hoje na fazenda" });

    await user.click(within(vencimentos).getAllByRole("button", { name: "Marcar como pago" })[0]);

    expect(alterarPagamento).toHaveBeenCalledWith("baixada", 13, {
      situacao: "pago",
      data_pagamento: "2026-11-20",
    });
    expect(await screen.findByText("Conta marcada como paga. O custo acumulado não mudou.")).toBeInTheDocument();
    expect(obterResumo).toHaveBeenCalledTimes(2);
  });

  it("sem contas no prazo, avisa com os dias da propriedade", async () => {
    vi.mocked(obterResumo).mockResolvedValueOnce({
      ...(await vi.mocked(obterResumo).getMockImplementation()!("baixada")),
      dias_de_aviso: 10,
      vencimentos: [],
    });
    await abrirResumo();

    expect(screen.getByText("Nenhuma conta vence nos próximos 10 dias.")).toBeInTheDocument();
  });
});
