import { getPool } from "../db";

export interface CountyRow {
  id: string;
  code: string;
  name: string;
  created_at: Date;
}

export const countiesRepository = {
  async listAll(): Promise<CountyRow[]> {
    return (await getPool()).query<CountyRow>(
      `SELECT id, code, name FROM counties ORDER BY name`,
    );
  },

  async findByName(name: string): Promise<CountyRow | null> {
    const rows = await (await getPool()).query<CountyRow>(
      `SELECT id, code, name FROM counties WHERE name = $1`,
      [name],
    );
    return rows[0] ?? null;
  },
};