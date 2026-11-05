import { BadRequestException, Injectable } from "@nestjs/common";
import { users, taxReviews as taxReviewTable } from "@simple-tax/db";
import { eq } from "drizzle-orm";
import zlib from "node:zlib";
import { PASSCODE_WRAP, RECOVERY_WRAP, normaliseRecoveryCode, open, seal, unwrapDek } from "./crypto";
import { RecordsService, type EmploymentData, type ExpenseData, type IncomeData, type ReliefData, type SourceDto } from "./records.service";
import type { Session } from "./sessions";

/**
 * Backup file (.simpletax): a small JSON envelope around one AES-256-GCM
 * blob, sealed with the profile's data key. The envelope also carries that
 * key wrapped by the profile's passcode and recovery code (as they were when
 * the backup was made), so the backup can be restored into any profile — on
 * a new machine too — by entering either of them. Without one, it's unreadable.
 *
 * Contents: every record, every receipt page (as JPEG bytes), tax-band
 * reviews and the profile's display settings. Generated PDFs are not
 * included; they can be regenerated from the records.
 */

const FORMAT = "simple-tax-backup";
/** 2 adds income sources; version 1 backups are still restored (sources made as at upgrade). */
const VERSION = 2;

type Envelope = {
  format: string;
  version: number;
  profileId: string;
  createdAt: string;
  data: string;
  /** The data key, wrapped as in the users table at backup time (base64). */
  keys: { dekSalt: string; byPasscode: string; recoverySalt: string; byRecovery: string };
};

type BackupData = {
  createdAt: string;
  profile: { name: string; businessName: string | null; currency: string; autoLockMinutes: number };
  /** Missing in version 1. */
  sources?: SourceDto[];
  income: ({ id: number; date: string; sourceId?: number } & IncomeData)[];
  expenses: ({ id: number; date: string; sourceId?: number; incomeId: number | null } & ExpenseData)[];
  employment: ({ id: number; taxYear: number; sourceId?: number } & EmploymentData)[];
  reliefs: ({ id: number; taxYear: number; expenseId: number | null } & ReliefData)[];
  receipts: { originalName: string; pageNumber: number; incomeId: number | null; expenseId: number | null; employmentId: number | null; jpeg: string }[];
  taxReviews: { taxYear: number; reviewedAt: string }[];
};

export type BackupPreview = {
  createdAt: string;
  profileName: string;
  years: number[];
  counts: { income: number; expenses: number; salary: number; reliefs: number; receipts: number };
};

@Injectable()
export class BackupService {
  constructor(private readonly records: RecordsService) {}

  async create(s: Session): Promise<{ name: string; data: Buffer }> {
    const r = this.records;
    const user = r.db.select().from(users).where(eq(users.id, s.userId)).get()!;
    const receipts: BackupData["receipts"] = [];
    const owners = [
      ...r.incomeList(s).map((x) => ({ incomeId: x.id })),
      ...r.expenseList(s).map((x) => ({ expenseId: x.id })),
      ...r.employmentList(s).map((x) => ({ employmentId: x.id })),
    ];
    for (const owner of owners) {
      for (const a of r.attachmentsOf(s, owner)) {
        const row = r.attachmentByFilename(s, a.filename)!;
        receipts.push({
          originalName: a.originalName, pageNumber: a.pageNumber,
          incomeId: row.incomeId, expenseId: row.expenseId, employmentId: row.employmentId,
          jpeg: (await r.readAttachment(s, row)).toString("base64"),
        });
      }
    }
    const data: BackupData = {
      createdAt: new Date().toISOString(),
      profile: { name: user.name, businessName: user.businessName, currency: user.currency, autoLockMinutes: user.autoLockMinutes },
      sources: r.sourceList(s),
      income: r.incomeList(s),
      expenses: r.expenseList(s),
      employment: r.employmentList(s),
      reliefs: r.reliefList(s),
      receipts,
      taxReviews: r.db.select().from(taxReviewTable).where(eq(taxReviewTable.userId, s.userId)).all().map(({ taxYear, reviewedAt }) => ({ taxYear, reviewedAt })),
    };
    const blob = seal(s.dek, zlib.gzipSync(JSON.stringify(data)), `backup:${s.userId}`);
    const b64 = (b: Buffer) => b.toString("base64");
    const envelope: Envelope = {
      format: FORMAT, version: VERSION, profileId: s.userId, createdAt: data.createdAt, data: b64(blob),
      keys: {
        dekSalt: b64(user.dekSalt), byPasscode: b64(user.dekWrappedByPasscode),
        recoverySalt: b64(user.recoverySalt), byRecovery: b64(user.dekWrappedByRecovery),
      },
    };
    const day = data.createdAt.slice(0, 10);
    return { name: `simpletax-backup-${day}.simpletax`, data: Buffer.from(JSON.stringify(envelope)) };
  }

