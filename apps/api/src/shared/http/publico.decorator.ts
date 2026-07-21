import { SetMetadata } from "@nestjs/common";

export const PUBLICO_KEY = "ruta_publica";
export const Publico = () => SetMetadata(PUBLICO_KEY, true);
