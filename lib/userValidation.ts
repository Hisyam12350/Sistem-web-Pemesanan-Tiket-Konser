export const MAX_PG_INT = 2_147_483_647;
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 50;
export const MAX_EMAIL_LENGTH = 254;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_BYTES = 72;

export const USER_ROLES = [
  "SuperAdmin",
  "Admin",
  "Customer",
  "Scanner",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export type UsersRoleFilter = "all" | UserRole | "admin_group";

export const ADMIN_MANAGEABLE_ROLES: readonly UserRole[] = [
  "Customer",
  "Scanner",
];

export interface AdminUserItem {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  createdAt: string | null;
}

export interface UsersSummaryData {
  total: number;
  byRole: Record<UserRole, number>;
  adminGroup: number;
  joinedLast7Days: number;
}

export interface UsersPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UsersPageData {
  users: AdminUserItem[];
  pagination: UsersPaginationMeta;
  summary: UsersSummaryData;
  partialErrors: string[];
}

export interface RoleOptionMeta {
  role: UserRole;
  label: string;
  description: string;
  superAdminOnly: boolean;
}

export const ROLE_OPTIONS_META: readonly RoleOptionMeta[] = [
  {
    role: "Customer",
    label: "Customer",
    description: "Pembeli tiket aplikasi mobile",
    superAdminOnly: false,
  },
  {
    role: "Scanner",
    label: "Scanner",
    description: "Petugas Gate Check-In QR",
    superAdminOnly: false,
  },
  {
    role: "Admin",
    label: "Admin",
    description: "Pengelola event, venue & pesanan",
    superAdminOnly: true,
  },
  {
    role: "SuperAdmin",
    label: "SuperAdmin",
    description: "Otorisasi penuh & hapus akun",
    superAdminOnly: true,
  },
];

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createEmptyUsersSummary(): UsersSummaryData {
  return {
    total: 0,
    byRole: {
      SuperAdmin: 0,
      Admin: 0,
      Customer: 0,
      Scanner: 0,
    },
    adminGroup: 0,
    joinedLast7Days: 0,
  };
}

function parseNonNegativeInt(value: unknown, fallback = 0): number {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.trunc(num);
}

export function mapRawUserToAdminItem(raw: unknown): AdminUserItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const id = Number(row.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  const username =
    typeof row.username === "string" && row.username.trim()
      ? row.username.trim()
      : `user_${id}`;
  const email =
    typeof row.email === "string" && row.email.trim() ? row.email.trim() : "—";
  const role = normalizeUserRole(row.role) ?? "Customer";
  const rawCreated =
    typeof row.createdAt === "string"
      ? row.createdAt
      : typeof row.created_at === "string"
        ? row.created_at
        : null;

  return {
    id,
    username,
    email,
    role,
    createdAt: rawCreated,
  };
}

export function normalizeUsersSummary(raw: unknown): UsersSummaryData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createEmptyUsersSummary();
  }
  const obj = raw as Record<string, unknown>;
  const byRoleRaw = (
    obj.by_role && typeof obj.by_role === "object" && !Array.isArray(obj.by_role)
      ? (obj.by_role as Record<string, unknown>)
      : obj.byRole && typeof obj.byRole === "object" && !Array.isArray(obj.byRole)
        ? (obj.byRole as Record<string, unknown>)
        : {}
  ) as Record<string, unknown>;

  const superAdmin = parseNonNegativeInt(byRoleRaw.SuperAdmin);
  const admin = parseNonNegativeInt(byRoleRaw.Admin);
  const customer = parseNonNegativeInt(byRoleRaw.Customer);
  const scanner = parseNonNegativeInt(byRoleRaw.Scanner);
  const computedTotal = superAdmin + admin + customer + scanner;

  return {
    total: parseNonNegativeInt(obj.total, computedTotal),
    byRole: {
      SuperAdmin: superAdmin,
      Admin: admin,
      Customer: customer,
      Scanner: scanner,
    },
    adminGroup: parseNonNegativeInt(
      obj.admin_group ?? obj.adminGroup,
      superAdmin + admin
    ),
    joinedLast7Days: parseNonNegativeInt(
      obj.joined_last_7_days ?? obj.joinedLast7Days,
      0
    ),
  };
}

export function normalizeUsersPagination(
  raw: unknown,
  fallbackCount: number,
  fallbackPage = 1,
  fallbackLimit = 10
): UsersPaginationMeta {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(fallbackLimit) || 10));
  const safePage = Math.max(1, Math.trunc(fallbackPage) || 1);

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    const total = Math.max(0, fallbackCount);
    const totalPages = Math.max(1, Math.ceil(total / safeLimit));
    return {
      page: Math.min(safePage, totalPages),
      limit: safeLimit,
      total,
      totalPages,
    };
  }

  const obj = raw as Record<string, unknown>;
  const limit = Math.max(
    1,
    Math.min(100, parseNonNegativeInt(obj.limit, safeLimit) || safeLimit)
  );
  const total = parseNonNegativeInt(obj.total, Math.max(0, fallbackCount));
  const rawTotalPages = parseNonNegativeInt(
    obj.totalPages ?? obj.total_pages,
    Math.ceil(total / limit)
  );
  const totalPages = Math.max(1, rawTotalPages);
  const page = Math.max(1, parseNonNegativeInt(obj.page, safePage) || safePage);

  return { page, limit, total, totalPages };
}

