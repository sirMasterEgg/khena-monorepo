import {
  type Attachment,
  MESSAGE_ATTACHMENT_MIME_TYPES,
  type PrivateFile,
} from "../../domain/career/attachment";
import {
  type Inquiry,
  type Lead,
  type NewsletterSubscriber,
  nextReadAt,
  nextStarredAt,
  normalizeEmail,
} from "../../domain/inquiry/inquiry";
import type {
  InquiryFilter,
  LeadRepository,
  NewsletterRepository,
} from "../../domain/inquiry/inquiry.repository";
import {
  inquiryReceivedNotification,
  leadReceivedNotification,
  newsletterSubscribedNotification,
} from "../../domain/notification/notification";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import {
  discardObject,
  openAttachment,
  type PrivateAttachmentDeps,
  uploadPrivateFile,
} from "../career/private-attachment";
import type { Clock } from "../ports/clock.port";
import type { StoredObject } from "../ports/file-storage.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

function required(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new BusinessRuleError(`${field} is required`);
  return trimmed;
}

// ---------------------------------------------------------------------------------------------
// Pesan kontak

interface InquiryDeps extends PrivateAttachmentDeps {
  uow: UnitOfWork;
  clock: Clock;
}

export interface SubmitInquiryInput {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  attachment?: PrivateFile;
}

/** Pesan dari form kontak publik (actor guest). */
export class SubmitInquiryUseCase implements UseCase<SubmitInquiryInput, { id: string }> {
  readonly name = "inquiry.message.submit";
  constructor(private readonly deps: InquiryDeps) {}

  async execute(input: SubmitInquiryInput, ctx: ActionContext): Promise<{ id: string }> {
    const name = required(input.name, "name");
    const phone = required(input.phone, "phone");
    const subject = required(input.subject, "subject");
    const message = required(input.message, "message");
    const email = normalizeEmail(input.email);
    if (!email) throw new BusinessRuleError("email is required");

    const attachment = input.attachment
      ? await uploadPrivateFile(
          this.deps,
          input.attachment,
          "inquiries",
          MESSAGE_ATTACHMENT_MIME_TYPES,
        )
      : null;
    const id = this.deps.ids.next();
    try {
      await this.deps.uow.run(async (repos) => {
        if (attachment) await repos.attachments.create(attachment, ctx.actor);
        await repos.inquiries.create(
          { id, name, email, phone, subject, message, attachmentId: attachment?.id ?? null },
          ctx.actor,
        );
        await repos.notifications.create(
          inquiryReceivedNotification(this.deps.ids.next(), { id, name, subject }),
          ctx.actor,
        );
      });
    } catch (error) {
      if (attachment) await discardObject(this.deps, attachment.objectKey);
      throw error;
    }
    return { id };
  }
}

export class ListInquiriesUseCase implements UseCase<InquiryFilter, Paginated<Inquiry>> {
  readonly name = "inquiry.message.list";
  constructor(private readonly deps: Pick<InquiryDeps, "uow">) {}
  execute(input: InquiryFilter) {
    return this.deps.uow.run((repos) => repos.inquiries.list(input));
  }
}

async function loadInquiry(uow: UnitOfWork, id: string): Promise<Inquiry> {
  const inquiry = await uow.run((repos) => repos.inquiries.findById(id));
  if (!inquiry) throw new NotFoundError("inquiry not found");
  return inquiry;
}

export class GetInquiryUseCase implements UseCase<{ id: string }, Inquiry> {
  readonly name = "inquiry.message.get";
  constructor(private readonly deps: Pick<InquiryDeps, "uow">) {}
  execute(input: { id: string }) {
    return loadInquiry(this.deps.uow, input.id);
  }
}

/** Idempoten: waktu baca pertama dipertahankan dan tidak ada UPDATE bila sudah dibaca. */
export class MarkInquiryReadUseCase implements UseCase<{ id: string }, Inquiry> {
  readonly name = "inquiry.message.mark_read";
  constructor(private readonly deps: Pick<InquiryDeps, "uow" | "clock">) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const inquiry = await loadInquiry(this.deps.uow, input.id);
    if (inquiry.readAt) return inquiry;
    const readAt = nextReadAt(inquiry.readAt, this.deps.clock.now());
    return this.deps.uow.run((repos) => repos.inquiries.update(inquiry.id, { readAt }, ctx.actor));
  }
}

/** Toggle bintang. */
export class ToggleInquiryStarUseCase implements UseCase<{ id: string }, Inquiry> {
  readonly name = "inquiry.message.toggle_star";
  constructor(private readonly deps: Pick<InquiryDeps, "uow" | "clock">) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const inquiry = await loadInquiry(this.deps.uow, input.id);
    const starredAt = nextStarredAt(inquiry.starredAt, this.deps.clock.now());
    return this.deps.uow.run((repos) =>
      repos.inquiries.update(inquiry.id, { starredAt }, ctx.actor),
    );
  }
}

/** Hanya menandai sudah dibalas (tidak mengirim email); selalu menimpa waktu balasan terakhir. */
export class MarkInquiryRepliedUseCase implements UseCase<{ id: string }, Inquiry> {
  readonly name = "inquiry.message.mark_replied";
  constructor(private readonly deps: Pick<InquiryDeps, "uow" | "clock">) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const inquiry = await loadInquiry(this.deps.uow, input.id);
    const repliedAt = this.deps.clock.now();
    return this.deps.uow.run((repos) =>
      repos.inquiries.update(inquiry.id, { repliedAt }, ctx.actor),
    );
  }
}

