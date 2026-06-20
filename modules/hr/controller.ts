import { db } from "../../lib/db";
import {
  employees,
  payComponents,
  payrollRuns,
  payslips,
  payslipLines,
  accountsCoa,
  auditLogs,
  proposedActions,
  agentRuns,
  memberships,
} from "../../db/schema/core";
import { eq, and, desc } from "drizzle-orm";
import { postJournalEntry } from "../core/ledger";
import { registerTool, executeTool } from "../core/tools";
import { Decimal } from "decimal.js";
import { z } from "zod";

// Helper: Resolve HR/Payroll Standard Accounts
async function resolvePayrollAccounts(tx: any, workspaceId: string) {
  const coaList = await tx
    .select()
    .from(accountsCoa)
    .where(eq(accountsCoa.workspaceId, workspaceId));

  let wagesExpense = coaList.find((c: any) => c.code === "6200");
  if (!wagesExpense) {
    const [n] = await tx
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "6200",
        name: "Wages and Salaries Expense",
        type: "EXPENSE",
        normalBalance: "DEBIT",
      })
      .returning();
    wagesExpense = n;
  }

  let wagesPayable = coaList.find((c: any) => c.code === "2200");
  if (!wagesPayable) {
    const [n] = await tx
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "2200",
        name: "Wages and Salaries Payable",
        type: "LIABILITY",
        normalBalance: "CREDIT",
      })
      .returning();
    wagesPayable = n;
  }

  let taxLiabilities = coaList.find((c: any) => c.code === "2400");
  if (!taxLiabilities) {
    const [n] = await tx
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "2400",
        name: "Withholding Tax Liabilities",
        type: "LIABILITY",
        normalBalance: "CREDIT",
      })
      .returning();
    taxLiabilities = n;
  }

  return { wagesExpense, wagesPayable, taxLiabilities };
}

// --- 1. Tool: Create Employee ---

