import type { Principal } from "../auth/principal";
import { usersRepository } from "../repositories/users.repository";

export interface CurrentUserResponse {
  id: string;
  clerkUserId: string;
  email: string | null;
  roles: string[];
  status: string;
}

export const usersService = {
  async getCurrent(principal: Principal): Promise<CurrentUserResponse> {
    const user = await usersRepository.findById(principal.userId);
    return {
      id: principal.userId,
      clerkUserId: principal.clerkUserId,
      email: principal.email,
      roles: principal.roles,
      status: user?.status ?? "active",
    };
  },
};