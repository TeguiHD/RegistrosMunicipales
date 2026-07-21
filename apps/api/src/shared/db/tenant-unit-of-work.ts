import { Inject, Injectable } from "@nestjs/common";
import { withTenant } from "@plataforma/db";
import type { Sql } from "postgres";
import { APP_SQL } from "./db.tokens.js";

const tenantTransactionBrand: unique symbol = Symbol("TenantTransaction");

export interface TenantTransaction {
  readonly tenantId: string;
  readonly sql: Sql;
  readonly [tenantTransactionBrand]: true;
}

@Injectable()
export class TenantUnitOfWork {
  constructor(@Inject(APP_SQL) private readonly sql: Sql) {}

  run<T>(
    tenantId: string,
    work: (transaction: TenantTransaction) => Promise<T>,
  ): Promise<T> {
    const tenantIdLimpio = tenantId.trim();
    return withTenant(this.sql, tenantIdLimpio, (tx) =>
      work({
        tenantId: tenantIdLimpio,
        sql: tx,
        [tenantTransactionBrand]: true,
      }),
    );
  }
}
