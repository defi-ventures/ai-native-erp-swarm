import React, { useState, useEffect } from "react";

// --- Types ---
export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  agentRunId?: string;
  proposedActionId?: string;
}

export interface Thread {
  id: string;
  title: string;
}

export interface Invoice {
  id: string;
  invoiceNo: string;
  customerId: string;
  customerName: string;
  date: string;
  dueDate: string;
  totalAmount: number;
  status: "DRAFT" | "SUBMITTED" | "PAID";
}

// --- Mock APIs to power the visual layout in absence of local server Action endpoints ---
const mockInvoices: Invoice[] = [
  {
    id: "inv-1",
    invoiceNo: "INV-000001",
    customerId: "cust-1",
    customerName: "Acme Corp Ltd",
    date: "2026-06-21",
    dueDate: "2026-07-21",
    totalAmount: 1000.0,
    status: "SUBMITTED",
  },
];

export default function ConversationalWorkspaceUXShell() {
  // Navigation & Shell State
  const [threads, setThreads] = useState<Thread[]>([
    { id: "thread-1", title: "Acme Invoices Thread" },
    { id: "thread-2", title: "Month-End Close Preparation" },
  ]);
  const [activeThreadId, setActiveThreadId] = useState<string>("thread-1");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "msg-1",
      role: "assistant",
      content: "Hi Alice, I am the Chief-of-Staff Orchestrator. How can I help you today?",
    },
  ]);
  const [inputVal, setInputVal] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isArtifactOpen, setIsArtifactOpen] = useState(true);

  // Command Palette (⌘K) State
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [cmdSearch, setCmdSearch] = useState("");

  // Artifact View/Edit State
  const [activeInvoice, setActiveInvoice] = useState<Invoice>(mockInvoices[0]);
  const [isEditingInvoice, setIsEditingInvoice] = useState(false);

  // Proposed actions state (Inline Approvals)
  const [proposedActions, setProposedActions] = useState<any[]>([
    {
      id: "action-1",
      toolName: "finance.create_invoice",
      rationale: "Requested by Alice via prompt 'Create invoice for Acme'",
      confidence: 0.95,
      risk: "MEDIUM",
      status: "PENDING",
      inputPayload: {
        customer: "Acme Corp Ltd",
        totalAmount: 1000.0,
      },
    },
  ]);

  // Listener for ⌘K palette command
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Send human message
  const handleSendMessage = () => {
    if (!inputVal.trim()) return;

    const userMsg: Message = {
      id: `msg-user-${Date.now()}`,
      role: "user",
      content: inputVal,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputVal("");

    // Simulate Agent Step Progress and Orchestrator response
    setTimeout(() => {
      if (inputVal.toLowerCase().includes("invoice")) {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-asst-${Date.now()}`,
            role: "assistant",
            content:
              "I have scheduled and planned your invoice creation. Since this affects the General Ledger, I've queued a proposed action card below for your review.",
            proposedActionId: "action-1",
          },
        ]);
        // Reset action to pending for interactive mock demo
        setProposedActions([
          {
            id: "action-1",
            toolName: "finance.create_invoice",
            rationale: "Requested by Alice via prompt: 'Create invoice for Acme'",
            confidence: 0.95,
            risk: "MEDIUM",
            status: "PENDING",
            inputPayload: {
              customer: "Acme Corp Ltd",
              totalAmount: 1000.0,
            },
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-asst-${Date.now()}`,
            role: "assistant",
            content: `Understood! I will dispatch the analyst and specialist agents to process that request. Let me know if you need anything else.`,
          },
        ]);
      }
    }, 1200);
  };

  // Inline approval execution handler
  const handleApproveAction = (actionId: string) => {
    setProposedActions((prev) =>
      prev.map((act) => (act.id === actionId ? { ...act, status: "APPROVED" } : act))
    );

    // Update real object state in Context Panel
    setActiveInvoice((prev) => ({ ...prev, status: "SUBMITTED" }));

    setMessages((prev) => [
      ...prev,
      {
        id: `msg-system-${Date.now()}`,
        role: "assistant",
        content: `✓ Proposal APPROVED. Tool 'finance.create_invoice' executed successfully by Alice. Balanced Journal Entry JE-000001 posted.`,
      },
    ]);
  };

  const handleRejectAction = (actionId: string) => {
    setProposedActions((prev) =>
      prev.map((act) => (act.id === actionId ? { ...act, status: "REJECTED" } : act))
    );
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-system-${Date.now()}`,
        role: "assistant",
        content: `✗ Proposal REJECTED. The transaction was discarded safely; ledger remains untouched.`,
      },
    ]);
  };

  // Save changes manually from Right Panel Editor
  const handleSaveInvoiceManual = () => {
    setIsEditingInvoice(false);
    // Simulates identical backend tool handler invocation
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-manual-${Date.now()}`,
        role: "assistant",
        content: `✓ Manual Update Saved. Invoice INV-000001 updated manually. Balanced Ledger JE-000001 adjusted to match manual inputs.`,
      },
    ]);
  };

  return (
    <div className="flex h-screen w-screen bg-slate-900 text-slate-100 font-sans overflow-hidden">
      {/* 1. Left Rail Navigation (Threads & Navigation) */}
      {isSidebarOpen && (
        <div className="w-80 border-r border-slate-800 bg-slate-950 flex flex-col justify-between">
          <div>
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-teal-400 to-indigo-500 bg-clip-text text-transparent">
                goose ERP
              </span>
              <span className="text-xs bg-slate-800 px-2 py-1 rounded text-slate-400">
                Workspace: Acme USA
              </span>
            </div>
            <div className="p-3">
              <button
                onClick={() => setIsCommandOpen(true)}
                className="w-full text-left bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded px-3 py-2 text-xs text-slate-400 flex items-center justify-between shadow-inner"
              >
                <span>Search or run command...</span>
                <kbd className="bg-slate-800 px-1.5 py-0.5 rounded text-[10px]">⌘K</kbd>
              </button>
            </div>
            <div className="px-3">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 px-1">
                Active Chats
              </h3>
              <div className="space-y-1">
                {threads.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveThreadId(t.id)}
                    className={`w-full text-left px-3 py-2 rounded text-sm transition-all ${
                      activeThreadId === t.id
                        ? "bg-indigo-600/25 border-l-2 border-indigo-500 text-indigo-300"
                        : "hover:bg-slate-900 text-slate-400"
                    }`}
                  >
                    💬 {t.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="p-4 border-t border-slate-800 text-xs text-slate-500 flex justify-between items-center bg-slate-950/50">
            <span>Actor: Alice Owner (OWNER)</span>
            <div className="flex space-x-2">
              <span className="w-2 h-2 bg-emerald-500 rounded-full animate-ping" />
              <span>Gateway: Online</span>
            </div>
          </div>
        </div>
      )}

      {/* 2. Center Panel (Conversation & Dynamic Actions) */}
      <div className="flex-1 flex flex-col justify-between bg-slate-900/60 relative">
        <div className="p-4 border-b border-slate-800/80 bg-slate-950/40 backdrop-blur flex justify-between items-center z-10">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              className="p-1.5 hover:bg-slate-800 rounded text-slate-400"
            >
              ☰
            </button>
            <h2 className="font-semibold text-slate-200">
              {threads.find((t) => t.id === activeThreadId)?.title || "Active Discussion"}
            </h2>
          </div>
          <button
            onClick={() => setIsArtifactOpen((prev) => !prev)}
            className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg border border-slate-700 font-medium transition-colors"
          >
            {isArtifactOpen ? "Hide Details →" : "← Show Details"}
          </button>
        </div>

        {/* Chat Thread Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col max-w-3xl ${
                msg.role === "user" ? "ml-auto items-end" : "mr-auto items-start"
              }`}
            >
              <div
                className={`p-4 rounded-2xl shadow-md text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-white rounded-br-none"
                    : "bg-slate-800 text-slate-200 rounded-bl-none border border-slate-700/50"
                }`}
              >
                {msg.content}
              </div>

              {/* Collapsible show-work trace simulator */}
              {msg.role === "assistant" && (
                <div className="mt-2 w-full">
                  <details className="text-xs text-slate-400 border border-slate-800/60 rounded-lg p-2 bg-slate-950/40">
                    <summary className="cursor-pointer hover:text-slate-300 select-none font-medium text-[11px] text-slate-500">
                      🔍 View Agent Trace ("Show Work")
                    </summary>
                    <div className="mt-2 pl-3 border-l border-slate-800 space-y-1.5 text-slate-400">
                      <div>
                        • <span className="text-amber-500">THOUGHT:</span> Analyze intent to build draft invoice for Acme Corp.
                      </div>
                      <div>
                        • <span className="text-sky-400">TOOL CALL:</span>{" "}
                        <code className="bg-slate-900 px-1 py-0.5 rounded text-indigo-300">
                          finance.create_invoice
                        </code>
                      </div>
                      <div>
                        • <span className="text-emerald-500">RESULT:</span> Autonomy rule mandating APPROVE captured. Action routed to proposed queue.
                      </div>
                    </div>
                  </details>
                </div>
              )}

              {/* Render approval card if matching proposedAction is defined */}
              {msg.proposedActionId &&
                proposedActions.map(
                  (action) =>
                    action.id === msg.proposedActionId && (
                      <div
                        key={action.id}
                        className="mt-4 w-full max-w-md bg-slate-950/80 border border-indigo-500/40 rounded-xl p-4 shadow-xl text-xs space-y-3 backdrop-blur"
                      >
                        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                          <span className="font-bold text-indigo-400">
                            🛡️ Inline Approval Proposal
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                              action.status === "PENDING"
                                ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                                : action.status === "APPROVED"
                                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                            }`}
                          >
                            {action.status}
                          </span>
                        </div>
                        <div className="space-y-1 text-slate-300">
                          <div>
                            <span className="text-slate-500">Tool Name:</span>{" "}
                            <code className="text-teal-400 font-mono">{action.toolName}</code>
                          </div>
                          <div>
                            <span className="text-slate-500">Rationale:</span> {action.rationale}
                          </div>
                          <div>
                            <span className="text-slate-500">Confidence:</span>{" "}
                            {(action.confidence * 100).toFixed(0)}% | Risk:{" "}
                            <span className="text-amber-400 font-semibold">{action.risk}</span>
                          </div>
                          <div className="bg-slate-900 p-2 rounded border border-slate-800 mt-2">
                            <div className="font-semibold text-slate-400 mb-1">Proposed Inputs:</div>
                            <pre className="font-mono text-[10px] text-teal-300">
                              {JSON.stringify(action.inputPayload, null, 2)}
                            </pre>
                          </div>
                        </div>

                        {action.status === "PENDING" && (
                          <div className="flex space-x-2 pt-2">
                            <button
                              onClick={() => handleApproveAction(action.id)}
                              className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1.5 px-3 rounded-lg transition-colors"
                            >
                              Approve & Post
                            </button>
                            <button
                              onClick={() => handleRejectAction(action.id)}
                              className="bg-slate-800 hover:bg-slate-700 text-slate-300 py-1.5 px-3 rounded-lg border border-slate-700 transition-colors"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    )
                )}
            </div>
          ))}
        </div>

        {/* Chat Composer Input */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-950/30 backdrop-blur flex items-center space-x-3">
          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
            placeholder="Type your instruction (e.g. 'Create invoice for Acme') or drag files here..."
            className="flex-1 bg-slate-900 border border-slate-800 hover:border-slate-700/80 focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition-all shadow-inner"
          />
          <button
            onClick={handleSendMessage}
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm px-5 py-3 rounded-xl transition-colors shadow-md"
          >
            Send Intent
          </button>
        </div>
      </div>

      {/* 3. Right Panel (ERP Artifact & Manual Screen Zone) */}
      {isArtifactOpen && (
        <div className="w-[450px] border-l border-slate-800 bg-slate-950 p-6 flex flex-col justify-between overflow-y-auto">
          <div>
            <div className="border-b border-slate-800 pb-4 mb-4 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-slate-200">Context Artifact Panel</h3>
                <span className="text-[10px] text-slate-500 uppercase font-mono tracking-wider">
                  Real-Time ERP Screen
                </span>
              </div>
              <button
                onClick={() => setIsEditingInvoice((prev) => !prev)}
                className="text-xs bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 rounded px-2.5 py-1 transition-all"
              >
                {isEditingInvoice ? "Cancel Edit" : "Manual Edit Form"}
              </button>
            </div>

            {isEditingInvoice ? (
              // Manual Form Input to test dual-mode criteria
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-500 mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={activeInvoice.customerName}
                    disabled
                    className="w-full bg-slate-900 border border-slate-800 rounded p-2 text-slate-400 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={activeInvoice.invoiceNo}
                    disabled
                    className="w-full bg-slate-900 border border-slate-800 rounded p-2 text-slate-400 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Billing Amount ($)</label>
                  <input
                    type="number"
                    value={activeInvoice.totalAmount}
                    onChange={(e) =>
                      setActiveInvoice((prev) => ({
                        ...prev,
                        totalAmount: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full bg-slate-900 border border-indigo-500/40 rounded p-2 text-slate-100 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={activeInvoice.dueDate}
                    onChange={(e) =>
                      setActiveInvoice((prev) => ({ ...prev, dueDate: e.target.value }))
                    }
                    className="w-full bg-slate-900 border border-indigo-500/40 rounded p-2 text-slate-100 outline-none"
                  />
                </div>

                <button
                  onClick={handleSaveInvoiceManual}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-4 rounded-lg text-xs tracking-wider uppercase transition-colors shadow-lg"
                >
                  Post Manual Invoice Tool
                </button>
              </div>
            ) : (
              // Standard View Screen
              <div className="space-y-4 text-sm bg-slate-900/40 p-4 border border-slate-800 rounded-xl shadow-inner">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2 mb-2">
                  <span className="font-bold text-slate-300 text-xs">Customer Invoice</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      activeInvoice.status === "DRAFT"
                        ? "bg-slate-800 text-slate-400"
                        : "bg-indigo-600/20 text-indigo-400 border border-indigo-500/30"
                    }`}
                  >
                    {activeInvoice.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-y-3 gap-x-2 text-xs">
                  <div>
                    <span className="text-slate-500 block">Invoice Number</span>
                    <span className="font-semibold text-slate-200">{activeInvoice.invoiceNo}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Customer</span>
                    <span className="font-semibold text-slate-200">{activeInvoice.customerName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Invoice Date</span>
                    <span className="font-semibold text-slate-200">{activeInvoice.date}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Due Date</span>
                    <span className="font-semibold text-slate-200">{activeInvoice.dueDate}</span>
                  </div>
                </div>
                <div className="border-t border-slate-800 pt-3 flex justify-between items-center">
                  <span className="text-slate-400 font-medium">Total Balance Due</span>
                  <span className="font-bold text-teal-400 text-base">
                    ${activeInvoice.totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-800 pt-4 mt-6">
            <div className="text-[11px] text-slate-500 leading-relaxed">
              * Note: Clicking the manual form saves changes through the same API tool definition
              and logs the action with actor Human.
            </div>
          </div>
        </div>
      )}

      {/* 4. Command Palette Dialog (⌘K) */}
      {isCommandOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Command Palette
              </span>
              <button
                onClick={() => setIsCommandOpen(false)}
                className="text-slate-400 hover:text-slate-200 text-xs"
              >
                ✕ Close
              </button>
            </div>
            <input
              type="text"
              placeholder="Type shortcut or search commands..."
              value={cmdSearch}
              onChange={(e) => setCmdSearch(e.target.value)}
              className="w-full bg-slate-950 p-4 text-slate-100 placeholder-slate-500 border-b border-slate-800 outline-none text-sm"
              autoFocus
            />
            <div className="max-h-60 overflow-y-auto p-2 space-y-1">
              {[
                { shortcut: "new invoice", description: "Create customer invoice manually" },
                { shortcut: "run close", description: "Initiate guided Month-End Close mission checklist" },
                { shortcut: "new bill", description: "Launch Procure-to-Pay workflow to record an incoming vendor invoice/bill" },
                { shortcut: "show overdue ar", description: "Inspect outstanding receivables and customer aging schedules" },
                { shortcut: "audit log", description: "Inspect the universal ERP ledger audit logs" },
              ]
                .filter((cmd) => cmd.shortcut.includes(cmdSearch.toLowerCase()))
                .map((cmd) => (
                  <button
                    key={cmd.shortcut}
                    onClick={() => {
                      setIsCommandOpen(false);
                      if (cmd.shortcut === "new invoice") {
                        setIsEditingInvoice(true);
                        setIsArtifactOpen(true);
                      } else {
                        alert(`Routed to shortcut: ${cmd.shortcut}`);
                      }
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-lg text-sm hover:bg-indigo-600/20 text-slate-300 hover:text-indigo-200 flex justify-between items-center transition-colors"
                  >
                    <span>{cmd.description}</span>
                    <kbd className="bg-slate-800 px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-400">
                      {cmd.shortcut}
                    </kbd>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
