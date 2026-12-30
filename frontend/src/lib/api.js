import { useCallback } from "react";
import { useAuth } from "@clerk/react";
import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export function errorMessage(e) {
  if (e?.response?.data?.detail && typeof e.response.data.detail === "string") return e.response.data.detail;
  if (e?.code === "ECONNABORTED") return "The request timed out. Please retry.";
  if (!e?.response) return "Cannot reach the SmartApply server. Check your connection and retry.";
  return `Request failed (${e.response.status}).`;
}

export function useApi() {
  const { getToken } = useAuth();
  return useCallback(
    async (method, path, data, opts = {}) => {
      const token = await getToken();
      const res = await axios({
        method,
        url: `${API}${path}`,
        data,
        timeout: opts.timeout || 30000,
        headers: { Authorization: `Bearer ${token}` },
        responseType: opts.responseType,
      });
      return res.data;
    },
    [getToken],
  );
}
