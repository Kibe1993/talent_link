import { countiesRepository, type CountyRow } from "../repositories/counties.repository";

export const countiesService = {
  async list(): Promise<CountyRow[]> {
    return countiesRepository.listAll();
  },
};