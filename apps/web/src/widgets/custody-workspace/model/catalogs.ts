export const ENTITY_OPTIONS = [
  "Inspectores Municipales",
  "Carabineros de Chile",
  "1er. Juzgado de Policía Local",
  "2do. Juzgado de Policía Local",
  "3er. Juzgado de Policía Local",
  "Aduanas",
  "Armada",
  "Fiscalía",
  "PDI",
  "Otros",
] as const;

export const VEHICLE_TYPE_OPTIONS = [
  "Sedán",
  "Hatchback",
  "SUV",
  "Camioneta",
  "Motocicleta",
  "Furgón",
  "Otro",
] as const;

export const BRAND_OPTIONS = [
  "Chevrolet",
  "Ford",
  "Honda",
  "Hyundai",
  "Kia",
  "Mazda",
  "Mitsubishi",
  "Nissan",
  "Subaru",
  "Suzuki",
  "Toyota",
  "Otro",
] as const;

export const MODELS_BY_BRAND: Readonly<Record<string, readonly string[]>> = {
  Chevrolet: ["Sail", "Onix", "Tracker", "Captiva", "Spark", "Otro"],
  Ford: ["F-150", "Ranger", "EcoSport", "Explorer", "Focus", "Otro"],
  Honda: ["Civic", "Accord", "CR-V", "HR-V", "Fit", "Otro"],
  Hyundai: ["Accent", "Elantra", "Tucson", "Santa Fe", "i10", "i30", "Otro"],
  Kia: ["Rio", "Cerato", "Sportage", "Sorento", "Morning", "Otro"],
  Mazda: ["Mazda 3", "Mazda 6", "CX-3", "CX-5", "CX-9", "Otro"],
  Mitsubishi: ["L200", "Outlander", "Montero", "ASX", "Mirage", "Otro"],
  Nissan: ["Sentra", "Versa", "Kicks", "Qashqai", "Navara", "Otro"],
  Subaru: ["Impreza", "XV", "Forester", "Outback", "Legacy", "Otro"],
  Suzuki: ["Swift", "Baleno", "Vitara", "Jimny", "Alto", "Otro"],
  Toyota: ["Hilux", "Yaris", "Corolla", "RAV4", "Prius", "Otro"],
  Otro: ["Otro"],
};

export const COLOR_OPTIONS = [
  "Grafito",
  "Terracota",
  "Arena",
  "Marfil",
  "Cobre",
  "Oliva",
  "Tiza",
  "Azul",
  "Rojo",
  "Negro",
  "Blanco",
  "Gris",
  "Verde",
  "Amarillo",
  "Otro",
] as const;

export const TRANSFER_OPTIONS = [
  "Grúa particular",
  "Licitación",
  "Otros",
] as const;

export const REASON_OPTIONS = [
  "SOAP pendiente o no vigente.",
  "Permiso de circulación pendiente o no vigente.",
  "Revisión técnica pendiente o no vigente.",
  "Placas patente ocultas, deterioradas o ausentes.",
  "Vehículo en presunto estado de abandono.",
  "Identificación de vehículo o motor pendiente de revisión.",
] as const;

export const DAMAGE_OPTIONS = [
  "Parachoques con daño visible",
  "Panel de carrocería abollado",
  "Foco o mica dañado",
  "Vidrio trizado",
  "Espejo retrovisor dañado",
  "Neumático o llanta con daño",
  "Acceso sin llaves",
  "Sin daños visibles en inspección exterior",
] as const;
