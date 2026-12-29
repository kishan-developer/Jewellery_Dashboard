"use client";

import { useEffect, useState } from "react";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { branchesApi, rolesApi, useAuthSession, usersApi } from "@/lib/apiClient";
import {
  branchesData,
  initialUsers,
  type ManagedUser,
  roleLabels,
  type UserRoleKey,
  type UserStatus,
} from "@/lib/dashboardData";
import { formatDate } from "@/lib/format";

type UserPreset = "all" | "managers";

type RoleOption = {
  _id: string;
  name: string;
  label: string;
};

type BranchOption = {
  _id: string;
  name: string;
};

type UserRow = ManagedUser & {
  roleId: string;
  roleLabel: string;
  branchId: string;
  isDatabaseBacked: boolean;
  savedRoleId: string;
  savedBranchId: string;
};

const presetConfig: Record<
  UserPreset,
  { title: string; subtitle: string; defaultRole: UserRoleKey; filter: (user: UserRow) => boolean }
> = {
  all: {
    title: "All Users",
    subtitle: "Manage admin, branch manager, and customer accounts · Save role changes to MongoDB",
    defaultRole: "manager",
    filter: () => true,
  },
  managers: {
    title: "Managers",
    subtitle: "Branch and operations managers across showrooms",
    defaultRole: "manager",
    filter: (u) => u.role === "manager",
  },
};

const statusTone: Record<UserStatus, "green" | "amber" | "red"> = {
  Active: "green",
  Invited: "amber",
  Suspended: "red",
};

const fallbackRoles: RoleOption[] = [
  { _id: "admin", name: "admin", label: roleLabels.admin },
  { _id: "manager", name: "manager", label: roleLabels.manager },
  { _id: "customer", name: "customer", label: roleLabels.customer },
];

function toRoleKey(name: string): UserRoleKey {
  const key = name.trim().toLowerCase();
  if (key === "admin") return "admin";
  if (key === "customer") return "customer";
  return "manager";
}

function mapDemoUsers(): UserRow[] {
  return initialUsers.map((u) => ({
    ...u,
    roleId: u.role,
    roleLabel: roleLabels[u.role],
    branchId: "",
    isDatabaseBacked: false,
    savedRoleId: u.role,
    savedBranchId: "",
  }));
}

