"use client";

import { useCallback, useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import { ApiError, apiClient } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import { shouldShowNoUsers } from "@/lib/user-list-state";
import { useAccess } from "@/components/layout/AccessProvider";

interface OrganizationUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: "ACTIVE" | "DISABLED";
}

interface OrganizationRole {
  id: string;
  name: string;
  permissions: string[];
  isActive: boolean;
  assignable: boolean;
}

interface RolesResponse {
  roles: OrganizationRole[];
  permissionCatalog: string[];
}

export default function OrganizationAccessSettings() {
  const { profile, refresh: refreshAccess } = useAccess();
  const [users, setUsers] = useState<OrganizationUser[]>([]);
  const [roles, setRoles] = useState<OrganizationRole[]>([]);
  const [permissionCatalog, setPermissionCatalog] = useState<string[]>([]);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [roleName, setRoleName] = useState("");
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);

  const canReadUsers = hasPermission(profile?.permissions ?? [], "user:read");
  const canManageRoles = hasPermission(profile?.permissions ?? [], "role:manage");
  const canCreateUsers = hasPermission(profile?.permissions ?? [], "user:create");
  const canDisableUsers = hasPermission(profile?.permissions ?? [], "user:disable");

  const fetchData = useCallback(async () => {
    const [userData, roleData] = await Promise.all([
      apiClient<{ users: OrganizationUser[] }>("/api/users"),
      canManageRoles
        ? apiClient<RolesResponse>("/api/roles")
        : Promise.resolve({ roles: [], permissionCatalog: [] }),
    ]);
    return { users: userData.users, ...roleData };
  }, [canManageRoles]);

  const applyData = useCallback((data: {
    users: OrganizationUser[];
    roles: OrganizationRole[];
    permissionCatalog: string[];
  }) => {
    setUsers(data.users);
    setRoles(data.roles);
    setPermissionCatalog(data.permissionCatalog);
    setSelections(
      Object.fromEntries(data.users.map((user) => [user.id, user.role])),
    );
    setInviteRole((previous) => previous || data.roles[0]?.id || "");
  }, []);

  const loadData = useCallback(async () => {
    if (!canReadUsers) return;
    setLoading(true);
    setError("");
    try {
      applyData(await fetchData());
      setLoaded(true);
    } catch (cause) {
      setLoaded(false);
      setError(cause instanceof ApiError || cause instanceof Error
        ? cause.message
        : "Unable to load organization access settings.");
    } finally {
      setLoading(false);
    }
  }, [applyData, canReadUsers, fetchData]);

  useEffect(() => {
    if (!canReadUsers) return;
    let active = true;
    fetchData()
      .then((data) => {
        if (active) {
          setError("");
          applyData(data);
          setLoaded(true);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoaded(false);
          setError(cause instanceof ApiError || cause instanceof Error
            ? cause.message
            : "Unable to load organization access settings.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyData, canReadUsers, fetchData]);

  const saveRole = async (userId: string) => {
    const role = selections[userId];
    if (!role) return;
    setError("");
    setNotice("");
    try {
      await apiClient(`/api/users/${encodeURIComponent(userId)}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      setNotice("User role updated.");
      await loadData();
      await refreshAccess();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update role.");
    }
  };

  const addUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setInviteLink("");
    try {
      const result = await apiClient<{
        added?: boolean;
        invited?: boolean;
        invitePath?: string;
      }>("/api/users/invite", {
        method: "POST",
        body: JSON.stringify({ email, role: inviteRole }),
      });
      setEmail("");
      if (result.invited && result.invitePath) {
        const link = `${window.location.origin}${result.invitePath}`;
        setInviteLink(link);
        setNotice("Invitation created. Share this link with the new user so they can set a password.");
      } else {
        setNotice("Existing account added to this organization.");
      }
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not invite user.");
    }
  };

  const setUserStatus = async (user: OrganizationUser) => {
    const status = user.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    setError("");
    setNotice("");
    try {
      await apiClient(`/api/users/${encodeURIComponent(user.id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice(`Account ${status.toLowerCase()}.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update account.");
    }
  };

  const createRole = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      await apiClient(
        editingRoleId
          ? `/api/roles/${encodeURIComponent(editingRoleId)}`
          : "/api/roles",
        {
        method: editingRoleId ? "PATCH" : "POST",
        body: JSON.stringify({ name: roleName, permissions: selectedPermissions }),
        },
      );
      setRoleName("");
      setEditingRoleId(null);
      setSelectedPermissions([]);
      setNotice(editingRoleId ? "Custom role updated." : "Custom role created.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create role.");
    }
  };

  const deleteRole = async (role: OrganizationRole) => {
    setError("");
    setNotice("");
    try {
      await apiClient(`/api/roles/${encodeURIComponent(role.id)}`, {
        method: "DELETE",
      });
      setNotice("Custom role deleted.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete role.");
    }
  };

  if (!canReadUsers) {
    return (
      <p className="rounded-xl border bg-white p-6 text-sm text-slate-600">
        User and role administration is not available for your role.
      </p>
    );
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Access and roles</h1>
        <p className="mt-1 text-sm text-slate-500">
          {profile?.organizationName ?? "Organization"} · changes are checked and audited by the server.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          {!loading && !loaded && (
            <button type="button" onClick={() => void loadData()} className="font-semibold underline">
              Retry
            </button>
          )}
        </div>
      )}
      {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}

      {loading && !loaded ? (
        <p className="rounded-xl border bg-white p-6 text-sm text-slate-500">Loading access settings...</p>
      ) : !loaded ? null : (
        <>
      {inviteLink && (
        <div className="flex flex-col gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 sm:flex-row sm:items-center">
          <input
            readOnly
            value={inviteLink}
            aria-label="Invitation link"
            className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-slate-700"
          />
          <button
            type="button"
            onClick={() => void navigator.clipboard?.writeText(inviteLink)}
            className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Copy link
          </button>
        </div>
      )}

      {canCreateUsers && canManageRoles && (
        <form onSubmit={addUser} className="flex flex-col gap-3 rounded-xl border bg-white p-5 sm:flex-row">
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email address to invite"
            className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm"
          />
          <select
            value={inviteRole}
            onChange={(event) => setInviteRole(event.target.value)}
            required
            className="rounded-lg border px-3 py-2 text-sm"
          >
            {roles.filter((role) => role.assignable).map((role) => (
              <option key={role.id} value={role.id}>{role.name}</option>
            ))}
          </select>
          <Button type="submit" disabled={loading || !inviteRole}>Invite user</Button>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              {(canManageRoles || canDisableUsers) && <th className="px-4 py-3">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((user) => (
              <tr key={user.id}>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{user.name}</div>
                  <div className="text-slate-500">{user.email}</div>
                </td>
                <td className="px-4 py-3">
                  {canManageRoles ? (
                    <select
                      value={selections[user.id] ?? user.role}
                      onChange={(event) => setSelections((previous) => ({
                        ...previous,
                        [user.id]: event.target.value,
                      }))}
                      className="rounded-md border px-2 py-1"
                    >
                      {!roles.some((role) => role.id === user.role) && (
                        <option value={user.role}>{user.role}</option>
                      )}
                      {roles.filter((role) => role.assignable).map((role) => (
                        <option key={role.id} value={role.id}>{role.name}</option>
                      ))}
                    </select>
                  ) : user.role}
                </td>
                <td className="px-4 py-3">{user.status}</td>
                {(canManageRoles || canDisableUsers) && (
                  <td className="space-x-3 px-4 py-3">
                    {canManageRoles && selections[user.id] !== user.role && (
                      <button type="button" onClick={() => void saveRole(user.id)} className="font-semibold text-blue-700">
                        Save role
                      </button>
                    )}
                    {canDisableUsers && (
                      <button type="button" onClick={() => void setUserStatus(user)} className="font-semibold text-red-700">
                        {user.status === "ACTIVE" ? "Disable" : "Enable"}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {shouldShowNoUsers(loading, users.length, loaded) && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No organization members found.</td></tr>
            )}
          </tbody>
        </table>
        {loading && <p className="p-4 text-sm text-slate-500">Loading members...</p>}
      </div>

      {canManageRoles && (
        <div className="space-y-5">
          <div className="rounded-xl border bg-white p-5">
            <h2 className="font-semibold text-slate-900">Custom roles</h2>
            <div className="mt-3 divide-y">
              {roles.filter((role) => role.id !== role.name).map((role) => (
                <div key={role.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-slate-900">{role.name}</p>
                    <p className="text-xs text-slate-500">{role.permissions.length} permissions · {role.isActive ? "Active" : "Inactive"}</p>
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoleId(role.id);
                        setRoleName(role.name);
                        setSelectedPermissions(role.permissions);
                      }}
                      className="text-sm font-semibold text-blue-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteRole(role)}
                      className="text-sm font-semibold text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {roles.every((role) => role.id === role.name) && (
                <p className="py-3 text-sm text-slate-500">No custom roles yet.</p>
              )}
            </div>
          </div>

          <form onSubmit={createRole} className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-slate-900">
            {editingRoleId ? "Edit custom role" : "Create a custom role"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">You can grant only permissions you already have.</p>
          <input
            required
            minLength={2}
            maxLength={80}
            value={roleName}
            onChange={(event) => setRoleName(event.target.value)}
            placeholder="Role name"
            className="mt-4 w-full max-w-md rounded-lg border px-3 py-2 text-sm"
          />
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {permissionCatalog.map((permission) => (
              <label key={permission} className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={selectedPermissions.includes(permission)}
                  onChange={(event) => setSelectedPermissions((previous) =>
                    event.target.checked
                      ? [...previous, permission]
                      : previous.filter((item) => item !== permission),
                  )}
                />
                {permission}
              </label>
            ))}
          </div>
          <div className="mt-5 flex gap-3">
            <Button type="submit" disabled={loading || !roleName.trim()}>
              {editingRoleId ? "Save role" : "Create role"}
            </Button>
            {editingRoleId && (
              <Button
                type="button"
                className="bg-slate-200 text-slate-800"
                onClick={() => {
                  setEditingRoleId(null);
                  setRoleName("");
                  setSelectedPermissions([]);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
          </form>
        </div>
      )}
        </>
      )}
    </section>
  );
}
