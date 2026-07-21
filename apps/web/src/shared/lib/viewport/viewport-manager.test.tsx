/// <reference lib="dom" />

import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ViewportManager } from "./viewport-manager";

class MockVisualViewport extends EventTarget {
  height = 800;
  offsetTop = 0;
  offsetLeft = 0;
  pageTop = 0;
  pageLeft = 0;
  scale = 1;
  width = 390;

  emit(type: "resize" | "scroll") {
    this.dispatchEvent(new Event(type));
  }
}

type RafQueue = Map<number, FrameRequestCallback>;

let rafQueue: RafQueue;
let nextRafId: number;
let visualViewport: MockVisualViewport | undefined;
let reducedMotion = false;

function setWindowHeight(height: number) {
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: height,
  });
  Object.defineProperty(document.documentElement, "clientHeight", {
    configurable: true,
    value: height,
  });
}

function installVisualViewport(height = 800, offsetTop = 0) {
  visualViewport = new MockVisualViewport();
  visualViewport.height = height;
  visualViewport.offsetTop = offsetTop;
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: visualViewport,
  });
  return visualViewport;
}

function removeVisualViewport() {
  visualViewport = undefined;
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: undefined,
  });
}

function flushAnimationFrame() {
  const callbacks = [...rafQueue.values()];
  rafQueue.clear();
  act(() => {
    for (const callback of callbacks) callback(performance.now());
  });
}

function flushAllAnimationFrames() {
  let guard = 0;
  while (rafQueue.size > 0 && guard < 10) {
    flushAnimationFrame();
    guard += 1;
  }
}

function rootMetric(name: string) {
  return document.documentElement.style.getPropertyValue(name);
}