export function UserManagementView({ preset = "all" }: { preset?: UserPreset }) {
  const auth = useAuthSession();
  const config = presetConfig[preset];

  const [users, setUsers] = useState<UserRow[]>(() => mapDemoUsers());
  const [roleOptions, setRoleOptions] = useState<RoleOption[]>(fallbackRoles);
  const [branchOptions, setBranchOptions] = useState<BranchOption[]>(
    branchesData.map((b) => ({ _id: b.name, name: b.name })),
  );
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRoleId, setNewRoleId] = useState<string>("");
  const [newBranchId, setNewBranchId] = useState<string>("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
      })
      .then(() =>
        Promise.all([
          usersApi.list("?limit=100"),
          rolesApi.list().catch(() => ({ roles: [], items: [], data: [] })),
          branchesApi.list().catch(() => ({ items: [], data: [] })),
        ]),
      )
      .then(([uRes, rRes, bRes]) => {
        if (!active) return;

        const coreRoleNames = new Set(["admin", "manager", "customer"]);
        const rawRoles = ((rRes.roles ?? rRes.items ?? rRes.data ?? []) as Record<string, unknown>[]).filter(
          (r) => r._id && r.name && coreRoleNames.has(String(r.name).trim().toLowerCase()),
        );
        const mappedRoles: RoleOption[] =
          rawRoles.length > 0
            ? rawRoles.map((r) => ({
                _id: String(r._id),
                name: String(r.name),
                label: String(r.label ?? r.name),
              }))
            : fallbackRoles;
        setRoleOptions(mappedRoles);

        const defaultRoleOption =
          mappedRoles.find((r) => r.name.toLowerCase() === config.defaultRole) ?? mappedRoles[0];
        if (defaultRoleOption) setNewRoleId((prev) => prev || defaultRoleOption._id);

        const rawBranches = ((bRes.items ?? bRes.data ?? []) as Record<string, unknown>[]).filter(
          (b) => b._id && b.name,
        );
        if (rawBranches.length > 0) {
          setBranchOptions(
            rawBranches.map((b) => ({
              _id: String(b._id),
              name: String(b.name),
            })),
          );
        }

        const rawUsers = Array.isArray(uRes.items) ? uRes.items : [];
        setUsers(
          rawUsers.map((u) => {
            const roleObj = (u.role as Record<string, unknown> | null) ?? {};
            const branchObj = (u.branch as Record<string, unknown> | null) ?? {};
            const roleName = String(roleObj.name ?? "customer");
            const roleId = String(roleObj._id ?? "");
            const branchId = String(branchObj._id ?? "");
            const mappedRole = toRoleKey(roleName);
            return {
              id: String(u._id ?? ""),
              name: String(u.name ?? ""),
              email: String(u.email ?? ""),
              phone: String(u.phone ?? "—"),
              role: mappedRole,
              roleId,
              roleLabel: String(roleObj.label ?? roleLabels[mappedRole]),
              branch: String(branchObj.name ?? (mappedRole === "admin" ? "All Branches" : "Unassigned")),
              branchId,
              status: u.isActive === false ? "Suspended" : "Active",
              joinedAt: String(u.createdAt ?? "").slice(0, 10),
              lastActive: "Synced",
              isDatabaseBacked: true,
              savedRoleId: roleId,
              savedBranchId: branchId,
            };
          }),
        );
      })
      .catch((err) => {
        if (!active) return;
        setNotice({
          tone: "error",
          text: err instanceof Error ? err.message : "Could not load users from Backend API.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [auth, config.defaultRole]);

  const baseUsers = users.filter(config.filter);
  const visibleUsers = baseUsers.filter((user) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      user.name.toLowerCase().includes(q) ||
      user.email.toLowerCase().includes(q) ||
      user.phone.toLowerCase().includes(q) ||
      user.id.toLowerCase().includes(q);
    const matchesRole = roleFilter === "all" || user.roleId === roleFilter || user.role === roleFilter;
    const matchesBranch = branchFilter === "all" || user.branch === branchFilter;
    const matchesStatus = statusFilter === "all" || user.status === statusFilter;
    return matchesSearch && matchesRole && matchesBranch && matchesStatus;
  });

  const activeCount = baseUsers.filter((u) => u.status === "Active").length;
  const invitedCount = baseUsers.filter((u) => u.status === "Invited").length;
  const suspendedCount = baseUsers.filter((u) => u.status === "Suspended").length;

  const handleAddUser = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    setNotice(null);

    const chosenRole = roleOptions.find((r) => r._id === newRoleId) ?? roleOptions[0];
    const chosenBranch = branchOptions.find((b) => b._id === newBranchId);

    if (!auth) {
      setNotice({ tone: "error", text: "Please sign in as Admin to create users in MongoDB." });
      return;
    }

    if (!newPassword || newPassword.length < 8) {
      setNotice({ tone: "error", text: "Password must be at least 8 characters." });
      return;
    }

    setCreating(true);
    try {
      const created = await usersApi.create({
        name: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        ...(newPhone.trim() ? { phone: newPhone.trim() } : {}),
        password: newPassword,
        role: chosenRole._id,
        ...(chosenBranch && /^[0-9a-f]{24}$/i.test(chosenBranch._id) ? { branch: chosenBranch._id } : {}),
      });

      const roleObj = (created.role as Record<string, unknown> | null) ?? {};
      const branchObj = (created.branch as Record<string, unknown> | null) ?? {};
      const roleName = String(roleObj.name ?? chosenRole.name);
      const roleId = String(roleObj._id ?? chosenRole._id);
      const branchId = String(branchObj._id ?? "");
      const mappedRole = toRoleKey(roleName);

      const newRow: UserRow = {
        id: String(created._id ?? ""),
        name: String(created.name ?? newName.trim()),
        email: String(created.email ?? newEmail.trim()),
        phone: String(created.phone ?? (newPhone.trim() || "—")),
        role: mappedRole,
        roleId,
        roleLabel: String(roleObj.label ?? chosenRole.label),
        branch: String(branchObj.name ?? chosenBranch?.name ?? "Unassigned"),
        branchId,
        status: created.isActive === false ? "Suspended" : "Active",
        joinedAt: String(created.createdAt ?? new Date().toISOString()).slice(0, 10),
        lastActive: "Just created",
        isDatabaseBacked: true,
        savedRoleId: roleId,
        savedBranchId: branchId,
      };

      setUsers((prev) => [newRow, ...prev]);
      setNewName("");
      setNewEmail("");
      setNewPhone("");
      setNewPassword("");
      setModalOpen(false);
      setNotice({ tone: "success", text: `Created user ${newRow.name} (${newRow.roleLabel}) ✓` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not create user.",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleSelectRole = (userId: string, nextRoleId: string) => {
    const chosen = roleOptions.find((r) => r._id === nextRoleId);
    if (!chosen) return;
    setUsers((prev) =>
      prev.map((user) =>
        user.id === userId
          ? {
              ...user,
              roleId: chosen._id,
              role: toRoleKey(chosen.name),
              roleLabel: chosen.label,
            }
          : user,
      ),
    );
  };

  const handleSelectBranch = (userId: string, nextBranchId: string) => {
    const chosen = branchOptions.find((b) => b._id === nextBranchId);
    setUsers((prev) =>
      prev.map((user) =>
        user.id === userId
          ? {
              ...user,
              branchId: nextBranchId,
              branch: chosen?.name ?? "Unassigned",
            }
          : user,
      ),
    );
  };

  const handleSaveUserRow = async (user: UserRow) => {
    if (!auth || !user.isDatabaseBacked) {
      setNotice({ tone: "error", text: "Sign in as Admin to save role changes to Backend API." });
      return;
    }

    setSavingId(user.id);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        role: user.roleId,
        branch: user.branchId && /^[0-9a-f]{24}$/i.test(user.branchId) ? user.branchId : null,
      };
      const updated = await usersApi.update(user.id, payload);
      const roleObj = (updated.role as Record<string, unknown> | null) ?? {};
      const branchObj = (updated.branch as Record<string, unknown> | null) ?? {};
      const nextRoleId = String(roleObj._id ?? user.roleId);
      const nextRoleName = String(roleObj.name ?? user.role);
      const nextBranchId = String(branchObj._id ?? user.branchId ?? "");

      setUsers((prev) =>
        prev.map((row) =>
          row.id === user.id
            ? {
                ...row,
                roleId: nextRoleId,
                role: toRoleKey(nextRoleName),
                roleLabel: String(roleObj.label ?? user.roleLabel),
                branchId: nextBranchId,
                branch: String(branchObj.name ?? (nextRoleName === "admin" ? "All Branches" : "Unassigned")),
                savedRoleId: nextRoleId,
                savedBranchId: nextBranchId,
                lastActive: "Updated now",
              }
            : row,
        ),
      );
      setNotice({
        tone: "success",
        text: `Saved role "${String(roleObj.label ?? user.roleLabel)}" for ${user.name} ✓`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update user role.",
      });
    } finally {
      setSavingId(null);
    }
  };

  const toggleStatus = async (user: UserRow) => {
    const nextActive = user.status === "Suspended";
    if (!nextActive && typeof window !== "undefined" && !window.confirm(`Suspend ${user.name}?`)) {
      return;
    }
    if (!auth || !user.isDatabaseBacked) {
      setNotice({ tone: "error", text: "Sign in as Admin to update user status." });
      return;
    }
    setSavingId(user.id);
    setNotice(null);
    try {
      const updated = await usersApi.update(user.id, { isActive: nextActive });
      const activeFlag = typeof updated.isActive === "boolean" ? updated.isActive : nextActive;
      setUsers((prev) =>
        prev.map((row) =>
          row.id === user.id
            ? { ...row, status: activeFlag ? "Active" : "Suspended", lastActive: "Updated now" }
            : row,
        ),
      );
      setNotice({
        tone: "success",
        text: `${user.name} is now ${activeFlag ? "Active" : "Suspended"}.`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update account status.",
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteUser = async (user: UserRow) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete user "${user.name}" (${user.email})?`)) {
      return;
    }
    if (!auth || !user.isDatabaseBacked) return;
    setSavingId(user.id);
    setNotice(null);
    try {
      await usersApi.remove(user.id);
      setUsers((prev) => prev.filter((row) => row.id !== user.id));
      setNotice({ tone: "success", text: `Deleted user ${user.name}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not delete user.",
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <>
      <PageHeader
        title={config.title}
        subtitle={config.subtitle}
        badge={`${baseUsers.length} accounts`}
        actions={
          <button
            type="button"
            onClick={() => setModalOpen((open) => !open)}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-dark"
          >
            {modalOpen ? "Close Form" : "+ Add User"}
          </button>
        }
      />

      {notice && (
        <div
          role="status"
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Total Accounts" value={`${baseUsers.length}`} hint="in this directory" />
        <StatCard label="Active" value={`${activeCount}`} hint="verified & active" />
        <StatCard label="Pending Invites" value={`${invitedCount}`} hint="awaiting password setup" />
        <StatCard label="Suspended" value={`${suspendedCount}`} hint="access revoked" />
      </div>

      {modalOpen && (
        <form onSubmit={handleAddUser} className="card mt-4 border-primary/40">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="card-title">Create New User</h2>
              <p className="mt-0.5 text-xs text-muted">Assign role, password, and optional branch access</p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input
              type="text"
              required
              minLength={2}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Full name *"
              className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary"
            />
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Email address *"
              className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary"
            />
            <input
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Phone (e.g. +919839012345)"
              className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Temporary Password (min 8 chars) *"
              className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary"
            />
            <select
              value={newRoleId}
              onChange={(e) => setNewRoleId(e.target.value)}
              className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-primary"
            >
              {roleOptions.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.label}
                </option>
              ))}
            </select>
            <select
              value={newBranchId}
              onChange={(e) => setNewBranchId(e.target.value)}
              className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-primary"
            >
              <option value="">No Specific Branch</option>
              {branchOptions.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-line px-4 py-2 text-xs font-medium text-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
            >
              {creating ? "Saving…" : "Save User"}
            </button>
          </div>
        </form>
      )}

      <section className="card mt-4">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, phone, or ID..."
            className="h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary sm:min-w-60 sm:flex-1"
          />
          {preset === "all" && (
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-primary"
            >
              <option value="all">All Roles</option>
              {roleOptions.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.label}
                </option>
              ))}
            </select>
          )}
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-primary"
          >
            <option value="all">All Branches</option>
            {branchOptions.map((b) => (
              <option key={b._id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-primary"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Invited">Invited</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>User</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Branch</th>
                <th>Status</th>
                <th>Joined</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-muted">
                    Loading users from Backend API…
                  </td>
                </tr>
              ) : visibleUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted">
                    No users match the current filter.
                  </td>
                </tr>
              ) : (
                visibleUsers.map((user) => {
                  const hasPendingChanges =
                    user.roleId !== user.savedRoleId || user.branchId !== user.savedBranchId;
                  const isBusy = savingId === user.id;
                  const isSelf = auth?.user._id === user.id;

                  return (
                    <tr key={user.id} className={hasPendingChanges ? "bg-[#FAF7F0]" : ""}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-tint text-xs font-semibold text-primary-dark">
                            {user.name
                              .split(" ")
                              .slice(0, 2)
                              .map((part) => part[0])
                              .join("")}
                          </span>
                          <div>
                            <p className="font-semibold">{user.name}</p>
                            <p className="text-xs text-muted">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="text-muted">{user.phone}</td>
                      <td>
                        <select
                          aria-label={`Role for ${user.name}`}
                          value={user.roleId}
                          onChange={(e) => handleSelectRole(user.id, e.target.value)}
                          className="rounded-lg border border-line bg-canvas/60 px-2.5 py-1.5 text-xs font-medium outline-none focus:border-primary"
                        >
                          {roleOptions.map((r) => (
                            <option key={r._id} value={r._id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label={`Branch for ${user.name}`}
                          value={user.branchId}
                          onChange={(e) => handleSelectBranch(user.id, e.target.value)}
                          className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs text-muted outline-none focus:border-primary"
                        >
                          <option value="">Unassigned</option>
                          {branchOptions.map((b) => (
                            <option key={b._id} value={b._id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <Badge tone={statusTone[user.status]}>{user.status}</Badge>
                      </td>
                      <td className="text-muted">{formatDate(user.joinedAt)}</td>
                      <td className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={!hasPendingChanges || isBusy}
                            onClick={() => void handleSaveUserRow(user)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              hasPendingChanges
                                ? "bg-[#0A0A0A] text-[#D4AF37] hover:bg-black"
                                : "border border-line bg-canvas/60 text-muted opacity-50"
                            }`}
                          >
                            {isBusy && hasPendingChanges ? "Saving…" : "Save"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || isSelf}
                            onClick={() => void toggleStatus(user)}
                            className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary-dark disabled:opacity-40"
                          >
                            {user.status === "Suspended" ? "Activate" : "Suspend"}
                          </button>
                          {!isSelf && user.isDatabaseBacked && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteUser(user)}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
