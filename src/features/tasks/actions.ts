"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  assertManagerContext,
  getCurrentUserContext,
  isManagerRole,
} from "@/lib/permissions/auth";
import { taskSchema } from "@/lib/validations/schemas";

const WORKER_ALLOWED_NEXT_STATUSES = new Set(["IN_PROGRESS", "COMPLETED"]);
const MANAGER_ALLOWED_NEXT_STATUSES = new Set([
  "NEW",
  "IN_PROGRESS",
  "COMPLETED",
  "APPROVED",
  "REJECTED",
]);

export async function saveTaskAction(
  formData: Record<string, unknown>,
  taskId?: string,
) {
  try {
    const ctx = await assertManagerContext();
    const parsed = taskSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid task data" };
    }

    const v = parsed.data;
    const supabase = await createClient();
    const deadlineIso = v.deadline ? new Date(v.deadline).toISOString() : null;

    let savedTaskId = taskId;

    if (taskId) {
      const { error } = await supabase
        .from("tasks")
        .update({
          title: v.title,
          description: v.description || null,
          project_id: v.project_id,
          site_id: v.site_id || null,
          priority: v.priority,
          status: v.status,
          deadline: deadlineIso,
          supervisor_name: v.supervisor_name || null,
          supervisor_phone: v.supervisor_phone || null,
        })
        .eq("id", taskId)
        .eq("company_id", ctx.companyId);

      if (error) return { error: error.message };

      await supabase
        .from("task_assignments")
        .delete()
        .eq("task_id", taskId)
        .eq("company_id", ctx.companyId);
    } else {
      const { data: created, error } = await supabase
        .from("tasks")
        .insert({
          company_id: ctx.companyId,
          project_id: v.project_id,
          site_id: v.site_id || null,
          title: v.title,
          description: v.description || null,
          priority: v.priority,
          status: v.status,
          deadline: deadlineIso,
          supervisor_name: v.supervisor_name || null,
          supervisor_phone: v.supervisor_phone || null,
          created_by: ctx.userId,
        })
        .select("id")
        .single();

      if (error || !created) {
        return { error: error?.message ?? "Failed to create task" };
      }
      savedTaskId = created.id;
    }

    if (savedTaskId) {
      const { error: assignError } = await supabase.from("task_assignments").insert(
        v.employee_ids.map((employeeId) => ({
          company_id: ctx.companyId,
          task_id: savedTaskId,
          employee_id: employeeId,
        })),
      );
      if (assignError) return { error: assignError.message };

      await supabase.from("task_activity").insert({
        company_id: ctx.companyId,
        task_id: savedTaskId,
        actor_id: ctx.userId,
        action: taskId ? "TASK_UPDATED" : "TASK_CREATED",
        details: { status: v.status, priority: v.priority, assignees: v.employee_ids.length },
      });

      // Notify assigned workers who have profiles
      const { data: emps } = await supabase
        .from("employees")
        .select("profile_id")
        .in("id", v.employee_ids)
        .not("profile_id", "is", null);

      const recipientIds = (emps ?? [])
        .map((e) => e.profile_id)
        .filter((pid): pid is string => Boolean(pid && pid !== ctx.userId));

      if (recipientIds.length > 0) {
        await supabase.from("notifications").insert(
          recipientIds.map((rid) => ({
            company_id: ctx.companyId,
            recipient_id: rid,
            type: "TASK_ASSIGNED",
            title: taskId ? "Ажурирана задача" : "Нова доделена задача",
            body: v.title,
            href: `/my-tasks/${savedTaskId}`,
          })),
        );
      }
    }

    revalidatePath("/tasks");
    revalidatePath("/my-tasks");
    revalidatePath("/dashboard");
    return { success: true, id: savedTaskId };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save task" };
  }
}

