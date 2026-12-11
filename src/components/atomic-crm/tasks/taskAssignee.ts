import type { UserIdentity } from "ra-core";

/** Only BDEs and managers can be assigned a task. */
export const TASK_ASSIGNEE_ROLES = ["bde", "manager"];

/** Default assignee of a new task: the current user, if they can be assigned one. */
export const defaultTaskAssignee = (identity: UserIdentity) =>
  TASK_ASSIGNEE_ROLES.includes(identity.role) ? identity.id : undefined;
