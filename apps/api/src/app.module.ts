import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { RecordsService } from "./records.service";
import { ProfilesService } from "./profiles.service";
import { ExportsService } from "./exports.service";
import { BackupService } from "./backup.service";
import { SessionGuard, SessionStore } from "./sessions";
import { YearsController } from "./controllers/years.controller";
import { SummaryController } from "./controllers/summary.controller";
import { IncomeController } from "./controllers/income.controller";
import { ExpensesController } from "./controllers/expenses.controller";
import { SalaryController } from "./controllers/salary.controller";
import { AttachmentsController } from "./controllers/attachments.controller";
import { ProfilesController } from "./controllers/profiles.controller";
import { BackupController } from "./controllers/backup.controller";
import { ExportsController } from "./controllers/exports.controller";
import { SourcesController } from "./controllers/sources.controller";

@Module({
  controllers: [
    ProfilesController,
    YearsController,
    SourcesController,
    SummaryController,
    IncomeController,
    ExpensesController,
    SalaryController,
    AttachmentsController,
    BackupController,
    ExportsController,
  ],
  providers: [
    RecordsService,
    ProfilesService,
    ExportsService,
    BackupService,
    SessionStore,
    // Every route needs an unlocked session unless marked @Public().
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AppModule {}