export async function updateTaskStatusAction(
  taskId: string,
  nextStatus: string,
  rejectionReason?: string,
) {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };

    const supabase = await createClient();
    const manager = isManagerRole(ctx.role);

    if (manager) {
      if (!MANAGER_ALLOWED_NEXT_STATUSES.has(nextStatus)) {
        return { error: "Invalid task status" };
      }
      if (nextStatus === "REJECTED" && (!rejectionReason || rejectionReason.trim().length < 3)) {
        return { error: "Rejection reason is required" };
      }
    } else {
      if (!WORKER_ALLOWED_NEXT_STATUSES.has(nextStatus)) {
        return { error: "Workers can only move tasks to IN_PROGRESS or COMPLETED" };
      }
      if (!ctx.employeeId) {
        return { error: "Employee record not found" };
      }

      const [{ data: taskRow }, { data: assignment }] = await Promise.all([
        supabase
          .from("tasks")
          .select("status")
          .eq("id", taskId)
          .eq("company_id", ctx.companyId)
          .maybeSingle(),
        supabase
          .from("task_assignments")
          .select("id")
          .eq("task_id", taskId)
          .eq("employee_id", ctx.employeeId)
          .eq("company_id", ctx.companyId)
          .maybeSingle(),
      ]);

      if (!taskRow) return { error: "Task not found" };
      if (!assignment) return { error: "You are not assigned to this task" };

      const currentStatus = String(taskRow.status);
      const startableStatuses = new Set(["NEW", "ACCEPTED", "WAITING", "REJECTED"]);
      const validTransition =
        (startableStatuses.has(currentStatus) && nextStatus === "IN_PROGRESS") ||
        (currentStatus === "IN_PROGRESS" && nextStatus === "COMPLETED");

      if (!validTransition) {
        return { error: "Invalid task status transition" };
      }
    }

    const updatePayload: Record<string, unknown> = {
      status: nextStatus,
      progress:
        nextStatus === "COMPLETED" || nextStatus === "APPROVED"
          ? 100
          : nextStatus === "IN_PROGRESS"
            ? 50
            : 0,
    };

    if (manager && nextStatus === "APPROVED") {
      updatePayload.approved_by = ctx.userId;
      updatePayload.approved_at = new Date().toISOString();
      updatePayload.rejection_reason = null;
    }
    if (manager && nextStatus === "REJECTED") {
      updatePayload.rejection_reason = rejectionReason?.trim() || null;
    }

    const { error } = await supabase
      .from("tasks")
      .update(updatePayload)
      .eq("id", taskId)
      .eq("company_id", ctx.companyId);

    if (error) return { error: error.message };

    await supabase.from("task_activity").insert({
      company_id: ctx.companyId,
      task_id: taskId,
      actor_id: ctx.userId,
      action: `STATUS_${nextStatus}`,
      details: rejectionReason ? { reason: rejectionReason.trim() } : {},
    });

    revalidatePath("/tasks");
    revalidatePath(`/tasks/${taskId}`);
    revalidatePath("/my-tasks");
    revalidatePath(`/my-tasks/${taskId}`);
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to update task status" };
  }
}

export async function addTaskCommentAction(taskId: string, body: string) {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };
    const trimmed = body.trim();
    if (!trimmed) return { error: "Comment cannot be empty" };

    const supabase = await createClient();
    const { error } = await supabase.from("task_comments").insert({
      company_id: ctx.companyId,
      task_id: taskId,
      author_id: ctx.userId,
      body: trimmed,
    });

    if (error) return { error: error.message };

    await supabase.from("task_activity").insert({
      company_id: ctx.companyId,
      task_id: taskId,
      actor_id: ctx.userId,
      action: "COMMENT_ADDED",
      details: { preview: trimmed.slice(0, 80) },
    });

    revalidatePath(`/tasks/${taskId}`);
    revalidatePath(`/my-tasks/${taskId}`);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to add comment" };
  }
}

export async function registerTaskPhotoAction(
  taskId: string,
  storagePath: string,
  caption?: string,
) {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };

    const supabase = await createClient();
    const { error } = await supabase.from("task_photos").insert({
      company_id: ctx.companyId,
      task_id: taskId,
      storage_path: storagePath,
      caption: caption?.trim() || null,
      uploaded_by: ctx.userId,
    });

    if (error) return { error: error.message };

    await supabase.from("task_activity").insert({
      company_id: ctx.companyId,
      task_id: taskId,
      actor_id: ctx.userId,
      action: "PHOTO_UPLOADED",
      details: { path: storagePath },
    });

    revalidatePath(`/tasks/${taskId}`);
    revalidatePath(`/my-tasks/${taskId}`);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to register photo" };
  }
}
