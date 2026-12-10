import { getApiBaseUrl } from "@/lib/auth";
import {
  createEmptyUsersSummary,
  mapRawUserToAdminItem,
  normalizeUsersPagination,
  normalizeUsersSummary,
  type AdminUserItem,
  type UsersPageData,
  type UsersPaginationMeta,
  type UsersSummaryData,
} from "@/lib/userValidation";

export type {
  AdminUserItem,
  UsersPageData,
  UsersPaginationMeta,
  UsersSummaryData,
};

export const USERS_PAGE_LIMIT = 10;

interface ExpressEnvelope<T> {
  success?: boolean;
  data?: T;
  pagination?: unknown;
  message?: string;
}

async function fetchAuthedExpress<T>(
  path: string,
  token: string
): Promise<{
  ok: boolean;
  data: T | null;
  pagination?: unknown;
  error?: string;
}> {
  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        ok: false,
        data: null,
        error: `${path.split("?")[0]} (${response.status})`,
      };
    }

    const payload = (await response.json()) as ExpressEnvelope<T>;
    if (!payload.success || payload.data === undefined) {
      return {
        ok: false,
        data: null,
        error: payload.message || `${path.split("?")[0]} respons tidak valid`,
      };
    }

    return {
      ok: true,
      data: payload.data,
      pagination: payload.pagination,
    };
  } catch {
    return {
      ok: false,
      data: null,
      error: `${path.split("?")[0]} tidak dapat dihubungi`,
    };
  }
}

/**
 * Server-side loader for /admin/users: fetches KPI summary and first paginated page
 * in 2 parallel requests (GET /api/users/summary & GET /api/users?page=1&limit=10).
 */
export async function getUsersPageData(token: string): Promise<UsersPageData> {
  const [summaryRes, listRes] = await Promise.all([
    fetchAuthedExpress<unknown>("/api/users/summary", token),
    fetchAuthedExpress<unknown[]>(
      `/api/users?page=1&limit=${USERS_PAGE_LIMIT}`,
      token
    ),
  ]);

  const partialErrors: string[] = [];

  if (!summaryRes.ok) {
    if (summaryRes.error) partialErrors.push(summaryRes.error);
  }

  let users: AdminUserItem[] = [];
  if (!listRes.ok) {
    if (listRes.error) partialErrors.push(listRes.error);
  } else if (!Array.isArray(listRes.data)) {
    partialErrors.push("/api/users format data tidak valid");
  } else {
    users = listRes.data
      .map(mapRawUserToAdminItem)
      .filter((item): item is AdminUserItem => item !== null);
  }

  const pagination = normalizeUsersPagination(
    listRes.pagination,
    users.length,
    1,
    USERS_PAGE_LIMIT
  );

  let summary: UsersSummaryData;
  if (
    summaryRes.ok &&
    summaryRes.data &&
    typeof summaryRes.data === "object" &&
    !Array.isArray(summaryRes.data)
  ) {
    summary = normalizeUsersSummary(summaryRes.data);
  } else {
    if (summaryRes.ok) {
      partialErrors.push("/api/users/summary format data tidak valid");
    }
    const fallback = createEmptyUsersSummary();
    fallback.total = pagination.total;
    for (const u of users) {
      fallback.byRole[u.role] += 1;
    }
    fallback.adminGroup = fallback.byRole.Admin + fallback.byRole.SuperAdmin;
    summary = fallback;
  }

  return {
    users,
    pagination,
    summary,
    partialErrors,
  };
}
