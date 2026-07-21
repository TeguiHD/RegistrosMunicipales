import type { AnchorHTMLAttributes, ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlatformShell } from "./platform-shell";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    children: ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-theme");
  document.cookie = "iquique-theme=; Path=/; Max-Age=0";
  document.head
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.remove());
});

describe("PlatformShell", () => {
  it("marca la ruta activa y cambia tema, cookie y chrome en conjunto", () => {
    const lightMeta = document.createElement("meta");
    lightMeta.name = "theme-color";
    lightMeta.media = "(prefers-color-scheme: light)";
    document.head.append(lightMeta);

    render(
      <PlatformShell initialTheme="system">
        <p>Contenido</p>
      </PlatformShell>,
    );

    expect(
      screen
        .getAllByRole("link", { name: /Monitor/ })[0]
        ?.getAttribute("aria-current"),
    ).toBe("page");
    fireEvent.click(screen.getByRole("button", { name: /Tema del sistema/ }));

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.cookie).toContain("iquique-theme=light");
    expect(lightMeta.content).toBe("#F8F8F6");
  });

  it("sincroniza el chrome con el esquema del sistema aun si existe un solo meta", () => {
    const listeners = new Set<() => void>();
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: (_event: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_event: string, listener: () => void) =>
        listeners.delete(listener),
    }));
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);

    render(
      <PlatformShell initialTheme="dark">
        <p>Contenido</p>
      </PlatformShell>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Tema oscuro/ }));

    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(meta.content).toBe("#131110");
    expect(listeners.size).toBe(1);
  });
});
