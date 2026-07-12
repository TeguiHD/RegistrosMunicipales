import styles from "./monitoring-dashboard.module.css";

type EventType = "Seguridad" | "Emergencia" | "Tránsito" | "Servicios";

const eventTypes: { name: EventType; count: number; color: string }[] = [
  { name: "Seguridad", count: 14, color: "blue" },
  { name: "Emergencia", count: 8, color: "red" },
  { name: "Tránsito", count: 11, color: "violet" },
  { name: "Servicios", count: 9, color: "amber" },
];

const events = [
  { time: "10:42", type: "Emergencia", title: "Accidente vehicular", place: "Av. Arturo Prat · Playa Brava", status: "En camino", color: "red" },
  { time: "10:31", type: "Seguridad", title: "Patrullaje preventivo", place: "Plaza Prat · Centro", status: "En progreso", color: "blue" },
  { time: "10:18", type: "Servicios", title: "Luminaria apagada", place: "Pasaje Errázuriz · Centro", status: "Pendiente", color: "amber" },
  { time: "09:54", type: "Tránsito", title: "Vehículo mal estacionado", place: "Av. Salvador Allende · ZOFRI", status: "Asignado", color: "violet" },
];

const bars = [28, 44, 31, 54, 42, 72, 91, 66, 83, 58, 76, 49];

