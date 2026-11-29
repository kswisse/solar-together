export type Role = "customer" | "epc" | "admin";
export type CustomerType = "household" | "shop" | "small_business" | "sme";
export type GroupStatus =
  | "gathering"
  | "normalizing"
  | "receiving_quotes"
  | "comparing"
  | "closed"
  | "cancelled";

export interface EpcProfile {
  company_name: string;
  description: string | null;
  services: string[];
  operating_provinces: string[];
  verification_status: "unverified" | "pending" | "verified" | "rejected";
  is_verified: boolean;
  submitted_at: string | null;
  reviewed_at: string | null;
  tax_code?: string | null;
  verification_documents?: string[];
  verification_note?: string | null;
  reviewed_by?: { id: number; full_name: string; email: string } | null;
}

export interface Me {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  status: string;
  created_at: string;
  epc?: EpcProfile;
  customer?: {
    customer_type: CustomerType | null;
    province: string | null;
    district: string | null;
    consent_share_contact: boolean;
    consent_privacy_at: string | null;
  };
}

export interface Membership {
  id: number;
  participation_status: "interested" | "withdrawn";
  assessment_id: number | null;
  share_contact_with_epc: boolean;
  contact_consent_at: string | null;
  joined_at: string;
}

export interface Group {
  id: number;
  name: string;
  province: string;
  district: string | null;
  customer_segment: CustomerType;
  description: string;
  target_members: number;
  member_count: number;
  status: GroupStatus;
  deadline: string | null;
  created_at: string;
  has_rfq: boolean;
  quote_count: number;
  is_creator: boolean;
  my_membership: Membership | null;
  is_demo: boolean;
  aggregate?: {
    members_with_assessment: number;
    total_estimated_capacity_kwp: number;
    average_monthly_bill: number | null;
    note: string;
  } | null;
  can_manage?: boolean;
  next_actions?: string[];
}

export interface GroupPage {
  items: Group[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface Rfq {
  id: number;
  group_id: number;
  requirements: string;
  required_documents: string[];
  submission_deadline: string;
  status: "open" | "closed";
  created_at: string;
  contacts?: {
    full_name: string;
    phone: string;
    joined_at: string | null;
    consent_at: string | null;
  }[];
  contacts_withheld_reason?: string;
}

export interface Quote {
  id: number;
  rfq_id: number;
  epc_id: number;
  epc_name: string;
  epc_verification_status: string;
  epc_is_verified: boolean;
  total_price: number | null;
  system_capacity_kwp: number | null;
  panel_brand: string | null;
  panel_model: string | null;
  inverter_brand: string | null;
  inverter_model: string | null;
  equipment_specs: string | null;
  installation_scope: string | null;
  equipment_warranty_months: number | null;
  installation_warranty_months: number | null;
  maintenance_terms: string | null;
  estimated_schedule_days: number | null;
  exclusions: string | null;
  validity_date: string | null;
  supporting_documents: string[];
  status: string;
  created_at: string;
  updated_at: string;
  missing_fields: string[];
  completeness: number;
  price_per_kwp: number | null;
}

export interface EstimateAssumption {
  key: string;
  value: number;
  label: string;
  unit: string;
  note: string;
}

export interface EstimateResult {
  status: "ok" | "insufficient_data";
  message: string | null;
  label: string;
  inputs: Record<string, number | null>;
  assumptions: EstimateAssumption[];
  steps: { label: string; expression: string; result: string }[];
  results: {
    electricity_price_vnd_per_kwh: number;
    price_source: string;
    consumption_source: string;
    daytime_ratio: number;
    daytime_ratio_source: string;
    capacity_kwp: number;
    capacity_limited_by: string;
    annual_production_kwh: number;
    self_consumed_kwh: number;
    annual_savings_vnd: number;
    estimated_investment_vnd: number;
    simple_payback_years: number | null;
  } | null;
  warnings: string[];
  limitations: string[];
}

export interface Assessment {
  id: number;
  customer_id: number;
  customer_type: CustomerType;
  province: string;
  district: string | null;
  monthly_bill: number | null;
  monthly_consumption_kwh: number | null;
  daytime_ratio: number | null;
  roof_area_m2: number | null;
  roof_authorization: string;
  timeframe: string;
  input_assumptions: { assumptions?: EstimateAssumption[]; label?: string };
  calculated_results: {
    status?: string;
    results?: EstimateResult["results"];
    steps?: EstimateResult["steps"];
    warnings?: string[];
    limitations?: string[];
  };
  estimate_status: "ok" | "insufficient_data";
  created_at: string;
}

export interface Complaint {
  id: number;
  subject: string;
  body: string;
  status: "open" | "resolved";
  admin_note: string | null;
  created_at: string;
  resolved_at: string | null;
  related_group_id?: number | null;
  reporter?: { id: number; full_name: string; email: string } | null;
}

export interface AdminUser extends Me {
  is_demo: boolean;
}

export interface AuditEntry {
  id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  detail: Record<string, unknown>;
  created_at: string;
  actor: { id: number; full_name: string; role: Role } | null;
}
