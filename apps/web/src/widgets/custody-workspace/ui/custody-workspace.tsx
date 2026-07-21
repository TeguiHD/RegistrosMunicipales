"use client";

import {
  BarChart3,
  ClipboardList,
  FilePlus2,
  FolderOpen,
  Plus,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ENTITY_OPTIONS } from "../model/catalogs";
import { DEMO_TODAY, demoVehicles, newVehicleDraft } from "../model/demo-data";
import { STATUS_OPTIONS } from "../model/status-contract";
import {
  buildCustodyCsv,
  filterVehicles,
  nextDemoId,
  normalizePlate,
} from "../model/custody";
import type {
  CustodyFilters,
  CustodyStatus,
  CustodyVehicle,
  CustodyView,
  VehicleDraft,
} from "../model/types";
import { CustodyStats } from "./custody-stats";
import { DemoSafety } from "./demo-safety";
import styles from "./custody-workspace.module.css";
import { VehicleDetail } from "./vehicle-detail";
import { VehicleForm } from "./vehicle-form";
import { VehicleList } from "./vehicle-list";

const initialFilters: CustodyFilters = {
  query: "",
  status: "Todos",
  entity: "Todas",
  startDate: "",
  endDate: "",
};

function cloneDemoVehicles() {
  return demoVehicles.map((vehicle) => ({
    ...vehicle,
    attachments: vehicle.attachments.map((file) => ({ ...file })),
    timeline: vehicle.timeline.map((event) => ({ ...event })),
  }));
}

function toDraft(vehicle: CustodyVehicle): VehicleDraft {
  const { id, timeline, ...draft } = vehicle;
  void id;
  void timeline;
  return { ...draft, attachments: [...draft.attachments] };
}