beforeEach(() => {
  rafQueue = new Map();
  nextRafId = 1;
  reducedMotion = false;

  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const id = nextRafId++;
    rafQueue.set(id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    rafQueue.delete(id);
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(prefers-reduced-motion: reduce)" && reducedMotion,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));

  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
    writable: true,
  });
  setWindowHeight(800);
  installVisualViewport();
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-keyboard-open");
  document.documentElement.style.removeProperty("--visual-viewport-height");
  document.documentElement.style.removeProperty("--visual-viewport-offset-top");
  document.documentElement.style.removeProperty("--keyboard-inset");
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ViewportManager", () => {
  it("publica las métricas del VisualViewport sin marcar un teclado por zoom o falta de foco", () => {
    const viewport = installVisualViewport(620.5, 18.25);
    render(<ViewportManager />);
    flushAllAnimationFrames();

    expect(rootMetric("--visual-viewport-height")).toBe("620.5px");
    expect(rootMetric("--visual-viewport-offset-top")).toBe("18.25px");
    expect(rootMetric("--keyboard-inset")).toBe("0px");
    expect(document.documentElement.hasAttribute("data-keyboard-open")).toBe(
      false,
    );

    viewport.scale = 1.5;
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    fireEvent.focusIn(input);
    viewport.emit("resize");
    flushAllAnimationFrames();

    expect(rootMetric("--keyboard-inset")).toBe("0px");
    expect(document.documentElement.hasAttribute("data-keyboard-open")).toBe(
      false,
    );
  });

  it("expone el inset y data-keyboard-open sólo con un campo editable y un inset significativo", () => {
    const viewport = installVisualViewport(500, 20);
    render(<ViewportManager />);
    flushAllAnimationFrames();

    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    fireEvent.focusIn(input);
    viewport.emit("resize");
    flushAllAnimationFrames();

    expect(rootMetric("--keyboard-inset")).toBe("280px");
    expect(document.documentElement.dataset.keyboardOpen).toBe("true");

    viewport.height = 750;
    viewport.offsetTop = 0;
    viewport.emit("resize");
    flushAllAnimationFrames();
    expect(rootMetric("--keyboard-inset")).toBe("0px");
    expect(document.documentElement.hasAttribute("data-keyboard-open")).toBe(
      false,
    );

    input.blur();
    fireEvent.focusOut(input);
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    fireEvent.focusIn(button);
    viewport.emit("resize");
    flushAllAnimationFrames();

    expect(rootMetric("--keyboard-inset")).toBe("0px");
    expect(document.documentElement.hasAttribute("data-keyboard-open")).toBe(
      false,
    );
  });

  it.each([
    ["textarea", () => document.createElement("textarea")],
    ["select", () => document.createElement("select")],
    [
      "contenteditable",
      () => {
        const element = document.createElement("div");
        element.setAttribute("contenteditable", "true");
        element.tabIndex = 0;
        return element;
      },
    ],
  ])("reconoce %s como campo editable", (_name, createElement) => {
    const viewport = installVisualViewport(500, 0);
    render(<ViewportManager />);
    flushAllAnimationFrames();

    const element = createElement();
    document.body.append(element);
    element.focus();
    fireEvent.focusIn(element);
    viewport.emit("resize");
    flushAllAnimationFrames();

    expect(document.documentElement.dataset.keyboardOpen).toBe("true");
    expect(rootMetric("--keyboard-inset")).toBe("300px");
  });

  it("agrupa ráfagas de resize/scroll/orientationchange en una medición por frame", () => {
    const viewport = installVisualViewport(760, 0);
    render(<ViewportManager />);
    flushAllAnimationFrames();

    const setProperty = vi.spyOn(document.documentElement.style, "setProperty");
    viewport.height = 700;
    viewport.offsetTop = 10;
    viewport.emit("resize");
    viewport.emit("scroll");
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("orientationchange"));

    expect(setProperty).not.toHaveBeenCalled();
    flushAnimationFrame();
    expect(setProperty).toHaveBeenCalledTimes(3);
    expect(rootMetric("--visual-viewport-height")).toBe("700px");
    expect(rootMetric("--visual-viewport-offset-top")).toBe("10px");
  });

  it("desplaza un campo oculto sólo después de medir y respeta reduced motion", () => {
    const viewport = installVisualViewport(500, 0);
    render(<ViewportManager />);
    flushAllAnimationFrames();

    const input = document.createElement("input");
    document.body.append(input);
    vi.spyOn(input, "getBoundingClientRect").mockReturnValue({
      bottom: 740,
      height: 40,
      left: 0,
      right: 240,
      top: 700,
      width: 240,
      x: 0,
      y: 700,
      toJSON: () => ({}),
    });

    input.focus();
    fireEvent.focusIn(input);
    viewport.emit("resize");
    flushAnimationFrame();
    expect(input.scrollIntoView).not.toHaveBeenCalled();
    flushAnimationFrame();
    expect(input.scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "center",
      inline: "nearest",
    });

    vi.mocked(input.scrollIntoView).mockClear();
    reducedMotion = true;
    viewport.emit("resize");
    flushAllAnimationFrames();
    expect(input.scrollIntoView).toHaveBeenCalledWith({
      behavior: "auto",
      block: "center",
      inline: "nearest",
    });
  });

  it("no desplaza un campo que ya está completamente visible", () => {
    const viewport = installVisualViewport(500, 25);
    render(<ViewportManager />);
    flushAllAnimationFrames();

    const input = document.createElement("input");
    document.body.append(input);
    vi.spyOn(input, "getBoundingClientRect").mockReturnValue({
      bottom: 180,
      height: 40,
      left: 0,
      right: 240,
      top: 140,
      width: 240,
      x: 0,
      y: 140,
      toJSON: () => ({}),
    });
    input.focus();
    fireEvent.focusIn(input);
    viewport.emit("resize");
    flushAllAnimationFrames();

    expect(input.scrollIntoView).not.toHaveBeenCalled();
  });

  it("degrada a window.innerHeight cuando VisualViewport no existe", () => {
    removeVisualViewport();
    render(<ViewportManager />);
    flushAllAnimationFrames();
    expect(rootMetric("--visual-viewport-height")).toBe("800px");
    expect(rootMetric("--visual-viewport-offset-top")).toBe("0px");

    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    fireEvent.focusIn(input);
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 510,
    });
    window.dispatchEvent(new Event("resize"));
    flushAllAnimationFrames();

    expect(rootMetric("--visual-viewport-height")).toBe("510px");
    expect(rootMetric("--keyboard-inset")).toBe("290px");
    expect(document.documentElement.dataset.keyboardOpen).toBe("true");
  });

  it("retira listeners y restaura los estilos previos al desmontar", () => {
    const viewport = installVisualViewport(600, 12);
    document.documentElement.style.setProperty("--keyboard-inset", "7px");
    document.documentElement.dataset.keyboardOpen = "legacy";
    const removeViewportListener = vi.spyOn(viewport, "removeEventListener");
    const removeWindowListener = vi.spyOn(window, "removeEventListener");

    const view = render(<ViewportManager />);
    flushAllAnimationFrames();
    view.unmount();

    expect(rootMetric("--visual-viewport-height")).toBe("");
    expect(rootMetric("--visual-viewport-offset-top")).toBe("");
    expect(rootMetric("--keyboard-inset")).toBe("7px");
    expect(document.documentElement.dataset.keyboardOpen).toBe("legacy");
    expect(removeViewportListener).toHaveBeenCalledWith(
      "resize",
      expect.any(Function),
    );
    expect(removeViewportListener).toHaveBeenCalledWith(
      "scroll",
      expect.any(Function),
    );
    expect(removeWindowListener).toHaveBeenCalledWith(
      "resize",
      expect.any(Function),
    );
    expect(removeWindowListener).toHaveBeenCalledWith(
      "orientationchange",
      expect.any(Function),
    );

    viewport.height = 300;
    viewport.emit("resize");
    flushAllAnimationFrames();
    expect(rootMetric("--visual-viewport-height")).toBe("");
  });
});