function Icon({ name }: { name: "pin" | "layers" | "target" | "search" | "bell" | "chevron" }) {
  const paths = {
    pin: <><path d="M12 21s7-5.3 7-12a7 7 0 1 0-14 0c0 6.7 7 12 7 12Z" /><circle cx="12" cy="9" r="2.25" /></>,
    layers: <><path d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z" /><path d="m4 12 8 4.5 8-4.5" /><path d="m4 16.5 8 4.5 8-4.5" /></>,
    target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3" /><path d="M12 1v3M12 20v3M1 12h3M20 12h3" /></>,
    search: <><circle cx="10.75" cy="10.75" r="6.75" /><path d="m16 16 4 4" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
  };

  return <svg aria-hidden="true" className={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">{paths[name]}</svg>;
}

export function MonitoringDashboard() {
  return (
    <main className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <div className={styles.brandMark}>IQ</div>
          <div>
            <p className={styles.eyebrow}>Municipalidad de Iquique</p>
            <h1>Centro de monitoreo</h1>
          </div>
        </div>
        <div className={styles.topActions}>
          <div className={styles.live}><span /> Operación en vivo</div>
          <button className={styles.iconButton} aria-label="Ver notificaciones"><Icon name="bell" /></button>
          <button className={styles.profile} aria-label="Abrir perfil de operador">OP</button>
        </div>
      </header>

      <section className={styles.context} aria-label="Período de consulta">
        <div><span className={styles.overline}>Vista operativa</span><strong>Hoy, 11 de julio</strong><span className={styles.timezone}> · Hora local de Chile continental</span></div>
        <div className={styles.rangeTabs}>
          <button className={styles.activeTab}>Hoy</button><button>7 días</button><button>30 días</button>
          <button className={styles.dateButton}>11 jul. 2026 <Icon name="chevron" /></button>
        </div>
      </section>

      <section className={styles.kpis} aria-label="Resumen del día">
        <article><span>Eventos recibidos</span><strong>42</strong><small className={styles.positive}>↑ 12% <em>vs. ayer</em></small></article>
        <article><span>Operativos abiertos</span><strong>9</strong><small><i className={styles.dotAmber} /> 4 requieren seguimiento</small></article>
        <article><span>Alta prioridad</span><strong>3</strong><small className={styles.critical}><i /> 1 sin asignación</small></article>
        <article><span>Respuesta promedio</span><strong>14<span> min</span></strong><small className={styles.positive}>↓ 3 min <em>vs. ayer</em></small></article>
      </section>

      <section className={styles.filters} aria-label="Filtros de eventos">
        <span>Filtrar por</span>
        {eventTypes.map((event) => <button className={styles.filter} key={event.name}><i className={styles[`dot${event.color.charAt(0).toUpperCase()}${event.color.slice(1)}`]} />{event.name}<b>{event.count}</b></button>)}
        <button className={styles.moreFilters}>Más filtros <Icon name="chevron" /></button>
      </section>

      <section className={styles.dashboardGrid}>
        <article className={`${styles.card} ${styles.mapCard}`}>
          <div className={styles.cardHeader}>
            <div><h2>Actividad territorial</h2><p>42 eventos georreferenciados en el período</p></div>
            <div className={styles.mapTools}><button><Icon name="layers" /> Capas</button><button aria-label="Centrar mapa"><Icon name="target" /></button></div>
          </div>
          <div className={styles.map} role="img" aria-label="Mapa esquemático de Iquique con eventos activos">
            <div className={styles.coast} /><div className={styles.roadOne} /><div className={styles.roadTwo} /><div className={styles.roadThree} />
            <span className={styles.zoneOne}>ZOFRI</span><span className={styles.zoneTwo}>CENTRO</span><span className={styles.zoneThree}>CAVANCHA</span>
            <span className={`${styles.marker} ${styles.red} ${styles.markerOne}`}><b>!</b></span><span className={`${styles.marker} ${styles.blue} ${styles.markerTwo}`}>P</span><span className={`${styles.marker} ${styles.amber} ${styles.markerThree}`}>S</span><span className={`${styles.marker} ${styles.violet} ${styles.markerFour}`}>T</span><span className={`${styles.marker} ${styles.blue} ${styles.markerFive}`}>P</span>
            <div className={styles.mapLegend}><span><i className={styles.dotRed} />Alta</span><span><i className={styles.dotBlue} />En atención</span><span><i className={styles.dotAmber} />Pendiente</span></div>
          </div>
          <footer className={styles.cardFooter}><span><Icon name="pin" /> Iquique, Tarapacá</span><span>Datos de demostración · sin información personal</span></footer>
        </article>

        <aside className={`${styles.card} ${styles.history}`}>
          <div className={styles.cardHeader}><div><h2>Historial de eventos</h2><p>Actualizado hace un momento</p></div><button className={styles.linkButton}>Ver todos <Icon name="chevron" /></button></div>
          <label className={styles.search}><Icon name="search" /><span className={styles.srOnly}>Buscar eventos</span><input placeholder="Buscar por zona o tipo" /></label>
          <div className={styles.eventList}>{events.map((event) => <article className={styles.event} key={`${event.time}-${event.title}`}><span className={`${styles.eventIcon} ${styles[event.color]}`}>{event.type.charAt(0)}</span><div><div className={styles.eventMeta}><time>{event.time}</time><span>{event.type}</span></div><h3>{event.title}</h3><p>{event.place}</p></div><span className={`${styles.status} ${styles[event.color]}`}>{event.status}</span></article>)}</div>
        </aside>
      </section>

      <section className={styles.analytics}>
        <article className={styles.card}><div className={styles.cardHeader}><div><h2>Eventos por hora</h2><p>Distribución durante el día</p></div><span className={styles.summary}>Pico: 13:00</span></div><div className={styles.chart} aria-label="Gráfico de eventos por hora">{bars.map((height, index) => <div key={height} className={styles.barGroup}><span style={{ height: `${height}%` }} className={index === 6 ? styles.highlightBar : ""} /><small>{index % 2 === 0 ? `${String(index + 7).padStart(2, "0")}` : ""}</small></div>)}</div></article>
        <article className={styles.card}><div className={styles.cardHeader}><div><h2>Flujo operativo</h2><p>Estado de las atenciones</p></div></div><div className={styles.workflow}><div><span className={styles.dotAmber} />Pendiente <b>4</b></div><div><span className={styles.dotBlue} />En camino <b>3</b></div><div><span className={styles.dotViolet} />En progreso <b>2</b></div><div><span className={styles.dotGreen} />Finalizados <b>33</b></div></div></article>
        <article className={styles.card}><div className={styles.cardHeader}><div><h2>Distribución por tipo</h2><p>Eventos del período</p></div></div><div className={styles.distribution}>{eventTypes.map((event) => <div key={event.name}><span><i className={styles[`dot${event.color.charAt(0).toUpperCase()}${event.color.slice(1)}`]} />{event.name}</span><div><b style={{ width: `${event.count / 14 * 100}%` }} className={styles[event.color]} /></div><strong>{event.count}</strong></div>)}</div></article>
      </section>
    </main>
  );
}
