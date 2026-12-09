import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { YieldField } from "@/features/sales/components/YieldField";

function Harness({ initial = 50 }: { initial?: number }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <YieldField value={value} defaultValue={50} onChange={setValue} />
      <output data-testid="valor">{value}</output>
    </>
  );
}

describe("YieldField", () => {
  it("mostra o padrão da propriedade e só abre o campo em Alterar", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /alterar/i }));
    const campo = screen.getByLabelText("Rendimento de carcaça");
    await user.clear(campo);
    await user.type(campo, "54");

    expect(screen.getByTestId("valor")).toHaveTextContent("54");
  });

  it("Usar o padrão devolve o valor da propriedade", async () => {
    const user = userEvent.setup();
    render(<Harness initial={54} />);

    expect(screen.getByLabelText("Rendimento de carcaça")).toHaveValue(54);
    await user.click(screen.getByRole("button", { name: "Usar o padrão" }));

    expect(screen.getByTestId("valor")).toHaveTextContent("50");
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  });
});
