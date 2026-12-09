import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import AcquisitionCostField from "@/features/herd/components/AcquisitionCostField";

function Harness({ onInvalid = () => {} }: { onInvalid?: (invalid: boolean) => void }) {
  const [total, setTotal] = useState("");
  return (
    <>
      <AcquisitionCostField value={total} onChange={setTotal} onInvalidChange={onInvalid} />
      <output data-testid="total">{total}</output>
    </>
  );
}

describe("AcquisitionCostField", () => {
  it("por padrão o produtor digita o valor total", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(screen.getByLabelText("Custo de aquisição (opcional)"), "41.800,00");

    expect(screen.getByTestId("total")).toHaveTextContent("41.800,00");
  });

  it("no preço por arroba o total é o preço vezes as arrobas", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("radio", { name: "Preço por arroba" }));
    await user.type(screen.getByLabelText("Preço por arroba"), "320,50");
    await user.type(screen.getByLabelText("Total de arrobas"), "100");

    expect(screen.getByTestId("total")).toHaveTextContent("32.050,00");
    expect(screen.getByText(/R\$ 32\.050,00/)).toBeInTheDocument();
  });

  it("avisa quando a conta por arroba está pela metade", async () => {
    const user = userEvent.setup();
    const onInvalid = vi.fn();
    render(<Harness onInvalid={onInvalid} />);

    await user.click(screen.getByRole("radio", { name: "Preço por arroba" }));
    await user.type(screen.getByLabelText("Preço por arroba"), "320");

    expect(screen.getByTestId("total")).toBeEmptyDOMElement();
    expect(onInvalid).toHaveBeenLastCalledWith(true);

    await user.type(screen.getByLabelText("Total de arrobas"), "10");
    expect(onInvalid).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId("total")).toHaveTextContent("3.200,00");
  });
});
