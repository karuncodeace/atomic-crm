import type {
  Brochure,
  CallAssignment,
  CallLog,
  CallRecording,
  Company,
  Contact,
  ContactNote,
  Deal,
  DealNote,
  ImportBatch,
  Meeting,
  Sale,
  Tag,
  Task,
} from "../../../types";
import type { ConfigurationContextValue } from "../../../root/ConfigurationContext";

export interface Db {
  companies: Company[];
  contacts: Contact[];
  contact_notes: ContactNote[];
  deals: Deal[];
  deal_notes: DealNote[];
  sales: Sale[];
  tags: Tag[];
  tasks: Task[];
  import_batches: ImportBatch[];
  brochures: Brochure[];
  call_assignments: CallAssignment[];
  call_logs: CallLog[];
  call_recordings: CallRecording[];
  meetings: Meeting[];
  configuration: Array<{ id: number; config: ConfigurationContextValue }>;
}
