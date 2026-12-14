import type { LucideIcon } from "lucide-react";
import {
  AlignLeft,
  Building2,
  Globe,
  Info,
  Mail,
  Megaphone,
  MessageCircle,
  Phone,
  Tag,
  UserRound,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import {
  useGetIdentity,
  useGetList,
  useLocaleState,
  useRecordContext,
  useTranslate,
} from "ra-core";
import { EditButton } from "@/components/admin/edit-button";
import { DeleteButton } from "@/components/admin/delete-button";
import { ShowButton } from "@/components/admin/show-button";
import { TextField } from "@/components/admin/text-field";

import { formatLocalizedDate } from "../misc/RelativeDate";
import { AsideSection, InfoRow } from "../misc/AsideSection";
import type { Company, Contact } from "../types";
import { useCompanySectors } from "./useCompanySectors";
import { useGetSalesName } from "../sales/useGetSalesName";
import { CompanyDocuments } from "../axicore/CompanyDocuments";
import { getCompanyCategoryLabel } from "./companyCategory";
import { SwotAnalysisAside } from "./SwotAnalysis";

interface CompanyAsideProps {
  link?: string;
}

export const CompanyAside = ({ link = "edit" }: CompanyAsideProps) => {
  const record = useRecordContext<Company>();
  const translate = useTranslate();
  if (!record) return null;

  return (
    <div className="hidden sm:block w-92 min-w-92">
      <div className="mb-3 flex flex-row space-x-1">
        {link === "edit" ? (
          <EditButton label={translate("resources.companies.action.edit")} />
        ) : (
          <ShowButton label={translate("resources.companies.action.show")} />
        )}
      </div>

      <ContextInfo record={record} />

      {/* AxiCore panel right below the lead details (owner, 2026-12-03) */}
      <CompanyDocuments companyId={record.id} />
      <SwotAnalysisAside />

      <CompanyInfo record={record} />

      <CategoryInfo record={record} />
      <BusinessDescriptionInfo record={record} />
      <DecisionMakersInfo record={record} />

      <PitchInfo record={record} />

      <AdditionalInfo record={record} />

      {link !== "edit" && (
        <div className="mt-6 pt-6 border-t hidden sm:flex flex-col gap-2 items-start">
          <DeleteButton
            className="h-6 cursor-pointer hover:bg-destructive/10! text-destructive! border-destructive! focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40"
            size="sm"
          />
        </div>
      )}
    </div>
  );
};

/** The company's primary contact, managed in the Contacts section of the form. */
export const CompanyInfo = ({ record }: { record: Company }) => {
  const translate = useTranslate();
  const { data } = useGetList<Contact>("contacts", {
    filter: { company_id: record.id, is_primary: true },
    pagination: { page: 1, perPage: 1 },
    sort: { field: "id", order: "ASC" },
  });
  const primary = data?.[0];
  if (!primary && !record.website) {
    return null;
  }

  const mobile = primary?.phone_jsonb?.[0]?.number;
  const email = primary?.email_jsonb?.[0]?.email;

  return (
    <AsideSection
      icon={UserRound}
      title={translate("resources.companies.contacts.primary", {
        _: "Primary contact",
      })}
    >
      {primary && (
        <Link
          to={`/contacts/${primary.id}/show`}
          className="font-semibold hover:underline"
        >
          {[primary.first_name, primary.last_name].filter(Boolean).join(" ")}
        </Link>
      )}
      {primary?.title && (
        <span className="text-sm text-muted-foreground">{primary.title}</span>
      )}
      {mobile && (
        <ContactLine icon={Phone}>
          <a className="hover:underline" href={`tel:${mobile}`}>
            {mobile}
          </a>
        </ContactLine>
      )}
      {primary?.whatsapp_number && (
        <ContactLine icon={MessageCircle}>
          <a
            className="hover:underline"
            href={`https://wa.me/${primary.whatsapp_number.replace(/\D/g, "")}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {primary.whatsapp_number}
          </a>
        </ContactLine>
      )}
      {email && (
        <ContactLine icon={Mail}>
          <a className="hover:underline" href={`mailto:${email}`}>
            {email}
          </a>
        </ContactLine>
      )}
      {record.website && (
        <ContactLine icon={Globe}>
          <a
            className="hover:underline"
            href={
              record.website.startsWith("http")
                ? record.website
                : `https://${record.website}`
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            {record.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
          </a>
        </ContactLine>
      )}
    </AsideSection>
  );
};

/** One contact route of the primary contact: an icon chip and the link. */
const ContactLine = ({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) => (
  <div className="flex min-h-8 min-w-0 items-center gap-2.5 [&_a]:truncate">
    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
      <Icon className="size-3.5" />
    </span>
    {children}
  </div>
);

export const ContextInfo = ({ record }: { record: Company }) => {
  const { sectors } = useCompanySectors();
  const translate = useTranslate();
  const [locale = "en"] = useLocaleState();
  const sectorLabel =
    sectors.find((s) => s.value === record.sector)?.label ?? record.sector;
  if (
    !record.lead_date &&
    !sectorLabel &&
    !record.city &&
    !record.address &&
    !record.website &&
    !record.phone_number &&
    !record.email &&
    !record.whatsapp_number &&
    !record.priority
  ) {
    return null;
  }

  const priorityLabel =
    record.priority === "high"
      ? "High"
      : record.priority === "low"
        ? "Low"
        : record.priority === "medium"
          ? "Medium"
          : record.priority;

  return (
    <AsideSection
      icon={Building2}
      noGap
      title={translate("resources.companies.field_categories.lead")}
    >
      <dl>
        {record.lead_date && (
          <InfoRow label={translate("resources.companies.fields.lead_date")}>
            {formatLocalizedDate(`${record.lead_date}T00:00:00`, locale)}
          </InfoRow>
        )}
        {record.website && (
          <InfoRow label={translate("resources.companies.fields.website")}>
            <a
              href={
                record.website.startsWith("http")
                  ? record.website
                  : `https://${record.website}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              {record.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
            </a>
          </InfoRow>
        )}
        {sectorLabel && (
          <InfoRow label={translate("resources.companies.fields.sector")}>
            {sectorLabel}
          </InfoRow>
        )}
        {record.phone_number && (
          <InfoRow label={translate("resources.companies.fields.phone_number")}>
            {record.phone_number}
          </InfoRow>
        )}
        {record.whatsapp_number && (
          <InfoRow
            label={translate("resources.companies.fields.whatsapp_number")}
          >
            {record.whatsapp_number}
          </InfoRow>
        )}
        {record.email && (
          <InfoRow label={translate("resources.companies.fields.email")}>
            {record.email}
          </InfoRow>
        )}
        {record.address && (
          <InfoRow label={translate("resources.companies.fields.address")}>
            {record.address}
          </InfoRow>
        )}
        {record.city && (
          <InfoRow label={translate("resources.companies.fields.city")}>
            <TextField source="city" />
          </InfoRow>
        )}
        {priorityLabel && (
          <InfoRow label={translate("resources.companies.fields.priority")}>
            <PriorityBadge value={record.priority} label={priorityLabel} />
          </InfoRow>
        )}
      </dl>
    </AsideSection>
  );
};

export const BusinessDescriptionInfo = ({ record }: { record: Company }) => {
  const translate = useTranslate();
  if (!record.business_description) {
    return null;
  }

  return (
    <AsideSection
      icon={AlignLeft}
      title={translate("resources.companies.fields.business_description")}
    >
      <p className="text-sm leading-6 whitespace-pre-line text-foreground/90">
        {record.business_description}
      </p>
    </AsideSection>
  );
};

export const CategoryInfo = ({ record }: { record: Company }) => {
  const translate = useTranslate();
  return (
    <AsideSection
      icon={Tag}
      title={translate("resources.companies.fields.category")}
    >
      <span className="w-fit rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
        {getCompanyCategoryLabel(record.category)}
      </span>
    </AsideSection>
  );
};

export const DecisionMakersInfo = ({ record }: { record: Company }) => {
  const translate = useTranslate();
  if (!record.decision_makers) {
    return null;
  }

  return (
    <AsideSection
      icon={Users}
      title={translate("resources.companies.fields.decision_makers")}
    >
      <p className="text-sm whitespace-pre-line">{record.decision_makers}</p>
    </AsideSection>
  );
};

export const PitchInfo = ({ record }: { record: Company }) => {
  const translate = useTranslate();
  if (!record.pitch_point) {
    return null;
  }

  return (
    <AsideSection
      icon={Megaphone}
      title={translate("resources.companies.fields.pitch_point")}
    >
      <p className="border-l-2 border-primary/40 pl-3 text-sm leading-6 whitespace-pre-line">
        {record.pitch_point}
      </p>
    </AsideSection>
  );
};

export const AdditionalInfo = ({ record }: { record: Company }) => {
  const translate = useTranslate();
  const [locale = "en"] = useLocaleState();
  const { identity } = useGetIdentity();
  const isCurrentUser = record.sales_id === identity?.id;
  const salesName = useGetSalesName(record.sales_id, {
    enabled: !isCurrentUser,
  });
  if (
    !record.created_at &&
    !record.sales_id &&
    !record.description &&
    !record.context_links
  ) {
    return null;
  }
  const getBaseURL = (url: string) => {
    const urlObject = new URL(url.startsWith("http") ? url : `https://${url}`);
    return urlObject.hostname;
  };

  return (
    <AsideSection
      icon={Info}
      title={translate("resources.companies.field_categories.additional_info")}
    >
      {record.description && (
        <p className="text-sm  mb-1">{record.description}</p>
      )}
      {record.context_links && (
        <div className="flex flex-col">
          {record.context_links.map((link, index) =>
            link ? (
              <a
                key={index}
                className="text-sm underline hover:no-underline mb-1"
                href={link.startsWith("http") ? link : `https://${link}`}
                target="_blank"
                rel="noopener noreferrer"
                title={link}
              >
                {getBaseURL(link)}
              </a>
            ) : null,
          )}
        </div>
      )}
      {record.sales_id !== null && (
        <div className="inline-flex text-sm text-muted-foreground mb-1">
          {translate(
            isCurrentUser
              ? "resources.companies.followed_by_you"
              : "resources.companies.followed_by",
            { name: salesName },
          )}
        </div>
      )}
      {record.created_at && (
        <p className="text-sm text-muted-foreground mb-1">
          {translate("resources.companies.added_on", {
            date: formatLocalizedDate(record.created_at, locale),
          })}{" "}
        </p>
      )}
    </AsideSection>
  );
};

const PRIORITY_TONE: Record<string, string> = {
  high: "bg-red-500/12 text-red-700 dark:text-red-400",
  medium: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  low: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
};

const PriorityBadge = ({
  value,
  label,
}: {
  value?: string | null;
  label: string;
}) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
      PRIORITY_TONE[value ?? ""] ?? "bg-muted text-muted-foreground"
    }`}
  >
    <span className="size-1.5 rounded-full bg-current" />
    {label}
  </span>
);
