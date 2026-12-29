"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import {
  authApi,
  branchesApi,
  getAuthSession,
  rolesApi,
  setAuthSession,
  useAuthSession,
  usersApi,
} from "@/lib/apiClient";
import {
  DEFAULT_MANAGER_SIDEBAR_PAGES,
  getAdminSidebarPermissionSections,
  getAllAdminSidebarHrefs,
} from "@/lib/navigation";

type RoleRecord = {
  id: string;
  name: "admin" | "manager";
  label: string;
  description: string;
  permissions: string[];
  sidebarPages: string[];
};

type ManagerUserRecord = {
  _id: string;
  name: string;
  email: string;
  phone: string;
  branchId: string;
  branchName: string;
  isActive: boolean;
  sidebarPages: string[] | null;
};

type BranchOption = {
  _id: string;
  name: string;
};

type SelectionTarget =
  | { kind: "role"; id: string; name: "admin" | "manager" }
  | { kind: "user"; id: string };

const ADMIN_AND_MANAGER = new Set(["admin", "manager"]);

function mapManagerRecord(u: Record<string, unknown>): ManagerUserRecord {
  const branchObj = typeof u.branch === "object" && u.branch ? (u.branch as Record<string, unknown>) : null;
  return {
    _id: String(u._id ?? ""),
    name: String(u.name ?? "Unnamed Manager"),
    email: String(u.email ?? ""),
    phone: String(u.phone ?? ""),
    branchId: String(branchObj?._id ?? (typeof u.branch === "string" ? u.branch : "")),
    branchName: String(branchObj?.name ?? "All / Head Office"),
    isActive: typeof u.isActive === "boolean" ? u.isActive : true,
    sidebarPages: Array.isArray(u.sidebarPages) ? (u.sidebarPages as string[]) : null,
  };
}

