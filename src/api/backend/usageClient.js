import { backendRequest } from "./httpClient";

export const usageClient = {
  mine: () => backendRequest("/v1/me/analytics"),
};