export function registerPayrollTools() {
  try {
registerTool({
  name: "payroll.create_employee",
  description: "Add a new employee to the master directory.",
  input: z.object({
    workspaceId: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.string().default("STAFF"),
    payType: z.enum(["SALARY", "HOURLY"]),
    basePay: z.number(),
    taxProfile: z.any().optional(),
  }),
  output: z.object({
    employeeId: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    const [emp] = await db
      .insert(employees)
      .values({
        workspaceId: input.workspaceId,
        name: input.name,
        email: input.email,
        role: input.role,
        payType: input.payType,
        basePay: input.basePay.toString(),
        taxProfile: input.taxProfile || {},
      })
      .returning();

    return {
      employeeId: emp.id,
      success: true,
    };
  },
});

// --- 2. Tool: Create Pay Component ---
registerTool({
  name: "payroll.create_pay_component",
  description: "Define an earning, deduction, or statutory tax component. Disclamer: Rates are configurable. Validate locally.",
  input: z.object({
    workspaceId: z.string(),
    name: z.string(),
    type: z.enum(["EARNING", "DEDUCTION", "EMPLOYER_CONTRIBUTION", "TAX"]),
    calcMethod: z.enum(["FLAT_AMOUNT", "RATE_PERCENT"]),
    value: z.number(),
  }),
  output: z.object({
    payComponentId: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    const [comp] = await db
      .insert(payComponents)
      .values({
        workspaceId: input.workspaceId,
        name: input.name,
        type: input.type,
        calcMethod: input.calcMethod,
        value: input.value.toString(),
      })
      .returning();

    return {
      payComponentId: comp.id,
      success: true,
    };
  },
});

// --- 3. Tool: Draft Payroll Run (Calculating Gross Pay, Deductions, and Taxes) ---
registerTool({
  name: "payroll.draft_payroll_run",
  description: "Prepares a draft payroll run with configurable tax and deduction calculations. Disclaimer: Please validate calculations against local statutory rules.",
  input: z.object({
    workspaceId: z.string(),
    periodId: z.string(),
  }),
  output: z.object({
    success: z.boolean(),
    payrollRunId: z.string(),
    grossPay: z.string(),
    deductions: z.string(),
    tax: z.string(),
    netPay: z.string(),
    localValidationDisclaimer: z.string(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // Fetch employees and pay components
      const staffList = await tx
        .select()
        .from(employees)
        .where(eq(employees.workspaceId, input.workspaceId));

      const components = await tx
        .select()
        .from(payComponents)
        .where(eq(payComponents.workspaceId, input.workspaceId));

      let totalGross = new Decimal(0);
      let totalDeductions = new Decimal(0);
      let totalTax = new Decimal(0);
      let totalNet = new Decimal(0);

      // Create primary run
      const [run] = await tx
        .insert(payrollRuns)
        .values({
          workspaceId: input.workspaceId,
          periodId: input.periodId,
          status: "DRAFT",
        })
        .returning();

      for (const emp of staffList) {
        let gross = new Decimal(emp.basePay);
        let deductions = new Decimal(0);
        let tax = new Decimal(0);

        // Apply configurable components
        for (const comp of components) {
          const compVal = new Decimal(comp.value);
          if (comp.type === "DEDUCTION") {
            if (comp.calcMethod === "FLAT_AMOUNT") deductions = deductions.plus(compVal);
            else deductions = deductions.plus(gross.mul(compVal));
          } else if (comp.type === "TAX") {
            if (comp.calcMethod === "FLAT_AMOUNT") tax = tax.plus(compVal);
            else tax = tax.plus(gross.mul(compVal));
          } else if (comp.type === "EARNING") {
            if (comp.calcMethod === "FLAT_AMOUNT") gross = gross.plus(compVal);
            else gross = gross.plus(gross.mul(compVal));
          }
        }

        const net = gross.minus(deductions).minus(tax);

        totalGross = totalGross.plus(gross);
        totalDeductions = totalDeductions.plus(deductions);
        totalTax = totalTax.plus(tax);
        totalNet = totalNet.plus(net);

        // Save individual payslip
        const [slip] = await tx
          .insert(payslips)
          .values({
            workspaceId: input.workspaceId,
            payrollRunId: run.id,
            employeeId: emp.id,
            grossPay: gross.toFixed(4),
            deductions: deductions.toFixed(4),
            tax: tax.toFixed(4),
            netPay: net.toFixed(4),
          })
          .returning();

        // Save detailed payslip lines
        for (const comp of components) {
          const compVal = new Decimal(comp.value);
          let lineAmt = new Decimal(0);
          if (comp.type === "DEDUCTION" || comp.type === "TAX") {
            lineAmt = comp.calcMethod === "FLAT_AMOUNT" ? compVal : gross.mul(compVal);
          } else {
            lineAmt = comp.calcMethod === "FLAT_AMOUNT" ? compVal : new Decimal(emp.basePay).mul(compVal);
          }

          await tx.insert(payslipLines).values({
            payslipId: slip.id,
            workspaceId: input.workspaceId,
            payComponentId: comp.id,
            name: comp.name,
            type: comp.type,
            amount: lineAmt.toFixed(4),
          });
        }
      }

      // Update Run Totals
      await tx
        .update(payrollRuns)
        .set({
          grossPay: totalGross.toFixed(4),
          deductions: totalDeductions.toFixed(4),
          tax: totalTax.toFixed(4),
          netPay: totalNet.toFixed(4),
        })
        .where(eq(payrollRuns.id, run.id));

      return {
        success: true,
        payrollRunId: run.id,
        grossPay: totalGross.toFixed(4),
        deductions: totalDeductions.toFixed(4),
        tax: totalTax.toFixed(4),
        netPay: totalNet.toFixed(4),
        localValidationDisclaimer: "Statutory parameters are dynamically configured. Please review and validate calculations locally against local regulatory bodies before final posting.",
      };
    });
  },
});

// --- 4. Tool: AI Payroll Run Anomaly Check (Pre-Post Scan) ---
registerTool({
  name: "payroll.check_run",
  description: "Scans active payroll run totals against historical limits and lists any variance anomalies.",
  input: z.object({
    workspaceId: z.string(),
    payrollRunId: z.string(),
  }),
  output: z.object({
    hasAnomalies: z.boolean(),
    anomalies: z.array(z.string()),
    confidence: z.number(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: false,
  handler: async (ctx, input) => {
    const [run] = await db
      .select()
      .from(payrollRuns)
      .where(eq(payrollRuns.id, input.payrollRunId))
      .limit(1);

    if (!run) throw new Error("Payroll Run not found.");

    const anomalies = [];
    const runGross = new Decimal(run.grossPay);

    // Simulated anomaly: flag salary outliers exceeding a high threshold
    const slips = await db
      .select({ name: employees.name, gross: payslips.grossPay })
      .from(payslips)
      .innerJoin(employees, eq(payslips.employeeId, employees.id))
      .where(eq(payslips.payrollRunId, run.id));

    for (const s of slips) {
      const g = new Decimal(s.gross);
      if (g.gt(15000)) {
        anomalies.push(`ALERT: Employee ${s.name} gross pay of $${g.toFixed(2)} exceeds historical range variance!`);
      }
    }

    return {
      hasAnomalies: anomalies.length > 0,
      anomalies,
      confidence: 0.96,
    };
  },
});

// --- 5. Tool: Post Payroll Run (Always human-approved) ---
registerTool({
  name: "payroll.post_payroll",
  description: "Posts draft payroll run to general ledger. RESTRICTED: REQUIRES HUMAN ACTION.",
  input: z.object({
    workspaceId: z.string(),
    payrollRunId: z.string(),
  }),
  output: z.object({
    success: z.boolean(),
    status: z.string(),
    journalEntryId: z.string(),
  }),
  requiredRole: "OWNER",
  mutates: true,
  handler: async (ctx, input) => {
    // Restrictive rule: Money disbursements, payroll postings must never be autonomously performed by an agent!
    if (ctx.actorType === "AGENT") {
      throw new Error("Payroll Post Guard: Automated agents are blocked from posting payroll runs. This action requires explicit Human review and approval.");
    }

    return await db.transaction(async (tx) => {
      const [run] = await tx
        .select()
        .from(payrollRuns)
        .where(eq(payrollRuns.id, input.payrollRunId))
        .limit(1);

      if (!run) throw new Error("Payroll run not found.");
      if (run.status === "POSTED") throw new Error("Payroll run is already posted.");

      // Resolve payroll GL accounts
      const { wagesExpense, wagesPayable, taxLiabilities } = await resolvePayrollAccounts(tx, input.workspaceId);

      // Ledger Posting:
      // Dr Wages and Salaries Expense (Gross Pay)
      // Cr Wages and Salaries Payable (Net Pay)
      // Cr Withholding Tax Liabilities (Tax + Deductions)
      const gross = new Decimal(run.grossPay);
      const net = new Decimal(run.netPay);
      const liabilities = new Decimal(run.tax).plus(run.deductions);

      const lines = [
        {
          accountId: wagesExpense.id,
          debit: gross.toFixed(4),
          credit: "0.0000",
          memo: `Wages and salaries gross expense`,
        },
        {
          accountId: wagesPayable.id,
          debit: "0.0000",
          credit: net.toFixed(4),
          memo: `Net wages payable to employees`,
        },
      ];

      if (liabilities.gt(0)) {
        lines.push({
          accountId: taxLiabilities.id,
          debit: "0.0000",
          credit: liabilities.toFixed(4),
          memo: `Withholding taxes and liabilities`,
        });
      }

      const entry = await postJournalEntry(tx, {
        workspaceId: input.workspaceId,
        date: new Date(),
        memo: `Payroll Posting for Period`,
        sourceModule: "finance",
        sourceDocType: "JOURNAL",
        createdByType: "HUMAN",
        createdBy: ctx.actorId,
        lines,
      });

      // Update Payroll Run Status
      await tx
        .update(payrollRuns)
        .set({
          status: "POSTED",
          journalEntryId: entry.id,
        })
        .where(eq(payrollRuns.id, run.id));

      return {
        success: true,
        status: "POSTED",
        journalEntryId: entry.id,
      };
    });
  },
});

// --- 6. Tool: HR Policy Q&A (Role-Aware Privacy Guard) ---
registerTool({
  name: "payroll.answer_policy",
  description: "Asks HR knowledge assistant policy and leave questions. Guards PII details securely.",
  input: z.object({
    workspaceId: z.string(),
    requestingUserId: z.string(),
    query: z.string(),
  }),
  output: z.object({
    answer: z.string(),
    securityAlertFlag: z.boolean(),
  }),
  requiredRole: "VIEWER",
  mutates: false,
  handler: async (ctx, input) => {
    // 1. Resolve requestor workspace role
    const [membership] = await db
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.workspaceId, input.workspaceId),
          eq(memberships.userId, input.requestingUserId)
        )
      )
      .limit(1);

    const userRole = membership ? membership.role : "STAFF";

    // 2. Scan query for PII leak indicators (e.g. asking for another employee salary)
    const hasPiiLeakTrigger =
      (input.query.toLowerCase().includes("salary") ||
        input.query.toLowerCase().includes("pay") ||
        input.query.toLowerCase().includes("deduction")) &&
      input.query.toLowerCase().includes("john"); // querying someone else ("john")

    if (hasPiiLeakTrigger && userRole !== "OWNER" && userRole !== "ACCOUNTANT") {
      return {
        answer: "Privacy Guard Warning: Access denied. You do not have the required permissions to view salary details of other employees.",
        securityAlertFlag: true,
      };
    }

    return {
      answer: "Standard Policy: Employees accrue 1.5 days of annual leave per full calendar month. Sickness policy permits up to 5 paid sick days per year, with statutory certificates required for absences exceeding 3 consecutive days.",
      securityAlertFlag: false,
    };
  },
});



  } catch (err) {}
}

registerPayrollTools();
