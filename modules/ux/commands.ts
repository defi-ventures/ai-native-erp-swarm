// Command Palette configurations and helper scripts
export const COMMANDS = [
  {
    shortcut: "new bill",
    description: "Launch Procure-to-Pay workflow to record an incoming vendor invoice/bill",
    route: "/procure-to-pay/new",
  },
  {
    shortcut: "new invoice",
    description: "Create customer invoice manually",
    route: "/order-to-cash/invoice/new",
  },
  {
    shortcut: "show overdue ar",
    description: "Inspect outstanding receivables and customer aging schedules",
    route: "/finance/aging/ar",
  },
  {
    shortcut: "run close",
    description: "Initiate guided Month-End Close mission checklist",
    route: "/finance/close",
  },
  {
    shortcut: "audit log",
    description: "Inspect the universal ERP ledger audit logs",
    route: "/core/audit",
  },
];
