import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { logout as logoutAction } from "./store/authSlice";
import { toggleTheme } from "./store/themeSlice";
import { toggleSidebar } from "./store/uiSlice";
import {
  LayoutDashboard, Users, GraduationCap, UserCheck, Bell, LogOut, ChevronDown,
  CheckCircle2, AlertCircle, Loader2, BookOpen, CalendarDays, Menu, Moon, Sun,
} from "lucide-react";
import { Avatar, LoadingNote, Modal } from "./ui";
import {
  API, BADGE, EMPTY_USER, JSON_HEADERS, LARGE_COUNT, ROLE_STYLE, ROLES, TEST_MODE,
  USERS_URL, VIEWS, fullName, isRemote, request, toSchoolUser,
} from "./utils";


const loadOverview = () => import("./Overview");
const loadUsersTable = () => import("./UsersTable");
const loadUserForm = () => import("./UserForm");
const Overview = lazy(loadOverview);
const UsersTable = lazy(loadUsersTable);
const UserForm = lazy(loadUserForm);


const preloadTable = () => {
  loadUsersTable();
  loadUserForm();
};


const NO_USERS = [];

const MENU = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["all", "All Users", Users],
  ["student", "Students", GraduationCap],
  ["teacher", "Teachers", UserCheck],
];

