import { describe, it, expect } from "vitest";
import {
  getMissingModifierGroups,
  calculateModifiersExtra,
  type ModifierSelectionsMap,
} from "@/components/restaurant/OrderStep2";
import type { ModifierGroup, ModifierOption } from "@/types/database";

const saborGroup: ModifierGroup & { options: ModifierOption[] } = {
  id: "grp-sabor",
  name: "Sabor de Helado",
  public_name: "Elige tu sabor",
  price_logic: "sum",
  min_selection: 1,
  max_selection: 1,
  options: [
    { id: "opt-fresa", group_id: "grp-sabor", name: "Fresa", price_extra: 0 },
    { id: "opt-pistacho", group_id: "grp-sabor", name: "Pistacho", price_extra: 1000 },
  ],
};

const toppingGroup: ModifierGroup & { options: ModifierOption[] } = {
  id: "grp-toppings",
  name: "Toppings",
  public_name: null,
  price_logic: "sum",
  min_selection: 0,
  max_selection: 2,
  options: [
    { id: "opt-chispas", group_id: "grp-toppings", name: "Chispas", price_extra: 1500 },
    { id: "opt-lecherita", group_id: "grp-toppings", name: "Lecherita", price_extra: 2000 },
  ],
};

describe("POS Modifier Validation (OrderStep2)", () => {
  it("flags required modifier group when min_selection is not met", () => {
    const emptySelections: ModifierSelectionsMap = {};
    const missing = getMissingModifierGroups([saborGroup, toppingGroup], emptySelections);

    expect(missing).toHaveLength(1);
    expect(missing[0].id).toBe("grp-sabor");
  });

  it("clears validation once required flavor is selected and calculates multi-selection extras", () => {
    const validSelections: ModifierSelectionsMap = {
      "grp-sabor": [
        {
          group_id: "grp-sabor",
          group_name: "Sabor de Helado",
          option_id: "opt-pistacho",
          option_name: "Pistacho",
          price_extra: 1000,
        },
      ],
      "grp-toppings": [
        {
          group_id: "grp-toppings",
          group_name: "Toppings",
          option_id: "opt-chispas",
          option_name: "Chispas",
          price_extra: 1500,
        },
        {
          group_id: "grp-toppings",
          group_name: "Toppings",
          option_id: "opt-lecherita",
          option_name: "Lecherita",
          price_extra: 2000,
        },
      ],
    };

    expect(getMissingModifierGroups([saborGroup, toppingGroup], validSelections)).toEqual([]);
    expect(calculateModifiersExtra([saborGroup, toppingGroup], validSelections)).toBe(4500);
  });

  it("respects max and average price logic on multi-select groups", () => {
    const maxGroup = { ...toppingGroup, price_logic: "max" as const };
    const avgGroup = { ...toppingGroup, price_logic: "average" as const };
    const selections: ModifierSelectionsMap = {
      "grp-toppings": [
        {
          group_id: "grp-toppings",
          group_name: "Toppings",
          option_id: "opt-chispas",
          option_name: "Chispas",
          price_extra: 1500,
        },
        {
          group_id: "grp-toppings",
          group_name: "Toppings",
          option_id: "opt-lecherita",
          option_name: "Lecherita",
          price_extra: 2000,
        },
      ],
    };

    expect(calculateModifiersExtra([maxGroup], selections)).toBe(2000);
    expect(calculateModifiersExtra([avgGroup], selections)).toBe(1750);
  });
});
