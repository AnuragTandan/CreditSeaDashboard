export type Role = 'SuperAdmin' | 'Admin' | 'TL' | 'ATL' | 'Agent' | 'Pending';
export type Team = 'Interact' | 'Mail' | 'Dialer';

export interface User {
  uid: string;
  email: string;
  name: string;
  role: Role;
  parentId?: string;
  team?: Team;
  mobile: string;
  dob?: string;
  joinDate?: string;
  designation?: string;
  photoURL?: string;
  createdAt?: string;
}

export interface Agent {
  id: string;
  name: string;
  team: Team;
  mobile: string;
  mail: string;
  joinDate: string;
  atlId?: string;
}

export interface PerformanceRecord {
  id?: string;
  agentId: string;
  agentName: string;
  date: string;
  team: Team;
  att: 'P' | 'A';
  target: number;
  count: number;
  inCalls?: number;
  outCalls?: number;
  caseType?: string;
  remarks?: string;
  atlId?: string;
}

export interface ChatFlow {
  id?: string;
  date: string;
  unR: number;
  unT: number;
  asR: number;
  asT: number;
  yeT: number;
  yeR: number;
  s7T: number;
  s7R: number;
}

export interface TeamTargets {
  Interact: number;
  Mail: number;
  Dialer: number;
}

export interface Task {
  id: string;
  assignedBy: string;
  assignedTo: string;
  description: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  dueDate: string;
  createdAt: string;
}

export interface Credential {
  uid: string;
  email: string;
  password: string;
  updatedAt: string;
}

export interface PasswordRequest {
  id: string;
  uid: string;
  email: string;
  name: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdAt: string;
}