function ShellInner() {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();

  
  const currentUser = useSelector((s) => s.auth.user);
  const themeMode = useSelector((s) => s.theme.mode);
  const sidebarOpen = useSelector((s) => s.ui.sidebarOpen);

  
  const [page, setPage] = useState(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    return VIEWS.includes(v) ? v : "dashboard";
  });

  const go = useCallback((k) => {
    setPage(k);
    const q = k === "dashboard" ? "" : `?view=${k}`;
    window.history.pushState(null, "", window.location.pathname + q);
  }, []);

  
  useEffect(() => {
    const onPop = () => {
      const v = new URLSearchParams(window.location.search).get("view");
      setPage(VIEWS.includes(v) ? v : "dashboard");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const [form, setForm] = useState(null);
  const [viewUser, setViewUser] = useState(null);
  const [delUser, setDelUser] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);

  
  const {
    data: users = NO_USERS,
    isLoading: loading,
    isError: error,
    error: queryError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["users", TEST_MODE],
    queryFn: async ({ signal }) => {
      
      if (TEST_MODE === "slow") await new Promise((r) => setTimeout(r, 3000));
      if (TEST_MODE === "empty") return [];
      if (TEST_MODE === "403") throw Object.assign(new Error("Forbidden"), { status: 403 });
      if (TEST_MODE === "500") throw Object.assign(new Error("Server error"), { status: 500 });
      if (TEST_MODE === "network") throw Object.assign(new Error("Network error"), { network: true });
      if (TEST_MODE === "large") {
       
        const { makeLargeUsers } = await import("./testData");
        return makeLargeUsers(LARGE_COUNT);
      }
      
      const d = await request(USERS_URL, { signal });
      return d.users.map(toSchoolUser);
    },
    networkMode: "always",
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: (count, err) => err?.status !== 401 && err?.status !== 403 && count < 1,
  });

  
  const load = useCallback(() => refetch(), [refetch]);

  
  const setUsers = useCallback(
    (fn) => queryClient.setQueryData(["users", TEST_MODE], (old = []) => fn(old)),
    [queryClient]
  );

  const logout = useCallback(() => {
    dispatch(logoutAction());
    queryClient.removeQueries({ queryKey: ["users"] });
    window.history.replaceState(null, "", window.location.pathname);
  }, [dispatch, queryClient]);

  
  useEffect(() => {
    if (queryError?.status === 401) logout();
  }, [queryError, logout]);

  const timer = useRef();

  const notify = useCallback((text, bad = false) => {
    clearTimeout(timer.current);
    setToast({ text, bad });
    timer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  
  const openAdd = useCallback(
    (role) => setForm({ mode: "create", data: { ...EMPTY_USER, role } }),
    []
  );
  const openEdit = useCallback((u) => setForm({ mode: "edit", data: u }), []);
  const closeForm = useCallback(() => setForm(null), []);

 
  const save = async (draft) => {
    const d = {
      ...draft,
      firstName: draft.firstName.trim(),
      email: draft.email.trim().toLowerCase(),
      age: Number(draft.age),
    };

    if (users.some((u) => u.id !== d.id && u.email === d.email)) {
      notify("This email is already used by another user", true);
      return;
    }

    setSaving(true);

    try {
      if (form.mode === "create") {
        await request(`${API}/add`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify(d),
        });

        setUsers((p) => [{ ...d, id: Math.max(208, ...p.map((u) => u.id)) + 1 }, ...p]);

        notify("User created successfully");
      } else {
        if (isRemote(d.id)) {
          await request(`${API}/${d.id}`, {
            method: "PUT",
            headers: JSON_HEADERS,
            body: JSON.stringify(d),
          });
        }

        setUsers((p) => p.map((u) => (u.id === d.id ? { ...u, ...d } : u)));

        notify("User updated successfully");
      }

      setForm(null);
    } catch {
      notify("Something went wrong. Try again.", true);
    }

    setSaving(false);
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      if (isRemote(delUser.id)) {
        await request(`${API}/${delUser.id}`, { method: "DELETE" });
      }
      setUsers((p) => p.filter((u) => u.id !== delUser.id));
      notify("User deleted successfully");
    } catch {
      notify("Delete failed. Try again.", true);
    }
    setDeleting(false);
    setDelUser(null);
  };

  
  const today = useMemo(
    () =>
      new Date().toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    []
  );

  const userName = currentUser?.name || "Admin";
  const userRole = currentUser?.role || "Admin";

  const title = MENU.find((m) => m[0] === page)[1];

  return (
    <div className="flex min-h-screen bg-page text-body">

      {/* Sidebar (open / closed comes from Redux) */}
      <aside
        className={`${sidebarOpen ? "w-64" : "w-16"} shrink-0 bg-side-bg text-side-text flex flex-col transition-all duration-300`}
      >
        <div className={`flex items-center gap-3 py-5 ${sidebarOpen ? "px-5" : "justify-center px-3"}`}>
          <BookOpen size={38} className="text-logo-icon shrink-0" strokeWidth={2.2} />

          {sidebarOpen && (
            <div>
              <p className="text-brand font-bold text-lg leading-tight">School Management</p>
              <p className="text-xs text-side-text">Admin Dashboard</p>
            </div>
          )}
        </div>

        {sidebarOpen && (
          <p className="px-6 pt-6 pb-3 text-sm tracking-wide text-side-label">MAIN MENU</p>
        )}

        <nav className="pt-4 space-y-1">
          {MENU.map(([k, l, I]) => (
            <button
              key={k}
              onClick={() => go(k)}
              onMouseEnter={k === "dashboard" ? undefined : preloadTable}
              onFocus={k === "dashboard" ? undefined : preloadTable}
              title={l}
              className={`w-full flex items-center gap-4 py-3 text-[15px] border-l-4 transition-all duration-200 ${
                sidebarOpen ? "px-6" : "px-4 justify-center"
              } ${
                page === k
                  ? "bg-side-active-bg text-side-active border-side-accent"
                  : "border-transparent hover:bg-side-hover hover:text-side-hover-text"
              }`}
            >
              <I size={22} className="shrink-0" />
              {sidebarOpen && <span>{l}</span>}
            </button>
          ))}
        </nav>

        <div className="mx-4 my-5 border-t border-side-line" />

        <button
          onClick={logout}
          title="Logout"
          className={`flex items-center gap-4 py-3 text-[15px] hover:bg-side-hover hover:text-side-hover-text transition ${
            sidebarOpen ? "px-6" : "px-4 justify-center"
          }`}
        >
          <LogOut size={22} className="shrink-0" />
          {sidebarOpen && <span>Logout</span>}
        </button>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">

        {/* Header */}
        <header className="bg-header-bg px-4 md:px-6 h-[72px] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              aria-label="Toggle sidebar"
              onClick={() => dispatch(toggleSidebar())}
              className="text-title hover:scale-110 transition"
            >
              <Menu size={24} />
            </button>

            <div className="leading-tight">
              <h1 className="font-bold text-xl text-title">{title}</h1>
              <p className="text-xs text-title/70">Home / {title}</p>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-2 ml-auto mr-6 bg-white/40 text-title text-sm font-medium px-4 py-2 rounded-full">
            <CalendarDays size={16} />
            {today}
          </div>

          <div className="flex items-center gap-4 md:gap-6 ml-auto lg:ml-0">
            <button
              aria-label="Toggle theme"
              onClick={() => dispatch(toggleTheme())}
              className="text-bell hover:text-bell-hover transition"
            >
              {themeMode === "light" ? <Moon size={24} /> : <Sun size={24} />}
            </button>

            <button aria-label="Notifications" className="relative text-bell hover:text-bell-hover transition">
              <Bell size={24} fill="currentColor" />
              <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-dot rounded-full" />
            </button>

            <div className="flex items-center gap-3 pl-4 md:pl-6 border-l border-black/20">
              <div className="w-11 h-11 rounded-full bg-avatar-main text-avatar-text flex items-center justify-center font-semibold">
                {userName[0]}
              </div>

              <div className="leading-tight hidden sm:block">
                <p className="text-base font-bold text-title">{userName}</p>
                <p className="text-xs text-title flex items-center gap-1">
                  {userRole} <ChevronDown size={12} />
                </p>
              </div>
            </div>
          </div>
        </header>

        <main key={page} className="p-4 md:p-6 fade-up">
          <Suspense fallback={<LoadingNote text="Loading page..." />}>
          {page === "dashboard" ? (
            <Overview
              users={users}
              loading={loading}
              error={error}
              errorObj={queryError}
              retrying={isFetching}
              onRetry={load}
              userName={userName}
              onAll={() => go("all")}
            />
          ) : (
              <UsersTable
                key={page}
                users={users}
                loading={loading}
                error={error}
                errorObj={queryError}
                retrying={isFetching}
                onRetry={load}
                fixedRole={page === "all" ? null : page}
                onAdd={openAdd}
                onView={setViewUser}
                onEdit={openEdit}
                onDelete={setDelUser}
              />
          )}
          </Suspense>
        </main>
      </div>

      {viewUser && (
        <Modal title="User Details" onClose={() => setViewUser(null)}>
          <div className="flex items-center gap-4 mb-5">
            <Avatar u={viewUser} size="w-16 h-16 text-xl" />

            <div>
              <p className="font-semibold text-lg">{fullName(viewUser)}</p>
              <span className={`${BADGE} ${ROLE_STYLE[viewUser.role]}`}>
                {ROLES[viewUser.role]}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            {[
              ["Email", viewUser.email],
              ["Phone", viewUser.phone],
              ["Age", viewUser.age],
              ["Gender", viewUser.gender],
              [
                viewUser.role === "teacher"
                  ? "Subject"
                  : viewUser.role === "student"
                  ? "Class"
                  : "Department",
                viewUser.detail,
              ],
              ["Status", viewUser.status],
            ].map(([k, v]) => (
              <div key={k}>
                <p className="text-xs text-muted">{k}</p>
                <p className="font-medium break-all">{v}</p>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {form && (
        <Suspense fallback={null}>
          <UserForm form={form} onClose={closeForm} onSubmit={save} saving={saving} />
        </Suspense>
      )}

      {delUser && (
        <Modal title="Confirm Delete" onClose={() => setDelUser(null)}>
          <p className="text-sm mb-6">
            Are you sure you want to delete <b>{fullName(delUser)}</b>? This cannot be undone.
          </p>

          <div className="flex justify-end gap-2">
            <button
              onClick={() => setDelUser(null)}
              disabled={deleting}
              className="px-4 py-2 text-sm border border-line rounded hover:bg-cancel-hover transition disabled:opacity-60"
            >
              Cancel
            </button>

            <button
              onClick={confirmDelete}
              disabled={deleting}
              className="px-4 py-2 text-sm bg-danger hover:bg-danger-hover text-white rounded transition disabled:opacity-60 flex items-center gap-2"
            >
              {deleting && <Loader2 size={14} className="animate-spin" />}
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        </Modal>
      )}

      {toast && (
        <div
          role="status"
          className={`slide-in fixed top-5 right-5 z-[60] bg-card border-l-4 ${
            toast.bad ? "border-bad" : "border-ok"
          } shadow-lg px-4 py-3 rounded flex items-center gap-2 text-sm`}
        >
          {toast.bad ? (
            <AlertCircle size={18} className="text-bad" />
          ) : (
            <CheckCircle2 size={18} className="text-ok" />
          )}
          {toast.text}
        </div>
      )}
    </div>
  );
}


const queryClient = new QueryClient();

export default function Shell() {
  return (
    <QueryClientProvider client={queryClient}>
      <ShellInner />
    </QueryClientProvider>
  );
}