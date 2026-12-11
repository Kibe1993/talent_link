import { describe, it, expect } from "vitest";
import { isValidElement, type ReactNode } from "react";
import { RequiredLabel } from "@/components/ui/required-label";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const cssPath = resolve(__dirname, "../../components/ui/required-label.module.css");
const cssContent = readFileSync(cssPath, "utf-8");

const inputPath = resolve(__dirname, "../../components/ui/input.tsx");
const inputContent = readFileSync(inputPath, "utf-8");

type ReactElement = {
  type: unknown;
  props: { children?: ReactNode; className?: string; htmlFor?: string };
};

function asElement(node: ReactNode): ReactElement | null {
  if (isValidElement(node)) {
    return node as unknown as ReactElement;
  }
  return null;
}

function findChild(node: ReactNode, predicate: (el: ReactElement) => boolean): ReactElement | null {
  const el = asElement(node);
  if (el && predicate(el)) return el;
  if (el && el.props.children) {
    const children = Array.isArray(el.props.children) ? el.props.children : [el.props.children];
    for (const child of children) {
      const found = findChild(child, predicate);
      if (found) return found;
    }
  }
  return null;
}

describe("RequiredLabel — DFX", () => {
  it("renders a span with '*' when required=true", () => {
    const el = RequiredLabel({ label: "Full name", required: true });
    const asterisk = findChild(el, (e) => e.type === "span");
    expect(asterisk).not.toBeNull();
    expect(asterisk?.props.children).toBe("*");
  });

  it("renders no span when required=false (default)", () => {
    const el = RequiredLabel({ label: "Town" });
    const asterisk = findChild(el, (e) => e.type === "span");
    expect(asterisk).toBeNull();
  });

  it("uses --color-danger for the required asterisk, not --color-accent", () => {
    expect(cssContent).toContain("--color-danger");
    expect(cssContent).not.toContain("--color-accent");
  });

  it("propagates htmlFor to the label element", () => {
    const el = RequiredLabel({ label: "Foo", required: true, htmlFor: "bar" });
    const labelEl = asElement(el);
    expect(labelEl?.props.htmlFor).toBe("bar");
  });

  it("Input component reuses RequiredLabel for consistent asterisk styling", () => {
    expect(inputContent).toContain("RequiredLabel");
  });
});