/** Soft delete pesan beserta lampirannya; objek lampiran dihapus dari storage (data pribadi). */
export class DeleteInquiryUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "inquiry.message.delete";
  constructor(private readonly deps: Pick<InquiryDeps, "uow" | "storage" | "logger">) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const attachment = await this.deps.uow.run(async (repos) => {
      const inquiry = await repos.inquiries.findById(input.id);
      if (!inquiry) throw new NotFoundError("inquiry not found");
      await repos.inquiries.softDelete(inquiry.id, ctx.actor);
      if (inquiry.attachment) await repos.attachments.softDelete(inquiry.attachment.id, ctx.actor);
      return inquiry.attachment;
    });
    if (attachment) await discardObject(this.deps, attachment.objectKey);
    return { id: input.id };
  }
}

export class DownloadInquiryAttachmentUseCase
  implements UseCase<{ id: string }, { attachment: Attachment; object: StoredObject }>
{
  readonly name = "inquiry.message.download_attachment";
  constructor(private readonly deps: Pick<InquiryDeps, "uow" | "storage">) {}

  async execute(input: { id: string }) {
    const inquiry = await loadInquiry(this.deps.uow, input.id);
    if (!inquiry.attachment) throw new NotFoundError("attachment not found");
    return openAttachment(this.deps.storage, inquiry.attachment);
  }
}

// ---------------------------------------------------------------------------------------------
// Lead (permintaan katalog)

export interface CreateLeadInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  country: string;
  industry: string;
  marketingConsent: boolean;
  privacyConsent: boolean;
}

export class CreateLeadUseCase implements UseCase<CreateLeadInput, { id: string }> {
  readonly name = "marketing.lead.create";
  constructor(private readonly deps: { uow: UnitOfWork; ids: IdGenerator }) {}

  async execute(input: CreateLeadInput, ctx: ActionContext) {
    if (!input.privacyConsent) throw new BusinessRuleError("privacy consent is required");
    const email = normalizeEmail(input.email);
    if (!email) throw new BusinessRuleError("email is required");
    const id = this.deps.ids.next();
    const lead = {
      id,
      firstName: required(input.firstName, "first name"),
      lastName: required(input.lastName, "last name"),
      email,
      phone: input.phone?.trim() || null,
      country: required(input.country, "country"),
      industry: required(input.industry, "industry"),
      marketingConsent: input.marketingConsent,
      privacyConsent: true,
    };
    await this.deps.uow.run(async (repos) => {
      await repos.leads.create(lead, ctx.actor);
      await repos.notifications.create(
        leadReceivedNotification(this.deps.ids.next(), lead),
        ctx.actor,
      );
    });
    return { id };
  }
}

export class ListLeadsUseCase implements UseCase<PageQuery & { search?: string }, Paginated<Lead>> {
  readonly name = "marketing.lead.list";
  constructor(private readonly deps: { leads: LeadRepository }) {}
  execute(input: PageQuery & { search?: string }) {
    return this.deps.leads.list(input);
  }
}

export class DeleteLeadUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "marketing.lead.delete";
  constructor(private readonly deps: { leads: LeadRepository }) {}
  async execute(input: { id: string }, ctx: ActionContext) {
    if (!(await this.deps.leads.findById(input.id))) throw new NotFoundError("lead not found");
    await this.deps.leads.softDelete(input.id, ctx.actor);
    return { id: input.id };
  }
}

// ---------------------------------------------------------------------------------------------
// Newsletter

/**
 * Email yang sudah terdaftar dianggap sukses tanpa duplikat dan tanpa membedakan respons
 * (supaya keberadaan email tidak bocor).
 */
export class SubscribeNewsletterUseCase
  implements UseCase<{ email: string }, { created: boolean }>
{
  readonly name = "marketing.newsletter.subscribe";
  constructor(private readonly deps: { uow: UnitOfWork; ids: IdGenerator }) {}

  async execute(input: { email: string }, ctx: ActionContext) {
    const email = normalizeEmail(input.email);
    if (!email) throw new BusinessRuleError("email is required");
    const created = await this.deps.uow.run(async (repos) => {
      const inserted = await repos.newsletter.createIfAbsent(
        { id: this.deps.ids.next(), email, source: "footer" },
        ctx.actor,
      );
      if (inserted) {
        await repos.notifications.create(
          newsletterSubscribedNotification(this.deps.ids.next(), { email }),
          ctx.actor,
        );
      }
      return inserted;
    });
    return { created };
  }
}

export class ListNewsletterSubscribersUseCase
  implements UseCase<PageQuery & { search?: string }, Paginated<NewsletterSubscriber>>
{
  readonly name = "marketing.newsletter.list";
  constructor(private readonly deps: { newsletter: NewsletterRepository }) {}
  execute(input: PageQuery & { search?: string }) {
    return this.deps.newsletter.list(input);
  }
}

export class DeleteNewsletterSubscriberUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "marketing.newsletter.delete";
  constructor(private readonly deps: { newsletter: NewsletterRepository }) {}
  async execute(input: { id: string }, ctx: ActionContext) {
    if (!(await this.deps.newsletter.findById(input.id))) {
      throw new NotFoundError("subscriber not found");
    }
    await this.deps.newsletter.softDelete(input.id, ctx.actor);
    return { id: input.id };
  }
}
