/// <reference lib="dom" />

"use client";

import { useEffect } from "react";

const CSS_METRICS = [
  "--visual-viewport-height",
  "--visual-viewport-offset-top",
  "--keyboard-inset",
] as const;

const MINIMUM_KEYBOARD_INSET_PX = 80;
const MINIMUM_KEYBOARD_INSET_RATIO = 0.12;
const MAXIMUM_DYNAMIC_THRESHOLD_PX = 160;
const ZOOM_TOLERANCE = 0.01;

const NON_TYPING_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

type StyleSnapshot = {
  name: (typeof CSS_METRICS)[number];
  priority: string;
  value: string;
};

function finiteNonNegative(value: number | undefined, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function pixels(value: number) {
  const rounded = Math.round(finiteNonNegative(value) * 100) / 100;
  return `${rounded}px`;
}

function editableElement(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;

  const candidate = target.closest<HTMLElement>(
    "input, textarea, select, [contenteditable]",
  );
  if (!candidate) return null;

  if (candidate instanceof HTMLInputElement) {
    if (
      candidate.disabled ||
      candidate.readOnly ||
      NON_TYPING_INPUT_TYPES.has(candidate.type)
    )
      return null;
    return candidate;
  }

  if (candidate instanceof HTMLTextAreaElement) {
    return candidate.disabled || candidate.readOnly ? null : candidate;
  }

  if (candidate instanceof HTMLSelectElement) {
    return candidate.disabled ? null : candidate;
  }

  return candidate.getAttribute("contenteditable") === "false"
    ? null
    : candidate;
}

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Publica métricas del viewport visual para que las superficies móviles puedan
 * responder al teclado en pantalla sin fijar alturas ni impedir el zoom.
 */
export function ViewportManager() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined")
      return;

    const root = document.documentElement;
    const visualViewport = window.visualViewport;
    const previousStyles: StyleSnapshot[] = CSS_METRICS.map((name) => ({
      name,
      priority: root.style.getPropertyPriority(name),
      value: root.style.getPropertyValue(name),
    }));
    const previousKeyboardState = root.getAttribute("data-keyboard-open");

    let baselineLayoutHeight = 0;
    let measurementFrame: number | null = null;
    let visibilityFrame: number | null = null;
    let ensureFocusedFieldIsVisible = false;
    let resetBaseline = false;
    let disposed = false;

    const readViewport = () => {
      const fallbackHeight = finiteNonNegative(window.innerHeight);
      const height = visualViewport
        ? finiteNonNegative(visualViewport.height, fallbackHeight)
        : fallbackHeight;
      const offsetTop = visualViewport
        ? finiteNonNegative(visualViewport.offsetTop)
        : 0;
      const layoutHeight = Math.max(
        finiteNonNegative(root.clientHeight),
        fallbackHeight,
        height + offsetTop,
      );

      return { height, layoutHeight, offsetTop };
    };

    baselineLayoutHeight = readViewport().layoutHeight;

    const updateMetrics = () => {
      const viewport = readViewport();
      const focusedField = editableElement(document.activeElement);

      if (resetBaseline) {
        baselineLayoutHeight = viewport.layoutHeight;
        resetBaseline = false;
      } else {
        baselineLayoutHeight = Math.max(
          baselineLayoutHeight,
          viewport.layoutHeight,
        );
      }

      const referenceHeight = Math.max(
        baselineLayoutHeight,
        viewport.layoutHeight,
      );
      const rawInset = Math.max(
        0,
        referenceHeight - (viewport.height + viewport.offsetTop),
      );
      const dynamicThreshold = Math.min(
        MAXIMUM_DYNAMIC_THRESHOLD_PX,
        referenceHeight * MINIMUM_KEYBOARD_INSET_RATIO,
      );
      const significantInset =
        rawInset >= Math.max(MINIMUM_KEYBOARD_INSET_PX, dynamicThreshold);
      const scale = visualViewport
        ? finiteNonNegative(visualViewport.scale, 1)
        : 1;
      const isZoomed = Math.abs(scale - 1) > ZOOM_TOLERANCE;
      const keyboardOpen = Boolean(
        focusedField && significantInset && !isZoomed,
      );

      root.style.setProperty(
        "--visual-viewport-height",
        pixels(viewport.height),
      );
      root.style.setProperty(
        "--visual-viewport-offset-top",
        pixels(viewport.offsetTop),
      );
      root.style.setProperty(
        "--keyboard-inset",
        pixels(keyboardOpen ? rawInset : 0),
      );

      if (keyboardOpen) root.dataset.keyboardOpen = "true";
      else root.removeAttribute("data-keyboard-open");
    };

    const revealFocusedField = () => {
      visibilityFrame = null;
      if (disposed) return;

      const focusedField = editableElement(document.activeElement);
      if (!focusedField) return;

      const viewport = readViewport();
      const visibleTop = viewport.offsetTop;
      const visibleBottom = visibleTop + viewport.height;
      const bounds = focusedField.getBoundingClientRect();
      if (bounds.width <= 0 && bounds.height <= 0) return;

      const obscured = bounds.top < visibleTop || bounds.bottom > visibleBottom;
      if (!obscured) return;

      focusedField.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "center",
        inline: "nearest",
      });
    };

    const scheduleMeasurement = (ensureVisible = false) => {
      ensureFocusedFieldIsVisible ||= ensureVisible;

      if (visibilityFrame !== null) {
        window.cancelAnimationFrame(visibilityFrame);
        visibilityFrame = null;
      }
      if (measurementFrame !== null) return;

      measurementFrame = window.requestAnimationFrame(() => {
        measurementFrame = null;
        if (disposed) return;

        const shouldEnsureVisibility = ensureFocusedFieldIsVisible;
        ensureFocusedFieldIsVisible = false;
        updateMetrics();

        if (shouldEnsureVisibility) {
          visibilityFrame = window.requestAnimationFrame(revealFocusedField);
        }
      });
    };

    const handleViewportResize = () => scheduleMeasurement(true);
    const handleViewportScroll = () => scheduleMeasurement();
    const handleWindowResize = () => scheduleMeasurement(true);
    const handleOrientationChange = () => {
      resetBaseline = true;
      scheduleMeasurement(true);
    };
    const handleFocusIn = () => scheduleMeasurement(true);
    const handleFocusOut = () => scheduleMeasurement();

    visualViewport?.addEventListener("resize", handleViewportResize, {
      passive: true,
    });
    visualViewport?.addEventListener("scroll", handleViewportScroll, {
      passive: true,
    });
    window.addEventListener("resize", handleWindowResize, { passive: true });
    window.addEventListener("orientationchange", handleOrientationChange, {
      passive: true,
    });
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    scheduleMeasurement(Boolean(editableElement(document.activeElement)));

    return () => {
      disposed = true;
      visualViewport?.removeEventListener("resize", handleViewportResize);
      visualViewport?.removeEventListener("scroll", handleViewportScroll);
      window.removeEventListener("resize", handleWindowResize);
      window.removeEventListener("orientationchange", handleOrientationChange);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);

      if (measurementFrame !== null)
        window.cancelAnimationFrame(measurementFrame);
      if (visibilityFrame !== null)
        window.cancelAnimationFrame(visibilityFrame);

      for (const style of previousStyles) {
        if (style.value)
          root.style.setProperty(style.name, style.value, style.priority);
        else root.style.removeProperty(style.name);
      }

      if (previousKeyboardState === null)
        root.removeAttribute("data-keyboard-open");
      else root.setAttribute("data-keyboard-open", previousKeyboardState);
    };
  }, []);

  return null;
}