export function CustodyWorkspace() {
  const [vehicles, setVehicles] = useState<CustodyVehicle[]>(cloneDemoVehicles);
  const [view, setView] = useState<CustodyView>("list");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filters, setFilters] = useState<CustodyFilters>(initialFilters);
  const [dirty, setDirty] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [urlReady, setUrlReady] = useState(false);
  const focusNextView = useRef(false);
  const selected =
    vehicles.find((vehicle) => vehicle.id === selectedId) ?? null;
  const filtered = useMemo(
    () => filterVehicles(vehicles, filters),
    [vehicles, filters],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlView = params.get("vista");
    const urlStatus = params.get("estado");
    const urlEntity = params.get("entidad");
    if (
      urlView === "lista" ||
      urlView === "nuevo" ||
      urlView === "estadisticas"
    ) {
      setView(
        ({ lista: "list", nuevo: "new", estadisticas: "stats" } as const)[
          urlView
        ],
      );
    }
    setFilters((current) => ({
      ...current,
      status: STATUS_OPTIONS.includes(urlStatus as CustodyStatus)
        ? (urlStatus as CustodyStatus)
        : current.status,
      entity: ENTITY_OPTIONS.includes(
        urlEntity as (typeof ENTITY_OPTIONS)[number],
      )
        ? urlEntity!
        : current.entity,
    }));
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const safeParams = new URLSearchParams();
    const safeView =
      view === "new" ? "nuevo" : view === "stats" ? "estadisticas" : "lista";
    safeParams.set("vista", safeView);
    if (filters.status !== "Todos") safeParams.set("estado", filters.status);
    if (filters.entity !== "Todas") safeParams.set("entidad", filters.entity);
    const search = safeParams.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${search ? `?${search}` : ""}`,
    );
  }, [filters.entity, filters.status, urlReady, view]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const guardLinkNavigation = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const target = event.target;
      const link =
        target instanceof Element
          ? target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download"))
        return;
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      const current = new URL(window.location.href);
      const destination = new URL(link.href, current);
      if (destination.href === current.href) return;
      if (!window.confirm("Hay cambios sin guardar. ¿Deseas descartarlos?")) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      setDirty(false);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guardLinkNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guardLinkNavigation, true);
    };
  }, [dirty]);

  useEffect(() => {
    if (!focusNextView.current) return;
    focusNextView.current = false;
    const headingId = {
      list: "custody-list-title",
      new: "vehicle-form-title",
      detail: "vehicle-detail-title",
      stats: "custody-stats-title",
    } satisfies Record<CustodyView, string>;
    const heading = document.getElementById(headingId[view]);
    if (!heading) return;
    heading.focus({ preventScroll: true });
    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
    heading.scrollIntoView?.({
      block: "start",
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [view]);

  const navigate = (
    nextView: CustodyView,
    options?: { editId?: string | null; selectedId?: string | null },
  ) => {
    if (
      dirty &&
      !window.confirm("Hay cambios sin guardar. ¿Deseas descartarlos?")
    )
      return;
    focusNextView.current = true;
    setDirty(false);
    setEditingId(options?.editId ?? null);
    if (options && "selectedId" in options)
      setSelectedId(options.selectedId ?? null);
    setView(nextView);
  };

  const openDetail = (id: string) => navigate("detail", { selectedId: id });

  const saveVehicle = (draft: VehicleDraft) => {
    if (editingId) {
      setVehicles((current) =>
        current.map((vehicle) =>
          vehicle.id === editingId
            ? {
                ...vehicle,
                ...draft,
                timeline: [
                  ...vehicle.timeline,
                  {
                    id: `EV-DEMO-${Date.now()}-EDIT`,
                    date: DEMO_TODAY,
                    title: "Ficha actualizada",
                    detail: "Campos demostrativos revisados manualmente.",
                  },
                ],
              }
            : vehicle,
        ),
      );
      setSelectedId(editingId);
      setAnnouncement(
        "Ficha demostrativa actualizada. No se envió al servidor.",
      );
    } else {
      const id = nextDemoId(vehicles);
      const vehicle: CustodyVehicle = {
        ...draft,
        id,
        timeline: [
          {
            id: `EV-DEMO-${Date.now()}-NEW`,
            date: DEMO_TODAY,
            title: "Ingreso registrado",
            detail: "Alta ficticia creada sólo en memoria.",
          },
        ],
      };
      setVehicles((current) => [vehicle, ...current]);
      setSelectedId(id);
      setAnnouncement("Ingreso demostrativo registrado sólo en memoria.");
    }
    setDirty(false);
    setEditingId(null);
    focusNextView.current = true;
    setView("detail");
  };

  const updateVehicle = (vehicle: CustodyVehicle) => {
    setVehicles((current) =>
      current.map((item) => (item.id === vehicle.id ? vehicle : item)),
    );
    setAnnouncement(
      "Acción demostrativa aplicada y conservada sólo en memoria.",
    );
  };

  const exportCsv = () => {
    const blob = new Blob([buildCustodyCsv(filtered, DEMO_TODAY)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "custodia-demostracion.csv";
    link.click();
    URL.revokeObjectURL(url);
    setAnnouncement(
      "CSV demostrativo generado localmente con protección contra fórmulas.",
    );
  };

  const editingVehicle = editingId
    ? vehicles.find((vehicle) => vehicle.id === editingId)
    : null;
  const draft = editingVehicle ? toDraft(editingVehicle) : newVehicleDraft();
  const reservedPlates = vehicles
    .filter((vehicle) => vehicle.id !== editingId)
    .map((vehicle) => normalizePlate(vehicle.plate));

  return (
    <section
      aria-labelledby="custody-workspace-title"
      className={styles.workspace}
    >
      <header className={styles.contextHeader}>
        <div>
          <p className={styles.overline}>
            Patio municipal · experiencia segura
          </p>
          <h1 id="custody-workspace-title">Custodia de vehículos</h1>
          <p>
            Ingreso, control documental, plazos y cierre de expedientes en una
            sola vista.
          </p>
        </div>
        <button
          className={styles.primaryButton}
          onClick={() => navigate("new")}
          type="button"
        >
          <Plus aria-hidden="true" size={18} /> Nuevo ingreso
        </button>
      </header>
      <DemoSafety />

      <nav aria-label="Secciones de custodia" className={styles.viewNav}>
        <button
          aria-current={view === "list" ? "page" : undefined}
          onClick={() => navigate("list")}
          type="button"
        >
          <ClipboardList aria-hidden="true" size={18} />
          <span>Listado</span>
        </button>
        <button
          aria-current={view === "new" ? "page" : undefined}
          onClick={() => navigate("new")}
          type="button"
        >
          <FilePlus2 aria-hidden="true" size={18} />
          <span>Nuevo ingreso</span>
        </button>
        <button
          aria-current={view === "detail" ? "page" : undefined}
          disabled={!selected}
          onClick={() => navigate("detail")}
          type="button"
        >
          <FolderOpen aria-hidden="true" size={18} />
          <span>Detalle</span>
        </button>
        <button
          aria-current={view === "stats" ? "page" : undefined}
          onClick={() => navigate("stats")}
          type="button"
        >
          <BarChart3 aria-hidden="true" size={18} />
          <span>Estadísticas</span>
        </button>
      </nav>

      {announcement && (
        <p className={styles.announcement} role="status">
          {announcement}
        </p>
      )}

      {view === "list" && (
        <VehicleList
          allVehicles={vehicles}
          filters={filters}
          onExport={exportCsv}
          onFiltersChange={setFilters}
          onOpen={openDetail}
          vehicles={filtered}
        />
      )}
      {view === "new" && (
        <VehicleForm
          initialDraft={draft}
          key={editingId ?? "new"}
          mode={editingId ? "edit" : "create"}
          onCancel={() => navigate(selected ? "detail" : "list")}
          onDirtyChange={setDirty}
          onSave={saveVehicle}
          reservedPlates={reservedPlates}
        />
      )}
      {view === "detail" && selected && (
        <VehicleDetail
          onBack={() => navigate("list")}
          onEdit={() => navigate("new", { editId: selected.id })}
          onUpdate={updateVehicle}
          vehicle={selected}
        />
      )}
      {view === "detail" && !selected && (
        <section className={styles.emptyState}>
          <FolderOpen aria-hidden="true" size={27} />
          <h2 id="vehicle-detail-title" tabIndex={-1}>
            Selecciona un expediente
          </h2>
          <button
            className={styles.secondaryButton}
            onClick={() => navigate("list")}
            type="button"
          >
            Ir al listado
          </button>
        </section>
      )}
      {view === "stats" && <CustodyStats vehicles={vehicles} />}
    </section>
  );
}