export function isValidUserRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    (USER_ROLES as readonly string[]).includes(value)
  );
}

export function normalizeUserRole(value: unknown): UserRole | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return USER_ROLES.find((r) => r.toLowerCase() === trimmed) ?? null;
}

export function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function getAllowedRolesForActor(actorRole: UserRole): UserRole[] {
  if (actorRole === "SuperAdmin") {
    return ["Customer", "Scanner", "Admin", "SuperAdmin"];
  }
  return ["Customer", "Scanner"];
}

export function canActorManageTargetRole(
  actorRole: UserRole,
  targetRole: UserRole
): boolean {
  if (actorRole === "SuperAdmin") return true;
  if (actorRole === "Admin") {
    return ADMIN_MANAGEABLE_ROLES.includes(targetRole);
  }
  return false;
}

export function canActorEditUser(
  actorRole: UserRole,
  actorId: number,
  target: Pick<AdminUserItem, "id" | "role">
): boolean {
  if (target.id === actorId) return false;
  return canActorManageTargetRole(actorRole, target.role);
}

export function canActorDeleteUser(
  actorRole: UserRole,
  actorId: number,
  target: Pick<AdminUserItem, "id">
): boolean {
  return actorRole === "SuperAdmin" && target.id !== actorId;
}

export function validateCreateUserPayload(input: {
  username?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
}):
  | {
      ok: true;
      data: {
        username: string;
        email: string;
        password: string;
        role: UserRole;
      };
    }
  | { ok: false; message: string } {
  const username =
    typeof input.username === "string" ? input.username.trim() : "";
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const role = normalizeUserRole(input.role);

  if (username.length < MIN_USERNAME_LENGTH) {
    return {
      ok: false,
      message: `Username minimal ${MIN_USERNAME_LENGTH} karakter.`,
    };
  }
  if (username.length > MAX_USERNAME_LENGTH) {
    return {
      ok: false,
      message: `Username maksimal ${MAX_USERNAME_LENGTH} karakter.`,
    };
  }
  if (!email || email.length > MAX_EMAIL_LENGTH || !SIMPLE_EMAIL_REGEX.test(email)) {
    return {
      ok: false,
      message: "Format alamat email tidak valid.",
    };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      message: `Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`,
    };
  }
  if (getUtf8ByteLength(password) > MAX_PASSWORD_BYTES) {
    return {
      ok: false,
      message: `Kata sandi maksimal ${MAX_PASSWORD_BYTES} byte (karakter non-ASCII/emoji memakan lebih dari 1 byte).`,
    };
  }
  if (!role) {
    return {
      ok: false,
      message: "Role akun tidak valid.",
    };
  }

  return {
    ok: true,
    data: { username, email, password, role },
  };
}

export function validateUpdateUserPayload(input: {
  username?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
}):
  | {
      ok: true;
      data: {
        username?: string;
        email?: string;
        password?: string;
        role?: UserRole;
      };
    }
  | { ok: false; message: string } {
  const payload: {
    username?: string;
    email?: string;
    password?: string;
    role?: UserRole;
  } = {};

  if (input.username !== undefined) {
    if (typeof input.username !== "string") {
      return { ok: false, message: "Format username tidak valid." };
    }
    const trimmed = input.username.trim();
    if (trimmed.length < MIN_USERNAME_LENGTH) {
      return {
        ok: false,
        message: `Username minimal ${MIN_USERNAME_LENGTH} karakter.`,
      };
    }
    if (trimmed.length > MAX_USERNAME_LENGTH) {
      return {
        ok: false,
        message: `Username maksimal ${MAX_USERNAME_LENGTH} karakter.`,
      };
    }
    payload.username = trimmed;
  }

  if (input.email !== undefined) {
    if (typeof input.email !== "string") {
      return { ok: false, message: "Format alamat email tidak valid." };
    }
    const normalized = input.email.trim().toLowerCase();
    if (
      !normalized ||
      normalized.length > MAX_EMAIL_LENGTH ||
      !SIMPLE_EMAIL_REGEX.test(normalized)
    ) {
      return { ok: false, message: "Format alamat email tidak valid." };
    }
    payload.email = normalized;
  }

  if (input.password !== undefined && input.password !== "") {
    if (typeof input.password !== "string") {
      return { ok: false, message: "Format kata sandi tidak valid." };
    }
    if (input.password.length < MIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        message: `Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`,
      };
    }
    if (getUtf8ByteLength(input.password) > MAX_PASSWORD_BYTES) {
      return {
        ok: false,
        message: `Kata sandi baru maksimal ${MAX_PASSWORD_BYTES} byte (karakter non-ASCII/emoji memakan lebih dari 1 byte).`,
      };
    }
    payload.password = input.password;
  }

  if (input.role !== undefined) {
    const normalizedRole = normalizeUserRole(input.role);
    if (!normalizedRole) {
      return { ok: false, message: "Role akun tidak valid." };
    }
    payload.role = normalizedRole;
  }

  if (Object.keys(payload).length === 0) {
    return {
      ok: false,
      message: "Minimal satu perubahan (username, email, password, atau role) harus diisi.",
    };
  }

  return { ok: true, data: payload };
}
