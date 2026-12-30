export interface Task {
  id?: number | string;
  remoteId?: number | string;
  kind?: "personal" | "company";
  companyId?: number | string;
  companyName?: string;
  assignmentId?: number | string;
  assignedUserIds?: (number | string)[];
  assignments?: TaskAssignment[];
  companyMessages?: {
    id: string;
    message: string;
    created_at: string;
    authorName?: string;
  }[];
  _syncPending?: boolean;
  _deleted?: boolean;
  title: string;
  description?: string;
  priority: "low" | "medium" | "high";
  month: number;
  day: number;
  year: number;
  created_at?: string;
  startTime: string;
  status: "pending" | "in_progress" | "shift" | "done";
  statusUpdates?: {
    id?: string;
    status: Task["status"];
    message?: string;
    created_at: string;
    authorName?: string;
  }[];
}

export interface TaskAssignment {
  id: number | string;
  userId: number | string;
  userName: string;
  assigned_at?: string;
  status: Task["status"];
  statusUpdates: NonNullable<Task["statusUpdates"]>;
}
