"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ModuleKey = "employees" | "projects" | "tasks";

type Employee = {
  id: string;
  profile_id: string | null;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  job_position: string | null;
  employment_status: string;
};

type Project = {
  id: string;
  name: string;
  code: string;
  client: string | null;
  address: string | null;
  status: string;
  start_date: string | null;
  expected_end_date: string | null;
  budget: number | null;
};

type Task = {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  deadline: string | null;
  project_id: string | null;
};

type SalaryRate = {
  id: string;
  daily_rate: number | null;
  effective_from: string;
};

type TaskAssignment = {
  task_id: string;
  employee_id: string;
};

export function ModuleManager({ moduleKey, title }: { moduleKey: ModuleKey; title: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [companyId, setCompanyId] = useState("");
  const [profileId, setProfileId] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskAssignments, setTaskAssignments] = useState<TaskAssignment[]>([]);
  const [salaryRates, setSalaryRates] = useState<Record<string, SalaryRate>>({});
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data: userData, error: userError } = await supabase.auth.getUser();
    const { data: sessionData } = userError || !userData.user
      ? await supabase.auth.getSession()
      : { data: { session: null } };
    const user = userData.user || sessionData.session?.user;
    if (!user) {
      setError("За да ги уредувате записите мора да сте најавени.");
      setLoading(false);
      return;
    }

    const { data: initialProfile, error: profileError } = await supabase
      .from("profiles")
      .select("id, company_id")
      .eq("id", user.id)
      .maybeSingle();
    let profile = initialProfile;

    if (profileError) {
      setError(profileError.message);
      setLoading(false);
      return;
    }

    if (!profile) {
      const { data: companyIdResult, error: bootstrapError } = await supabase.rpc(
        "bootstrap_owner_company",
        { p_company_name: "Мојата компанија" },
      );

      if (bootstrapError || !companyIdResult) {
        setError(
          bootstrapError?.message ||
            "Не е пронајдена или креирана профилна фирма.",
        );
        setLoading(false);
        return;
      }

      profile = {
        id: user.id,
        company_id: String(companyIdResult),
      };
    }

    setCompanyId(profile.company_id);
    setProfileId(profile.id);

    if (moduleKey === "employees") {
      const { data, error: loadError } = await supabase
        .from("employees")
        .select("id, profile_id, employee_code, first_name, last_name, email, phone, job_position, employment_status")
        .order("created_at", { ascending: false });
      if (loadError) setError(loadError.message);
      else {
        setEmployees(data || []);
        const employeeIds = (data || []).map((employee) => employee.id);
        if (employeeIds.length) {
          const { data: rates, error: rateError } = await supabase
            .from("employee_salary_rates")
            .select("id, employee_id, daily_rate, effective_from")
            .eq("method", "DAILY")
            .is("effective_to", null)
            .in("employee_id", employeeIds)
            .order("effective_from", { ascending: false });
          if (rateError) setError(rateError.message);
          else {
            const currentRates: Record<string, SalaryRate> = {};
            for (const rate of rates || []) {
              if (!currentRates[rate.employee_id]) {
                currentRates[rate.employee_id] = {
                  id: rate.id,
                  daily_rate: rate.daily_rate,
                  effective_from: rate.effective_from,
                };
              }
            }
            setSalaryRates(currentRates);
          }
        } else {
          setSalaryRates({});
        }
      }
    }

    if (moduleKey === "projects") {
      const { data, error: loadError } = await supabase
        .from("projects")
        .select("id, name, code, client, address, status, start_date, expected_end_date, budget")
        .order("created_at", { ascending: false });
      if (loadError) setError(loadError.message);
      else setProjects(data || []);
    }

    if (moduleKey === "tasks") {
      const [
        { data: taskData, error: taskError },
        { data: projectData, error: projectError },
        { data: employeeData, error: employeeError },
      ] = await Promise.all([
        supabase
          .from("tasks")
          .select("id, title, description, priority, status, deadline, project_id")
          .order("created_at", { ascending: false }),
        supabase
          .from("projects")
          .select("id, name, code, client, address, status, start_date, expected_end_date, budget")
          .order("name"),
        supabase
          .from("employees")
          .select("id, profile_id, employee_code, first_name, last_name, email, phone, job_position, employment_status")
          .order("first_name"),
      ]);
      if (taskError) setError(taskError.message);
      else setTasks(taskData || []);
      if (projectError) setError(projectError.message);
      setProjects(projectData || []);
      if (employeeError) setError(employeeError.message);
      setEmployees(employeeData || []);
      const taskIds = (taskData || []).map((task) => task.id);
      if (taskIds.length) {
        const { data: assignmentData, error: assignmentError } = await supabase
          .from("task_assignments")
          .select("task_id, employee_id")
          .in("task_id", taskIds);
        if (assignmentError) setError(assignmentError.message);
        else setTaskAssignments(assignmentData || []);
      } else {
        setTaskAssignments([]);
      }
    }

    setLoading(false);
  }, [moduleKey, supabase]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  function closeModal() {
    setOpen(false);
    setEditingEmployee(null);
    setEditingProject(null);
    setEditingTask(null);
  }

  async function submitRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);

    let result: { error: { message: string } | null } = { error: null };

    if (moduleKey === "employees") {
      const dailyRateValue = String(form.get("daily_rate")).trim();
      const effectiveFrom = String(form.get("effective_from"));
      const dailyRate = dailyRateValue ? Number(dailyRateValue) : null;

      if (dailyRate !== null && (!Number.isFinite(dailyRate) || dailyRate < 0)) {
        setSaving(false);
        setError("Дневницата мора да биде валиден износ.");
        return;
      }

      if (editingEmployee && dailyRate !== null && !effectiveFrom) {
        setSaving(false);
        setError("Изберете датум од кога важи дневницата.");
        return;
      }

      if (
        editingEmployee &&
        dailyRate !== null &&
        salaryRates[editingEmployee.id] &&
        effectiveFrom < salaryRates[editingEmployee.id].effective_from
      ) {
        setSaving(false);
        setError("Датумот на примена не може да биде пред тековната дневница.");
        return;
      }

      if (editingEmployee) {
        const employeeValues = {
          employee_code: String(form.get("employee_code")).trim(),
          first_name: String(form.get("first_name")).trim(),
          last_name: String(form.get("last_name")).trim(),
          phone: String(form.get("phone")).trim() || null,
          job_position: String(form.get("job_position")).trim() || null,
          employment_status: String(form.get("employment_status")),
        };
        const { error: employeeError } = await supabase
          .from("employees")
          .update(employeeValues)
          .eq("id", editingEmployee.id)
          .eq("company_id", companyId);
        if (employeeError) {
          setSaving(false);
          setError(employeeError.message);
          return;
        }

        if (editingEmployee.profile_id) {
          const { error: profileUpdateError } = await supabase
            .from("profiles")
            .update({
              first_name: employeeValues.first_name,
              last_name: employeeValues.last_name,
              phone: employeeValues.phone,
              active: employeeValues.employment_status === "ACTIVE",
            })
            .eq("id", editingEmployee.profile_id);
          if (profileUpdateError) {
            setSaving(false);
            setError(`Вработениот е изменет, но профилот не се ажурираше: ${profileUpdateError.message}`);
            await load();
            return;
          }
        }

        const currentRate = salaryRates[editingEmployee.id];
        if (dailyRate !== null && (!currentRate || dailyRate !== Number(currentRate.daily_rate))) {
          if (currentRate && effectiveFrom === currentRate.effective_from) {
            const { error: rateUpdateError } = await supabase
              .from("employee_salary_rates")
              .update({ daily_rate: dailyRate })
              .eq("id", currentRate.id)
              .eq("company_id", companyId);
            if (rateUpdateError) {
              setSaving(false);
              setError(`Податоците се изменети, но дневницата не се ажурираше: ${rateUpdateError.message}`);
              await load();
              return;
            }
          } else {
            if (currentRate) {
              const previousDay = new Date(`${effectiveFrom}T00:00:00`);
              previousDay.setDate(previousDay.getDate() - 1);
              const { error: closeRateError } = await supabase
                .from("employee_salary_rates")
                .update({ effective_to: previousDay.toISOString().slice(0, 10) })
                .eq("id", currentRate.id)
                .eq("company_id", companyId);
              if (closeRateError) {
                setSaving(false);
                setError(`Податоците се изменети, но старата дневница не се затвори: ${closeRateError.message}`);
                await load();
                return;
              }
            }

            const { error: rateInsertError } = await supabase.from("employee_salary_rates").insert({
              company_id: companyId,
              employee_id: editingEmployee.id,
              method: "DAILY",
              daily_rate: dailyRate,
              effective_from: effectiveFrom,
            });
            if (rateInsertError) {
              setSaving(false);
              setError(`Податоците се изменети, но новата дневница не се зачува: ${rateInsertError.message}`);
              await load();
              return;
            }
          }
        }

        setSaving(false);
        closeModal();
        await load();
        return;
      }

      const { error: createError } = await supabase.functions.invoke("create-employee", {
        body: {
          employee_code: String(form.get("employee_code")).trim(),
          first_name: String(form.get("first_name")).trim(),
          last_name: String(form.get("last_name")).trim(),
          email: String(form.get("email")).trim(),
          password: String(form.get("password")),
          phone: String(form.get("phone")).trim() || null,
          job_position: String(form.get("job_position")).trim() || null,
          daily_rate: dailyRate,
          effective_from: effectiveFrom || todayDate(),
        },
      });
      setSaving(false);
      if (createError) {
        setError(
          createError.message.includes("Failed to send a request")
            ? "Не може да се поврзе со услугата за креирање сметка. Најавете се со `npx supabase login`, па објавете ја со `npx supabase functions deploy create-employee --project-ref kqdrnnpowiwexcxrzvsc --no-verify-jwt`."
            : createError.message,
        );
        return;
      }
      closeModal();
      await load();
      return;
    } else if (moduleKey === "projects") {
      const values = {
        name: String(form.get("name")).trim(),
        code: String(form.get("code")).trim(),
        client: String(form.get("client")).trim() || null,
        address: String(form.get("address")).trim() || null,
        status: String(form.get("status")),
        start_date: String(form.get("start_date")) || null,
        expected_end_date: String(form.get("expected_end_date")) || null,
        budget: String(form.get("budget")).trim() ? Number(form.get("budget")) : null,
      };
      result = editingProject
        ? await supabase.from("projects").update(values).eq("id", editingProject.id).eq("company_id", companyId)
        : await supabase.from("projects").insert({ ...values, company_id: companyId });
    } else {
      const employeeIds = form.getAll("employee_ids").map(String);
      if (!employeeIds.length) {
        setSaving(false);
        setError("Изберете најмалку еден вработен за задачата.");
        return;
      }

      const taskValues = {
        project_id: String(form.get("project_id")) || null,
        title: String(form.get("title")).trim(),
        description: String(form.get("description")).trim() || null,
        priority: String(form.get("priority")),
        status: String(form.get("task_status")),
        deadline: String(form.get("deadline")) ? new Date(String(form.get("deadline"))).toISOString() : null,
      };
      let taskId = editingTask?.id;
      if (editingTask) {
        const { error: taskUpdateError } = await supabase
          .from("tasks")
          .update(taskValues)
          .eq("id", editingTask.id)
          .eq("company_id", companyId);
        if (taskUpdateError) {
          setSaving(false);
          setError(taskUpdateError.message);
          return;
        }
      } else {
        const { data: task, error: taskError } = await supabase.from("tasks").insert({
          ...taskValues,
          company_id: companyId,
          created_by: profileId,
        }).select("id").single();
        if (taskError || !task) {
          setSaving(false);
          setError(taskError?.message || "Не може да се зачува задачата.");
          return;
        }
        taskId = task.id;
      }
      if (editingTask) {
        const { error: removeAssignmentsError } = await supabase
          .from("task_assignments")
          .delete()
          .eq("task_id", editingTask.id)
          .eq("company_id", companyId);
        if (removeAssignmentsError) {
          setSaving(false);
          setError(`Задачата е изменета, но доделувањата не можеа да се ажурираат: ${removeAssignmentsError.message}`);
          await load();
          return;
        }
      }
      const { error: assignmentError } = await supabase.from("task_assignments").insert(
        employeeIds.map((employeeId) => ({
          company_id: companyId,
          task_id: taskId,
          employee_id: employeeId,
        })),
      );
      if (assignmentError) {
        setSaving(false);
        setError(`Задачата е зачувана, но доделувањето не успеа: ${assignmentError.message}`);
        await load();
        return;
      }
    }

    setSaving(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }

    closeModal();
    await load();
  }

  const normalizedSearch = search.toLowerCase();
  const filteredEmployees = employees.filter((employee) =>
    (!status || employee.employment_status === status) &&
    `${employee.employee_code} ${employee.first_name} ${employee.last_name} ${employee.job_position || ""}`
      .toLowerCase()
      .includes(normalizedSearch),
  );
  const filteredProjects = projects.filter((project) =>
    (!status || project.status === status) &&
    `${project.name} ${project.code} ${project.client || ""}`.toLowerCase().includes(normalizedSearch),
  );
  const filteredTasks = tasks.filter((task) =>
    (!status || task.status === status) &&
    `${task.title} ${task.description || ""}`.toLowerCase().includes(normalizedSearch),
  );

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[#07172B]">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">Управувајте со записите и активностите.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingEmployee(null);
            setEditingProject(null);
            setEditingTask(null);
            setOpen(true);
          }}
          className="flex items-center justify-center gap-2 rounded-lg bg-[#07172B] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Plus size={17} />
          {moduleKey === "employees" ? "Нов вработен" : moduleKey === "projects" ? "Нов проект" : "Нова задача"}
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#28C5F5]"
              placeholder="Пребарај…"
            />
          </div>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-600"
          >
            <option value="">Сите статуси</option>
            <option value="ACTIVE">Активни</option>
            <option value="PLANNED">Планирани</option>
            <option value="NEW">Нови</option>
          </select>
        </div>

        {loading ? (
          <div className="grid min-h-80 place-items-center text-sm text-slate-400">Се вчитува…</div>
        ) : moduleKey === "employees" ? (
          filteredEmployees.length ? (
            <div className="divide-y divide-slate-100">
              {filteredEmployees.map((employee) => (
                <div key={employee.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
                  <div>
                    <p className="font-semibold text-[#07172B]">{employee.first_name} {employee.last_name}</p>
                    <p className="mt-1 text-xs text-slate-500">{employee.employee_code} · {employee.job_position || "Без позиција"}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Дневница: {salaryRates[employee.id]?.daily_rate != null
                        ? `${Number(salaryRates[employee.id].daily_rate).toLocaleString("mk-MK")} МКД`
                        : "не е поставена"}
                    </p>
                  </div>
                  <p className="text-sm text-slate-500">{employee.email || employee.phone || "—"}</p>
                  <div className="flex items-center gap-2">
                    <span className="w-fit rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{employee.employment_status}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEmployee(employee);
                        setOpen(true);
                      }}
                      className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                      aria-label={`Уреди вработен ${employee.first_name} ${employee.last_name}`}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : <EmptyState />
        ) : moduleKey === "projects" ? (
          filteredProjects.length ? (
            <div className="divide-y divide-slate-100">
              {filteredProjects.map((project) => (
                <div key={project.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
                  <div>
                    <p className="font-semibold text-[#07172B]">{project.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{project.code} · {project.client || "Без клиент"}</p>
                  </div>
                  <p className="text-sm text-slate-500">{project.status}</p>
                  <div className="flex items-center gap-2">
                    <span className="w-fit rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{project.status}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProject(project);
                        setOpen(true);
                      }}
                      className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                      aria-label={`Уреди проект ${project.name}`}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : <EmptyState />
        ) : (
          filteredTasks.length ? (
            <div className="divide-y divide-slate-100">
              {filteredTasks.map((task) => (
                <div key={task.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <p className="font-semibold text-[#07172B]">{task.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {projects.find((project) => project.id === task.project_id)?.name || "Без проект"} · {task.description || "Без опис"} · {task.priority}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {taskAssignments
                        .filter((assignment) => assignment.task_id === task.id)
                        .map((assignment) => {
                          const employee = employees.find((item) => item.id === assignment.employee_id);
                          return employee ? `${employee.first_name} ${employee.last_name}` : null;
                        })
                        .filter(Boolean)
                        .join(", ") || "Нема доделено вработени"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-fit rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">{task.status}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(task);
                        setOpen(true);
                      }}
                      className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                      aria-label={`Уреди задача ${task.title}`}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : <EmptyState />
        )}
      </section>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-bold text-[#07172B]">
                {moduleKey === "employees"
                  ? editingEmployee ? "Уреди вработен" : "Нов вработен"
                  : moduleKey === "projects"
                    ? editingProject ? "Уреди проект" : "Нов проект"
                    : editingTask ? "Уреди задача" : "Нова задача"}
              </h3>
              <button type="button" onClick={closeModal} aria-label="Затвори"><X size={20} /></button>
            </div>
            <form key={editingEmployee?.id || editingProject?.id || editingTask?.id || "new"} onSubmit={submitRecord} className="space-y-4 p-5">
              {moduleKey === "employees" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field name="employee_code" label="Шифра" required defaultValue={editingEmployee?.employee_code} />
                  <Field name="job_position" label="Работно место" defaultValue={editingEmployee?.job_position || ""} />
                  <Field name="first_name" label="Име" required defaultValue={editingEmployee?.first_name} />
                  <Field name="last_name" label="Презиме" required defaultValue={editingEmployee?.last_name} />
                  {editingEmployee ? (
                    <Field name="email" label="Е-пошта за најава (не може да се менува тука)" type="email" defaultValue={editingEmployee.email || ""} readOnly />
                  ) : (
                    <>
                      <Field name="email" label="Е-пошта за најава" type="email" required />
                      <Field name="password" label="Лозинка за најава (најмалку 8 знаци)" type="password" required />
                    </>
                  )}
                  <Field name="phone" label="Телефон" defaultValue={editingEmployee?.phone || ""} />
                  <Field name="daily_rate" label="Дневница (МКД)" type="number" defaultValue={editingEmployee ? salaryRates[editingEmployee.id]?.daily_rate ?? "" : ""} min={0} step="0.01" />
                  <label className="block text-sm font-semibold text-slate-700">
                    Дневницата важи од
                    <input
                      name="effective_from"
                      type="date"
                      defaultValue={editingEmployee ? salaryRates[editingEmployee.id]?.effective_from || todayDate() : todayDate()}
                      className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5"
                    />
                  </label>
                  {editingEmployee && (
                    <>
                      <label className="block text-sm font-semibold text-slate-700">
                        Статус
                        <select name="employment_status" defaultValue={editingEmployee.employment_status} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5">
                          <option value="ACTIVE">Активен</option>
                          <option value="INACTIVE">Неактивен</option>
                          <option value="SUSPENDED">Суспендиран</option>
                          <option value="TERMINATED">Прекинат</option>
                        </select>
                      </label>
                    </>
                  )}
                </div>
              )}
              {moduleKey === "projects" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field name="name" label="Име на проект" required defaultValue={editingProject?.name} />
                  <Field name="code" label="Шифра" required defaultValue={editingProject?.code} />
                  <Field name="client" label="Клиент" defaultValue={editingProject?.client || ""} />
                  <Field name="address" label="Адреса" defaultValue={editingProject?.address || ""} />
                  <label className="text-sm font-semibold text-slate-700">
                    Статус
                    <select name="status" defaultValue={editingProject?.status || "PLANNED"} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5">
                      <option value="PLANNED">Планиран</option>
                      <option value="ACTIVE">Активен</option>
                      <option value="ON_HOLD">Пауза</option>
                      <option value="COMPLETED">Завршен</option>
                    </select>
                  </label>
                  <Field name="start_date" label="Почеток" type="date" defaultValue={editingProject?.start_date || ""} />
                  <Field name="expected_end_date" label="Очекуван крај" type="date" defaultValue={editingProject?.expected_end_date || ""} />
                  <Field name="budget" label="Буџет (МКД)" type="number" defaultValue={editingProject?.budget ?? ""} />
                </div>
              )}
              {moduleKey === "tasks" && (
                <>
                  <Field name="title" label="Наслов" required defaultValue={editingTask?.title} />
                  <label className="block text-sm font-semibold text-slate-700">
                    Опис
                    <textarea name="description" rows={3} defaultValue={editingTask?.description || ""} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5" />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-sm font-semibold text-slate-700">
                      Проект
                      <select name="project_id" required defaultValue={editingTask?.project_id || ""} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5">
                        <option value="">Изберете проект</option>
                        {projects.map((project) => (
                          <option key={project.id} value={project.id}>{project.name}</option>
                        ))}
                      </select>
                    </label>
                    <fieldset className="text-sm font-semibold text-slate-700">
                      <legend>Додели на вработени</legend>
                      <p className="mt-1 text-xs font-normal text-slate-500">Изберете најмалку еден вработен.</p>
                      <div className="mt-2 max-h-36 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
                        {employees.length ? employees.map((employee) => (
                          <label key={employee.id} className="flex items-center gap-2 font-normal">
                            <input
                              name="employee_ids"
                              type="checkbox"
                              value={employee.id}
                              defaultChecked={taskAssignments.some((assignment) => assignment.task_id === editingTask?.id && assignment.employee_id === employee.id)}
                              className="size-4 accent-[#28C5F5]"
                            />
                            {employee.first_name} {employee.last_name} · {employee.employee_code}
                          </label>
                        )) : <p className="text-xs font-normal text-slate-500">Нема активни вработени.</p>}
                      </div>
                    </fieldset>
                    <label className="text-sm font-semibold text-slate-700">
                      Приоритет
                      <select name="priority" defaultValue={editingTask?.priority || "NORMAL"} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5">
                        <option value="NORMAL">Нормален</option>
                        <option value="LOW">Низок</option>
                        <option value="HIGH">Висок</option>
                        <option value="URGENT">Итен</option>
                      </select>
                    </label>
                    <label className="text-sm font-semibold text-slate-700">
                      Статус
                      <select name="task_status" defaultValue={editingTask?.status || "NEW"} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5">
                        <option value="NEW">Нова</option>
                        <option value="ACCEPTED">Прифатена</option>
                        <option value="IN_PROGRESS">Во тек</option>
                        <option value="WAITING">На чекање</option>
                        <option value="COMPLETED">Завршена</option>
                        <option value="APPROVED">Одобрена</option>
                        <option value="REJECTED">Одбиена</option>
                      </select>
                    </label>
                    <Field
                      name="deadline"
                      label="Рок"
                      type="datetime-local"
                      defaultValue={editingTask?.deadline ? toLocalDateTimeInput(editingTask.deadline) : ""}
                    />
                  </div>
                </>
              )}
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={closeModal} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold">Откажи</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[#07172B] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                  {saving ? "Се зачувува…" : "Зачувај"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function EmptyState() {
  return (
    <div className="grid min-h-80 place-items-center px-6 text-center">
      <div>
        <p className="font-semibold text-slate-700">Нема записи</p>
        <p className="mt-1 text-sm text-slate-400">Креирајте нов запис со копчето погоре.</p>
      </div>
    </div>
  );
}

function Field({
  name,
  label,
  type = "text",
  required = false,
  defaultValue,
  min,
  step,
  readOnly = false,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number;
  min?: number;
  step?: string;
  readOnly?: boolean;
}) {
  return (
    <label className="block text-sm font-semibold text-slate-700">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        min={min}
        step={step}
        readOnly={readOnly}
        className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5 read-only:bg-slate-50"
      />
    </label>
  );
}

function todayDate() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function toLocalDateTimeInput(value: string) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}