export function RolePermissionsView() {
  const auth = useAuthSession();
  const sections = useMemo(() => getAdminSidebarPermissionSections(), []);
  const allAdminHrefs = useMemo(() => getAllAdminSidebarHrefs(), []);

  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [managers, setManagers] = useState<ManagerUserRecord[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [target, setTarget] = useState<SelectionTarget>({ kind: "role", id: "", name: "manager" });
  const [draftPages, setDraftPages] = useState<string[]>(DEFAULT_MANAGER_SIDEBAR_PAGES);
  const [searchPage, setSearchPage] = useState("");
  const [searchManager, setSearchManager] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [showAddManager, setShowAddManager] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newBranchId, setNewBranchId] = useState("");
  const [creatingManager, setCreatingManager] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const targetName = target.kind === "role" ? target.name : "";

  const loadFromBackend = useCallback(
    async (preserveSelection = true) => {
      if (!auth) return;
      try {
        const [roleRes, branchRes] = await Promise.all([rolesApi.list(), branchesApi.list()]);

        const rawRoles = (roleRes.roles ?? roleRes.items ?? roleRes.data ?? []) as Record<string, unknown>[];
        const mappedRoles: RoleRecord[] = rawRoles
          .filter((r) => ADMIN_AND_MANAGER.has(String(r.name ?? "").trim().toLowerCase()))
          .sort((a, b) => (String(a.name) === "admin" ? -1 : String(b.name) === "admin" ? 1 : 0))
          .map((r) => {
            const name = String(r.name ?? "").trim().toLowerCase() === "admin" ? "admin" : "manager";
            const savedPages = Array.isArray(r.sidebarPages) ? (r.sidebarPages as string[]) : [];
            return {
              id: String(r._id ?? ""),
              name,
              label: name === "admin" ? "Admin" : "Manager (Default Role)",
              description:
                name === "admin"
                  ? "Unrestricted access to every Admin sidebar section, page & subpage."
                  : "Default Admin sidebar access inherited by managers unless customized individually.",
              permissions: Array.isArray(r.permissions) ? (r.permissions as string[]) : [],
              sidebarPages: name === "admin" ? ["*"] : savedPages,
            };
          });

        setRoles(mappedRoles);

        const rawBranches = (branchRes.items ?? branchRes.data ?? []) as Record<string, unknown>[];
        setBranches(
          rawBranches
            .filter((b) => b._id && b.name)
            .map((b) => ({ _id: String(b._id), name: String(b.name) })),
        );

        const managerRoleRecord = mappedRoles.find((r) => r.name === "manager");
        const roleFilter = managerRoleRecord?.id ? `&role=${encodeURIComponent(managerRoleRecord.id)}` : "";

        const firstUsersPage = (await usersApi.list(`?limit=100&page=1${roleFilter}`)) as {
          items?: Record<string, unknown>[];
          totalPages?: number;
        };
        const allUserDocs = [...(firstUsersPage.items ?? [])];
        const totalPages = Number(firstUsersPage.totalPages ?? 1);
        if (totalPages > 1) {
          const rest = await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, idx) =>
              usersApi.list(`?limit=100&page=${idx + 2}${roleFilter}`),
            ),
          );
          for (const pageRes of rest) {
            if (Array.isArray(pageRes.items)) allUserDocs.push(...pageRes.items);
          }
        }

        const mappedManagers = allUserDocs
          .filter((u) => {
            const roleObj = typeof u.role === "object" && u.role ? (u.role as Record<string, unknown>) : null;
            return String(roleObj?.name ?? "").trim().toLowerCase() === "manager";
          })
          .map(mapManagerRecord);

        setManagers(mappedManagers);

        if (!preserveSelection || !target.id) {
          if (managerRoleRecord) {
            setTarget({ kind: "role", id: managerRoleRecord.id, name: "manager" });
            setDraftPages(managerRoleRecord.sidebarPages);
          }
        } else if (target.kind === "role") {
          const updatedRole = mappedRoles.find((r) => r.id === target.id || r.name === targetName);
          if (updatedRole) {
            setTarget({ kind: "role", id: updatedRole.id, name: updatedRole.name });
            setDraftPages(updatedRole.name === "admin" ? allAdminHrefs : updatedRole.sidebarPages);
          }
        } else {
          const updatedUser = mappedManagers.find((m) => m._id === target.id);
          if (updatedUser) {
            setDraftPages(updatedUser.sidebarPages ?? managerRoleRecord?.sidebarPages ?? []);
          } else if (managerRoleRecord) {
            setTarget({ kind: "role", id: managerRoleRecord.id, name: "manager" });
            setDraftPages(managerRoleRecord.sidebarPages);
          }
        }
      } catch (err) {
        setNotice({
          tone: "error",
          text: err instanceof Error ? err.message : "Failed to load roles and managers from Backend API.",
        });
      } finally {
        setLoading(false);
      }
    },
    [allAdminHrefs, auth, target.id, target.kind, targetName],
  );

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setLoading(true);
        void loadFromBackend(false);
      }
    });
    return () => {
      active = false;
    };
    // Initial fetch on mount / auth ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

  const syncCurrentAuthIfNeeded = async () => {
    try {
      const meRes = await authApi.me();
      const fresh = getAuthSession();
      const resolvedUser = meRes.user ?? meRes.data ?? (meRes._id ? meRes : undefined);
      if (fresh && resolvedUser) {
        setAuthSession({ accessToken: fresh.accessToken, user: resolvedUser });
      }
    } catch {
      // Non-fatal session refresh
    }
  };

  const managerRole = roles.find((r) => r.name === "manager") ?? null;
  const selectedRole = target.kind === "role" ? roles.find((r) => r.name === target.name) ?? null : null;
  const selectedManager = target.kind === "user" ? managers.find((m) => m._id === target.id) ?? null : null;
  const isAdminSelected = target.kind === "role" && target.name === "admin";

  const selectRole = (role: RoleRecord) => {
    setNotice(null);
    setTarget({ kind: "role", id: role.id, name: role.name });
    setDraftPages(role.name === "admin" ? allAdminHrefs : [...role.sidebarPages]);
  };

  const selectManager = (manager: ManagerUserRecord) => {
    setNotice(null);
    setTarget({ kind: "user", id: manager._id });
    setDraftPages(
      Array.isArray(manager.sidebarPages)
        ? [...manager.sidebarPages]
        : [...(managerRole?.sidebarPages ?? [])],
    );
  };

  const togglePage = (href: string) => {
    if (isAdminSelected) return;
    setDraftPages((prev) => (prev.includes(href) ? prev.filter((p) => p !== href) : [...prev, href]));
  };

  const toggleSection = (hrefs: string[]) => {
    if (isAdminSelected) return;
    const allChecked = hrefs.every((href) => draftPages.includes(href));
    if (allChecked) {
      setDraftPages((prev) => prev.filter((p) => !hrefs.includes(p)));
    } else {
      setDraftPages((prev) => Array.from(new Set([...prev, ...hrefs])));
    }
  };

  const handleSave = async (overridePages?: string[]) => {
    if (!auth || isAdminSelected) return;
    setSaving(true);
    setNotice(null);
    try {
      const cleanPages = Array.from(new Set(overridePages ?? draftPages));
      if (target.kind === "role") {
        const roleId = target.id || managerRole?.id || "";
        if (!/^[0-9a-f]{24}$/i.test(roleId)) {
          throw new Error("Manager role ID is missing. Click Refresh from Backend and try again.");
        }
        const updated = await rolesApi.update(roleId, { sidebarPages: cleanPages });
        const saved = Array.isArray(updated.sidebarPages) ? (updated.sidebarPages as string[]) : cleanPages;
        setRoles((prev) =>
          prev.map((r) =>
            r.id === roleId
              ? {
                  ...r,
                  sidebarPages: saved,
                  permissions: Array.isArray(updated.permissions) ? (updated.permissions as string[]) : r.permissions,
                }
              : r,
          ),
        );
        setDraftPages(saved);
        setNotice({
          tone: "success",
          text: `Saved Manager Role default (${saved.length} Admin sidebar pages) to MongoDB.`,
        });
      } else {
        const updated = await usersApi.update(target.id, { sidebarPages: cleanPages });
        const mapped = mapManagerRecord(updated);
        setManagers((prev) => prev.map((m) => (m._id === target.id ? mapped : m)));
        setDraftPages(mapped.sidebarPages ?? cleanPages);
        setNotice({
          tone: "success",
          text: `Saved custom sidebar access for ${mapped.name} (${cleanPages.length} pages) to MongoDB.`,
        });
        if (auth.user._id === target.id) {
          await syncCurrentAuthIfNeeded();
        }
      }
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save sidebar access.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetManagerToDefault = async () => {
    if (!auth || !selectedManager) return;
    setSaving(true);
    setNotice(null);
    try {
      const updated = await usersApi.update(selectedManager._id, { sidebarPages: null });
      const mapped = mapManagerRecord(updated);
      setManagers((prev) => prev.map((m) => (m._id === selectedManager._id ? mapped : m)));
      setDraftPages([...(managerRole?.sidebarPages ?? [])]);
      setNotice({
        tone: "success",
        text: `${mapped.name} now inherits the default Manager Role sidebar access.`,
      });
      if (auth.user._id === selectedManager._id) {
        await syncCurrentAuthIfNeeded();
      }
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not reset manager access.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleManagerActive = async (manager: ManagerUserRecord) => {
    setTogglingId(manager._id);
    setNotice(null);
    try {
      const updated = await usersApi.update(manager._id, { isActive: !manager.isActive });
      const mapped = mapManagerRecord(updated);
      setManagers((prev) => prev.map((m) => (m._id === manager._id ? mapped : m)));
      setNotice({
        tone: "success",
        text: `${mapped.name} is now ${mapped.isActive ? "Active" : "Suspended"}.`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update manager status.",
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleCreateManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerRole?.id) {
      setNotice({ tone: "error", text: "Manager role not loaded from Backend API yet." });
      return;
    }
    setCreatingManager(true);
    setNotice(null);
    try {
      const created = await usersApi.create({
        name: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        ...(newPhone.trim() ? { phone: newPhone.trim() } : {}),
        role: managerRole.id,
        ...(newBranchId ? { branch: newBranchId } : {}),
      });
      const mapped = mapManagerRecord(created);
      setManagers((prev) => [mapped, ...prev]);
      setTarget({ kind: "user", id: mapped._id });
      setDraftPages([...(managerRole.sidebarPages ?? DEFAULT_MANAGER_SIDEBAR_PAGES)]);
      setNewName("");
      setNewEmail("");
      setNewPhone("");
      setNewPassword("");
      setNewBranchId("");
      setShowAddManager(false);
      setNotice({
        tone: "success",
        text: `Created manager ${mapped.name}. Select their Admin sidebar pages and click Save Sidebar Access.`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not create manager account.",
      });
    } finally {
      setCreatingManager(false);
    }
  };

  const query = searchPage.trim().toLowerCase();
  const visibleSections = sections
    .map((sec) => ({
      ...sec,
      items: sec.items.filter(
        (item) =>
          !query ||
          item.label.toLowerCase().includes(query) ||
          item.href.toLowerCase().includes(query) ||
          sec.title.toLowerCase().includes(query),
      ),
    }))
    .filter((sec) => sec.items.length > 0);

  const filteredManagers = managers.filter((m) => {
    const q = searchManager.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.branchName.toLowerCase().includes(q)
    );
  });

  const customManagersCount = managers.filter((m) => Array.isArray(m.sidebarPages)).length;
  const activeCount = isAdminSelected ? allAdminHrefs.length : draftPages.length;

  return (
    <>
      <PageHeader
        title="Role & Sidebar Access"
        subtitle="Appoint Admin sidebar pages & subpages to the Manager role or customize each Manager account via Backend API"
        badge="Admin & Manager Access"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setLoading(true);
                void loadFromBackend(true);
              }}
              className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary disabled:opacity-50"
            >
              {loading ? "Syncing…" : "Refresh from Backend"}
            </button>
            <button
              type="button"
              onClick={() => setShowAddManager((v) => !v)}
              className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
            >
              {showAddManager ? "Close New Manager" : "+ Add Manager"}
            </button>
          </div>
        }
      />

      {notice && (
        <div
          role="status"
          className={`mb-4 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {showAddManager && (
        <form onSubmit={(e) => void handleCreateManager(e)} className="card mb-4 border-primary/40 bg-canvas/30">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Create New Manager Account</h2>
            <span className="text-xs text-muted">Saved directly to POST /api/v1/users</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Full Name *"
              className="h-9 rounded-lg border border-line bg-white px-3 text-xs outline-none focus:border-primary"
            />
            <input
              required
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Email Address *"
              className="h-9 rounded-lg border border-line bg-white px-3 text-xs outline-none focus:border-primary"
            />
            <input
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Phone (+91...)"
              className="h-9 rounded-lg border border-line bg-white px-3 text-xs outline-none focus:border-primary"
            />
            <input
              required
              minLength={8}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Password (min 8 chars) *"
              className="h-9 rounded-lg border border-line bg-white px-3 text-xs outline-none focus:border-primary"
            />
            <select
              value={newBranchId}
              onChange={(e) => setNewBranchId(e.target.value)}
              className="h-9 rounded-lg border border-line bg-white px-3 text-xs outline-none focus:border-primary"
            >
              <option value="">All / Head Office</option>
              {branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddManager(false)}
              className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingManager}
              className="rounded-lg bg-[#0A0A0A] px-4 py-1.5 text-xs font-semibold text-[#D4AF37] disabled:opacity-50"
            >
              {creatingManager ? "Creating…" : "Create Manager"}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Admin Sidebar Pages" value={`${allAdminHrefs.length}`} hint="across 7 admin sections" />
        <StatCard label="Manager Accounts" value={`${managers.length}`} hint={`${customManagersCount} with custom access`} />
        <StatCard
          label="Selected Access"
          value={`${activeCount} / ${allAdminHrefs.length}`}
          hint={
            selectedManager
              ? `${selectedManager.name} (${selectedManager.sidebarPages ? "Custom" : "Role Default"})`
              : selectedRole?.label ?? "Loading…"
          }
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* Left Panel: Admin & Manager Roles + Individual Manager Accounts */}
        <aside className="space-y-4 lg:col-span-4">
          <section className="card">
            <h2 className="card-title mb-3">1. Core Dashboard Roles</h2>
            {loading && roles.length === 0 ? (
              <p className="text-xs text-muted">Loading roles from Backend API…</p>
            ) : (
              <ul className="space-y-2">
                {roles.map((role) => {
                  const isSelected = target.kind === "role" && target.name === role.name;
                  return (
                    <li key={role.id || role.name}>
                      <button
                        type="button"
                        onClick={() => selectRole(role)}
                        className={`w-full rounded-xl border p-3 text-left transition-colors ${
                          isSelected ? "border-primary bg-tint/60" : "border-line bg-white hover:bg-canvas"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{role.label}</span>
                          <Badge tone={role.name === "admin" ? "gold" : "slate"}>
                            {role.name === "admin" ? "All Pages (*)" : `${role.sidebarPages.length} pages`}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted">{role.description}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="card-title">2. Individual Managers</h2>
              <Badge tone="slate">{managers.length}</Badge>
            </div>
            <p className="mb-3 text-xs text-muted">
              Click any manager to assign custom Admin sidebar pages different from other managers.
            </p>

            {managers.length > 3 && (
              <input
                type="search"
                value={searchManager}
                onChange={(e) => setSearchManager(e.target.value)}
                placeholder="Search manager by name, email or branch…"
                className="mb-3 h-9 w-full rounded-lg border border-line bg-canvas/40 px-3 text-xs outline-none focus:border-primary"
              />
            )}

            {loading ? (
              <p className="text-xs text-muted">Loading manager accounts…</p>
            ) : filteredManagers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted">
                No manager accounts found. Use + Add Manager above to create one.
              </p>
            ) : (
              <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {filteredManagers.map((manager) => {
                  const isSelected = target.kind === "user" && target.id === manager._id;
                  const isCustom = Array.isArray(manager.sidebarPages);
                  return (
                    <li key={manager._id} className="rounded-xl border border-line bg-white">
                      <button
                        type="button"
                        onClick={() => selectManager(manager)}
                        className={`w-full rounded-t-xl p-3 text-left transition-colors ${
                          isSelected ? "bg-tint/60" : "hover:bg-canvas"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">{manager.name}</span>
                          <Badge tone={isCustom ? "gold" : "slate"}>
                            {isCustom ? `Custom (${manager.sidebarPages?.length ?? 0})` : "Inherits Role"}
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-muted">{manager.email}</p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-primary-dark">{manager.branchName}</span>
                          <span className={manager.isActive ? "text-emerald-700" : "text-rose-600"}>
                            {manager.isActive ? "Active" : "Suspended"}
                          </span>
                        </div>
                      </button>
                      <div className="flex items-center justify-between border-t border-line/70 px-3 py-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => selectManager(manager)}
                          className="font-semibold text-primary-dark hover:underline"
                        >
                          Edit Pages
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === manager._id}
                          onClick={() => void handleToggleManagerActive(manager)}
                          className="font-medium text-muted hover:text-ink disabled:opacity-50"
                        >
                          {togglingId === manager._id
                            ? "Updating…"
                            : manager.isActive
                              ? "Suspend Account"
                              : "Activate Account"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>

        {/* Right Panel: Admin Sidebar Pages & Subpages Checklist */}
        <section className="card lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold">
                  {selectedManager
                    ? `${selectedManager.name} · Sidebar Access`
                    : `${selectedRole?.label ?? "Manager"} · Sidebar Access`}
                </h2>
                {selectedManager && (
                  <Badge tone={selectedManager.sidebarPages ? "gold" : "slate"}>
                    {selectedManager.sidebarPages ? "Custom Per-Manager Override" : "Inheriting Manager Role Default"}
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-muted">
                {isAdminSelected
                  ? "Admin has permanent unrestricted access to every Admin sidebar page & subpage."
                  : selectedManager
                    ? `Appoint specific Admin sidebar pages for ${selectedManager.name}. Saves to PATCH /api/v1/users/${selectedManager._id}.`
                    : `Appoint Admin sidebar pages for the default Manager Role. Saves to PATCH /api/v1/roles/${managerRole?.id ?? "..."}.`}
              </p>
            </div>

            {isAdminSelected ? (
              <Badge tone="gold">Full Admin Sidebar Access (*)</Badge>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {selectedManager?.sidebarPages ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleResetManagerToDefault()}
                    className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:border-primary disabled:opacity-50"
                  >
                    Reset to Manager Default
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave(DEFAULT_MANAGER_SIDEBAR_PAGES)}
                    className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:border-primary disabled:opacity-50"
                  >
                    Reset Recommended Default
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving || loading}
                  onClick={() => void handleSave()}
                  className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-black disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save Sidebar Access"}
                </button>
              </div>
            )}
          </div>

          {/* Search & Bulk Actions */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <input
              type="search"
              value={searchPage}
              onChange={(e) => setSearchPage(e.target.value)}
              placeholder="Filter Admin sidebar pages or routes (e.g. products, orders, transactions)…"
              className="h-9 min-w-[240px] flex-1 rounded-lg border border-line bg-canvas/40 px-3 text-xs outline-none focus:border-primary"
            />
            {!isAdminSelected && (
              <div className="flex flex-wrap items-center gap-2">
                {selectedManager && managers.length > 1 && (
                  <select
                    aria-label="Copy sidebar access from another manager"
                    defaultValue=""
                    onChange={(e) => {
                      const source = managers.find((m) => m._id === e.target.value);
                      if (source) {
                        setDraftPages(
                          Array.isArray(source.sidebarPages)
                            ? [...source.sidebarPages]
                            : [...(managerRole?.sidebarPages ?? [])],
                        );
                      }
                      e.target.value = "";
                    }}
                    className="h-8 rounded-lg border border-line bg-white px-2 text-xs text-ink outline-none focus:border-primary"
                  >
                    <option value="">Copy from manager…</option>
                    {managers
                      .filter((m) => m._id !== selectedManager._id)
                      .map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setDraftPages([...allAdminHrefs])}
                  className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary"
                >
                  Select all pages
                </button>
                <button
                  type="button"
                  onClick={() => setDraftPages([])}
                  className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:border-rose-300"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {/* Admin Sidebar Sections & Pages Grid */}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {visibleSections.map((section) => {
              const sectionHrefs = section.items.map((item) => item.href);
              const checkedInSection = isAdminSelected
                ? sectionHrefs.length
                : sectionHrefs.filter((href) => draftPages.includes(href)).length;
              const allSectionChecked = checkedInSection === sectionHrefs.length;

              return (
                <div key={section.title} className="rounded-xl border border-line bg-canvas/40 p-4">
                  <div className="flex items-center justify-between gap-2 border-b border-line/70 pb-2.5">
                    <div>
                      <h3 className="text-xs font-semibold tracking-wider text-primary-dark uppercase">
                        {section.title}
                      </h3>
                      <p className="text-[11px] text-muted">
                        {checkedInSection} of {sectionHrefs.length} selected
                      </p>
                    </div>
                    {!isAdminSelected && (
                      <button
                        type="button"
                        onClick={() => toggleSection(sectionHrefs)}
                        className="rounded-md border border-line bg-white px-2 py-1 text-[11px] font-medium text-ink hover:border-primary"
                      >
                        {allSectionChecked ? "Uncheck all" : "Select all"}
                      </button>
                    )}
                  </div>

                  <ul className="mt-3 space-y-2.5">
                    {section.items.map((item) => {
                      const checked = isAdminSelected || draftPages.includes(item.href);
                      return (
                        <li key={item.href}>
                          <label
                            className={`flex items-start gap-2.5 text-sm ${
                              isAdminSelected ? "opacity-80" : "cursor-pointer"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isAdminSelected}
                              onChange={() => togglePage(item.href)}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block text-xs font-medium text-ink">{item.label}</span>
                              <span className="block font-mono text-[11px] text-muted">
                                {item.href}
                                {item.subpageNote ? ` · ${item.subpageNote}` : ""}
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