  /**
   * Opens a backup. Same profile: the session key. Another profile: `secret`
   * must be the passcode or recovery code the backup's profile had then.
   */
  private async read(s: Session, file: Buffer, secret?: string): Promise<BackupData> {
    let envelope: Partial<Envelope>;
    try {
      envelope = JSON.parse(file.toString("utf8"));
    } catch {
      throw new BadRequestException("That file isn’t a SimpleTax backup.");
    }
    if (envelope.format !== FORMAT || typeof envelope.data !== "string") throw new BadRequestException("That file isn’t a SimpleTax backup.");
    if (envelope.version == null || envelope.version > VERSION) throw new BadRequestException("This backup was made by a newer version of SimpleTax.");
    let key = s.dek;
    if (envelope.profileId !== s.userId) {
      const k = envelope.keys;
      if (!secret || !k) {
        throw new BadRequestException({ statusCode: 400, code: "needs-secret", message: "This backup was made by another profile. Enter that profile’s passcode or recovery code to open it." });
      }
      const from = (v: string) => Buffer.from(v, "base64");
      const found =
        (await unwrapDek(from(k.byPasscode), secret, from(k.dekSalt), PASSCODE_WRAP)) ??
        (await unwrapDek(from(k.byRecovery), normaliseRecoveryCode(secret), from(k.recoverySalt), RECOVERY_WRAP));
      if (!found) throw new BadRequestException({ statusCode: 400, code: "needs-secret", message: "That passcode or recovery code doesn’t open this backup." });
      key = found;
    }
    try {
      return JSON.parse(zlib.gunzipSync(open(key, Buffer.from(envelope.data, "base64"), `backup:${envelope.profileId}`)).toString("utf8")) as BackupData;
    } catch {
      throw new BadRequestException("The backup is damaged or was changed after it was made.");
    }
  }

  async preview(s: Session, file: Buffer, secret?: string): Promise<BackupPreview> {
    return this.summarise(await this.read(s, file, secret));
  }

  private summarise(d: BackupData): BackupPreview {
    const years = new Set<number>([
      ...d.income.map((x) => Number(x.date.slice(0, 4))),
      ...d.expenses.map((x) => Number(x.date.slice(0, 4))),
      ...d.employment.map((x) => x.taxYear),
      ...d.reliefs.map((x) => x.taxYear),
    ]);
    return {
      createdAt: d.createdAt,
      profileName: d.profile.name,
      years: [...years].sort((a, b) => b - a),
      counts: {
        income: d.income.length, expenses: d.expenses.length, salary: d.employment.length, reliefs: d.reliefs.length,
        receipts: d.receipts.filter((x) => x.pageNumber === 1).length,
      },
    };
  }

  /**
   * Replaces every record of the profile with the backup's contents. A copy
   * of the current records is taken first and put back if anything fails.
   */
  async restore(s: Session, file: Buffer, secret?: string): Promise<BackupPreview> {
    const d = await this.read(s, file, secret);
    const preview = this.summarise(d);
    const safety = await this.read(s, (await this.create(s)).data);
    try {
      await this.apply(s, d);
    } catch (err) {
      await this.apply(s, safety);
      throw new BadRequestException(`Restore failed; your current records were kept. ${err instanceof Error ? err.message : ""}`.trim());
    }
    return preview;
  }

  private async apply(s: Session, d: BackupData) {
    const r = this.records;
    await r.eraseRecords(s);

    const sourceIds = new Map<number, number>();
    const incomeIds = new Map<number, number>();
    const incomeSource = new Map<number, number>();
    const expenseIds = new Map<number, number>();
    const jobIds = new Map<number, number>();
    r.db.transaction(() => {
      for (const x of d.sources ?? []) sourceIds.set(x.id, r.saveSource(s, x).id);
      const pick = r.sourcePicker(s);
      const mapped = (id: number | undefined) => (id != null ? sourceIds.get(id) : undefined);
      for (const x of d.income) {
        const sourceId = mapped(x.sourceId) ?? pick.side();
        incomeIds.set(x.id, r.saveIncome(s, { ...x, sourceId }).id);
        incomeSource.set(x.id, sourceId);
      }
      for (const x of d.expenses) {
        const incomeId = x.incomeId != null ? (incomeIds.get(x.incomeId) ?? null) : null;
        const sourceId = mapped(x.sourceId) ?? (x.incomeId != null ? incomeSource.get(x.incomeId) : undefined) ?? pick.side();
        expenseIds.set(x.id, r.saveExpense(s, { ...x, sourceId, incomeId }).id);
      }
      for (const x of d.employment) jobIds.set(x.id, r.saveEmployment(s, { ...x, sourceId: mapped(x.sourceId) ?? pick.salaried(x.employer, x.employmentType ?? "full-time") }).id);
      for (const x of d.reliefs) r.saveRelief(s, { ...x, expenseId: x.expenseId != null ? (expenseIds.get(x.expenseId) ?? null) : null });
      for (const t of d.taxReviews) r.db.insert(taxReviewTable).values({ userId: s.userId, ...t }).run();
      r.db.update(users).set({ currency: d.profile.currency, autoLockMinutes: d.profile.autoLockMinutes }).where(eq(users.id, s.userId)).run();
    });
    for (const x of d.receipts) {
      await r.storeAttachment(s, Buffer.from(x.jpeg, "base64"), {
        originalName: x.originalName, pageNumber: x.pageNumber,
        incomeId: x.incomeId != null ? incomeIds.get(x.incomeId) : null,
        expenseId: x.expenseId != null ? expenseIds.get(x.expenseId) : null,
        employmentId: x.employmentId != null ? jobIds.get(x.employmentId) : null,
      });
    }
  }
}
