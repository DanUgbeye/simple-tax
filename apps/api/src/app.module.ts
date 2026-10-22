import { Module } from "@nestjs/common";
import { RecordsService } from "./records.service";
import { YearsController } from "./controllers/years.controller";
import { SummaryController } from "./controllers/summary.controller";
import { IncomeController } from "./controllers/income.controller";
import { ExpensesController } from "./controllers/expenses.controller";
import { SalaryController } from "./controllers/salary.controller";
import { SettingsController } from "./controllers/settings.controller";
import { ReceiptsController } from "./controllers/receipts.controller";
import { RecordsController } from "./controllers/records.controller";
import { AttachmentsController } from "./controllers/attachments.controller";

@Module({
  controllers: [
    YearsController,
    SummaryController,
    IncomeController,
    ExpensesController,
    SalaryController,
    SettingsController,
    ReceiptsController,
    RecordsController,
    AttachmentsController,
  ],
  providers: [RecordsService],
})
export class AppModule {}
